const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 80,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 40,
    default: '',
  },
  jobTitle: {
    type: String,
    trim: true,
    maxlength: 80,
    default: '',
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  googleSubject: {
    type: String,
    default: undefined,
    unique: true,
    sparse: true,
    select: false,
  },
  passwordLoginEnabled: {
    type: Boolean,
    default: true,
    required: true,
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
    required: true,
  },
  downloadQuotaVersion: {
    type: Number,
    default: 0,
    select: false,
  },
  legalConsent: {
    version: { type: String, required: true },
    acceptedAt: { type: Date, required: true },
  },
  sessionRevision: {
    type: Number,
    default: 0,
    select: false,
  },
}, {
  timestamps: true,
  bufferCommands: false,
});

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
