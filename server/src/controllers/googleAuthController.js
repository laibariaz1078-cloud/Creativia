const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const ApiError = require('../errors/ApiError');
const { LEGAL_VERSION } = require('../../../src/config/legalConfig.cjs');
const { issueTokenPair, assertTokenConfiguration } = require('../services/tokenService');
const { findUserForTokenIssue } = require('../services/sessionTokenService');
const { verifyGoogleIdToken } = require('../services/googleTokenService');
const { sendTokenPair } = require('./authController');

function createGoogleAuthController({
  User: UserModel = User,
  bcrypt: bcryptImpl = bcrypt,
  mongoose: mongooseImpl = mongoose,
  verifyIdToken = verifyGoogleIdToken,
  issueTokens = issueTokenPair,
  findForTokenIssue = findUserForTokenIssue,
  sendTokens = sendTokenPair,
  acceptedLegalVersion = LEGAL_VERSION,
} = {}) {
  async function googleSignIn(req, res) {
    const { idToken, legalVersion } = req.validatedBody;
    const identity = await verifyIdToken(idToken);
    assertTokenConfiguration();
    const session = await mongooseImpl.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        let status = 200;
        let user = await UserModel.findOne({ googleSubject: identity.subject })
          .select('+googleSubject')
          .session(session);
        if (!user) {
          const existingEmail = await UserModel.findOne({ email: identity.email })
            .select('+googleSubject')
            .session(session);
          if (existingEmail) {
            if (existingEmail.googleSubject && existingEmail.googleSubject !== identity.subject) {
              throw new ApiError(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'This account is linked to a different Google account.');
            }
            throw new ApiError(409, 'GOOGLE_ACCOUNT_LINK_REQUIRED', 'Sign in with your password first, then link Google from your profile.');
          }
          if (legalVersion !== acceptedLegalVersion) {
            throw new ApiError(400, 'LEGAL_CONSENT_REQUIRED', 'Accept the current Privacy Policy and Terms before creating an account.');
          }

          const name = identity.name.slice(0, 80);
          const [createdUser] = await UserModel.create([{
            name: name.length >= 2 ? name : 'Google User',
            email: identity.email,
            passwordHash: await bcryptImpl.hash(randomBytes(48).toString('base64url'), 12),
            googleSubject: identity.subject,
            passwordLoginEnabled: false,
            legalConsent: { version: acceptedLegalVersion, acceptedAt: new Date() },
          }], { session });
          user = createdUser;
          status = 201;
        }

        const tokenUser = await findForTokenIssue(user.id, session);
        if (!tokenUser) {
          throw new ApiError(401, 'GOOGLE_TOKEN_INVALID', 'Google sign-in could not verify your account. Please try again.');
        }
        result = { user: tokenUser, tokens: await issueTokens(tokenUser, { session }), status };
      });
    } catch (error) {
      if (error.code === 11000) {
        throw new ApiError(409, 'GOOGLE_ACCOUNT_CONFLICT', 'This Google account could not be linked automatically. Sign in with your existing account and link it from your profile.');
      }
      throw error;
    } finally {
      await session.endSession();
    }

    sendTokens(res, result.user, result.tokens, result.status);
  }

  async function linkGoogleAccount(req, res) {
    const { idToken, currentPassword } = req.validatedBody;
    const identity = await verifyIdToken(idToken);
    const session = await mongooseImpl.startSession();
    try {
      await session.withTransaction(async () => {
        const user = await UserModel.findById(req.auth.userId)
          .select('+passwordHash +googleSubject')
          .session(session);
        if (!user) {
          throw new ApiError(401, 'AUTH_REQUIRED', 'Please sign in again before linking Google.');
        }
        if (user.passwordLoginEnabled === false) {
          throw new ApiError(403, 'CURRENT_PASSWORD_INVALID', 'This account does not have password sign-in enabled.');
        }
        if (user.email.toLowerCase() !== identity.email) {
          throw new ApiError(403, 'GOOGLE_EMAIL_MISMATCH', 'The verified Google email must match this account email.');
        }
        if (!await bcryptImpl.compare(currentPassword, user.passwordHash)) {
          throw new ApiError(403, 'CURRENT_PASSWORD_INVALID', 'The current password is incorrect.');
        }
        if (user.googleSubject && user.googleSubject !== identity.subject) {
          throw new ApiError(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'A different Google account is already linked.');
        }

        const owner = await UserModel.findOne({ googleSubject: identity.subject }).select('_id').session(session);
        if (owner && String(owner._id) !== String(user._id)) {
          throw new ApiError(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'This Google account is already linked to another account.');
        }
        const updated = await UserModel.updateOne(
          {
            _id: user._id,
            email: user.email,
            passwordHash: user.passwordHash,
            googleSubject: { $in: [null, identity.subject] },
          },
          { $set: { googleSubject: identity.subject } },
          { session },
        );
        if (updated.matchedCount !== 1) {
          throw new ApiError(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'The account changed while linking Google. Please try again.');
        }
      });
    } catch (error) {
      if (error.code === 11000) {
        throw new ApiError(409, 'GOOGLE_ACCOUNT_ALREADY_LINKED', 'This Google account is already linked to another account.');
      }
      throw error;
    } finally {
      await session.endSession();
    }

    res.json({ message: 'Google sign-in linked. You can now use it for this account.' });
  }

  return { googleSignIn, linkGoogleAccount };
}

module.exports = {
  ...createGoogleAuthController(),
  createGoogleAuthController,
};
