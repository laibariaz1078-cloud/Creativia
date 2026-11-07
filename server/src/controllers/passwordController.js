const { createHmac, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const PasswordResetChallenge = require('../models/PasswordResetChallenge');
const ApiError = require('../errors/ApiError');
const { getAccessTokenSecret } = require('../services/tokenService');
const { createSupportEmailService } = require('../services/supportEmailService');
const OTP_LIFETIME_MS = 5 * 60 * 1000;
const RESET_AUTHORIZATION_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const GENERIC_RESET_MESSAGE = 'If an account exists for this email, a verification code will be sent.';

function hashValue(userId, purpose, value) {
  return createHmac('sha256', getAccessTokenSecret())
    .update(`password-reset:${purpose}:${userId}:${value}`)
    .digest('hex');
}

function safeHashEqual(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string'
      || !/^[a-f0-9]{64}$/i.test(actual) || !/^[a-f0-9]{64}$/i.test(expected)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function passwordResetError(status, code, message) {
  return new ApiError(status, code, message);
}

function createPasswordController({
  User: UserModel = User,
  RefreshToken: RefreshTokenModel = RefreshToken,
  PasswordResetChallenge: PasswordResetChallengeModel = PasswordResetChallenge,
  bcrypt: bcryptImpl = bcrypt,
  mongoose: mongooseImpl = mongoose,
  emailService = createSupportEmailService(),
  now: getNow = () => new Date(),
  generateInteger = randomInt,
  generateBytes = randomBytes,
} = {}) {
  const User = UserModel;
  const RefreshToken = RefreshTokenModel;
  const PasswordResetChallenge = PasswordResetChallengeModel;
  const bcrypt = bcryptImpl;
  const mongoose = mongooseImpl;
  const { getPublicConfig, sendPasswordResetCode } = emailService;

  async function requestPasswordReset(req, res) {
    const { email } = req.validatedBody;
    if (!getPublicConfig().configured) {
      throw passwordResetError(503, 'PASSWORD_RESET_EMAIL_NOT_CONFIGURED', 'Password reset email is not configured. Please try again later.');
    }

    const user = await User.findOne({ email }).select('_id email name');
    if (!user) {
      res.status(202).json({ message: GENERIC_RESET_MESSAGE, retryAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
      return;
    }

    const now = getNow();
    const code = String(generateInteger(1000, 10000));
    const otpHash = hashValue(user.id, 'otp', code);
    let challenge;
    try {
      challenge = await PasswordResetChallenge.findOneAndUpdate(
        {
          user: user._id,
          $or: [
            { resendAfter: { $lte: now } },
            { expiresAt: { $lte: now } },
          ],
        },
        {
          $set: {
            otpHash,
            attempts: 0,
            resendAfter: new Date(now.getTime() + RESEND_COOLDOWN_MS),
            resetTokenHash: null,
            resetTokenExpiresAt: null,
            expiresAt: new Date(now.getTime() + OTP_LIFETIME_MS),
          },
        },
        { new: true, upsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      res.status(202).json({ message: GENERIC_RESET_MESSAGE, retryAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
      return;
    }
    if (!challenge) {
      res.status(202).json({ message: GENERIC_RESET_MESSAGE, retryAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
      return;
    }

    try {
      await sendPasswordResetCode({ email: user.email, code });
    } catch (error) {
      await PasswordResetChallenge.deleteOne({ user: user._id, otpHash });
      throw error;
    }
    res.status(202).json({ message: GENERIC_RESET_MESSAGE, retryAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
  }

  async function verifyPasswordResetCode(req, res) {
    const { email, code } = req.validatedBody;
    const user = await User.findOne({ email }).select('_id');
    if (!user) {
      throw passwordResetError(400, 'PASSWORD_RESET_CODE_INVALID', 'The verification code is invalid.');
    }

    const challenge = await PasswordResetChallenge.findOne({ user: user._id }).select('+otpHash');
    if (!challenge || !challenge.otpHash) {
      throw passwordResetError(400, 'PASSWORD_RESET_CODE_INVALID', 'The verification code is invalid.');
    }
    const now = getNow();
    if (challenge.expiresAt <= now) {
      throw passwordResetError(410, 'PASSWORD_RESET_CODE_EXPIRED', 'The verification code has expired. Request a new code.');
    }
    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      throw passwordResetError(429, 'PASSWORD_RESET_ATTEMPTS_EXCEEDED', 'Too many incorrect codes. Request a new code.');
    }

    const expectedHash = hashValue(user.id, 'otp', code);
    if (!safeHashEqual(challenge.otpHash, expectedHash)) {
      const updated = await PasswordResetChallenge.findOneAndUpdate(
        {
          _id: challenge._id,
          otpHash: challenge.otpHash,
          expiresAt: { $gt: now },
          attempts: { $lt: MAX_OTP_ATTEMPTS },
        },
        { $inc: { attempts: 1 } },
        { new: true },
      );
      if (!updated || updated.attempts >= MAX_OTP_ATTEMPTS) {
        throw passwordResetError(429, 'PASSWORD_RESET_ATTEMPTS_EXCEEDED', 'Too many incorrect codes. Request a new code.');
      }
      throw passwordResetError(400, 'PASSWORD_RESET_CODE_INVALID', 'The verification code is invalid.');
    }

    const authorization = generateBytes(32).toString('base64url');
    const authorizationExpiresAt = new Date(now.getTime() + RESET_AUTHORIZATION_LIFETIME_MS);
    const result = await PasswordResetChallenge.updateOne(
      {
        _id: challenge._id,
        otpHash: challenge.otpHash,
        expiresAt: { $gt: now },
        attempts: { $lt: MAX_OTP_ATTEMPTS },
      },
      {
        $set: {
          otpHash: null,
          resetTokenHash: hashValue(user.id, 'authorization', authorization),
          resetTokenExpiresAt: authorizationExpiresAt,
          expiresAt: authorizationExpiresAt,
        },
      },
    );
    if (result.modifiedCount !== 1) {
      throw passwordResetError(410, 'PASSWORD_RESET_CODE_EXPIRED', 'The verification code has expired. Request a new code.');
    }
    res.json({ resetAuthorization: authorization, expiresIn: RESET_AUTHORIZATION_LIFETIME_MS / 1000 });
  }

  async function resetPassword(req, res) {
    const { email, resetAuthorization, newPassword } = req.validatedBody;
    const session = await mongoose.startSession();
    const now = getNow();
    try {
      await session.withTransaction(async () => {
        const user = await User.findOne({ email }).select('_id').session(session);
        if (!user) {
          throw passwordResetError(400, 'PASSWORD_RESET_AUTHORIZATION_INVALID', 'Password reset authorization is invalid or expired.');
        }

        const authorizationHash = hashValue(user.id, 'authorization', resetAuthorization);
        const consumed = await PasswordResetChallenge.findOneAndUpdate(
          {
            user: user._id,
            resetTokenHash: authorizationHash,
            resetTokenExpiresAt: { $gt: now },
          },
          { $set: { resetTokenHash: null, resetTokenExpiresAt: null, expiresAt: now } },
          { new: true, session },
        );
        if (!consumed) {
          throw passwordResetError(400, 'PASSWORD_RESET_AUTHORIZATION_INVALID', 'Password reset authorization is invalid or expired.');
        }

        const passwordHash = await bcrypt.hash(newPassword, 12);
        const update = await User.updateOne(
          { _id: user._id },
          { $set: { passwordHash, passwordLoginEnabled: true }, $inc: { sessionRevision: 1 } },
          { session },
        );
        if (update.matchedCount !== 1) {
          throw passwordResetError(404, 'ACCOUNT_NOT_FOUND', 'This account could not be found.');
        }
        await RefreshToken.updateMany(
          { user: user._id, revokedAt: null },
          { $set: { revokedAt: now } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
    res.json({ message: 'Password reset successfully. Please sign in with your new password.' });
  }

  async function changePassword(req, res) {
    const { currentPassword, newPassword } = req.validatedBody;
    const session = await mongoose.startSession();
    const now = getNow();
    try {
      await session.withTransaction(async () => {
        const user = await User.findById(req.auth.userId).select('+passwordHash').session(session);
        if (!user) {
          throw passwordResetError(401, 'AUTH_REQUIRED', 'Please sign in again to change your password.');
        }
        if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
          throw passwordResetError(403, 'CURRENT_PASSWORD_INVALID', 'The current password is incorrect.');
        }
        if (await bcrypt.compare(newPassword, user.passwordHash)) {
          throw passwordResetError(400, 'PASSWORD_UNCHANGED', 'Choose a new password different from your current password.');
        }

        const passwordHash = await bcrypt.hash(newPassword, 12);
        const update = await User.updateOne(
          { _id: user._id, passwordHash: user.passwordHash },
          { $set: { passwordHash }, $inc: { sessionRevision: 1 } },
          { session },
        );
        if (update.matchedCount !== 1) {
          throw passwordResetError(409, 'PASSWORD_CHANGED', 'The password changed during this request. Please try again.');
        }
        await RefreshToken.updateMany(
          { user: user._id, revokedAt: null },
          { $set: { revokedAt: now } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
    res.json({ message: 'Password changed successfully. Please sign in again.' });
  }

  return {
    requestPasswordReset,
    verifyPasswordResetCode,
    resetPassword,
    changePassword,
  };
}

const controller = createPasswordController();
module.exports = {
  ...controller,
  createPasswordController,
  constants: {
    OTP_LIFETIME_MS,
    RESET_AUTHORIZATION_LIFETIME_MS,
    RESEND_COOLDOWN_MS,
    MAX_OTP_ATTEMPTS,
  },
  safeHashEqual,
};
