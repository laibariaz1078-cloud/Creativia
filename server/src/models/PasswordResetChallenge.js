const mongoose = require('mongoose');

const passwordResetChallengeSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  otpHash: {
    type: String,
    default: null,
    select: false,
  },
  attempts: {
    type: Number,
    default: 0,
    required: true,
  },
  resendAfter: {
    type: Date,
    required: true,
  },
  resetTokenHash: {
    type: String,
    default: null,
    select: false,
  },
  resetTokenExpiresAt: {
    type: Date,
    default: null,
  },
  expiresAt: {
    type: Date,
    required: true,
    expires: 0,
  },
}, {
  timestamps: true,
  bufferCommands: false,
});

module.exports = mongoose.models.PasswordResetChallenge
  || mongoose.model('PasswordResetChallenge', passwordResetChallengeSchema);
