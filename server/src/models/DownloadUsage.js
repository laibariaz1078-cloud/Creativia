const mongoose = require('mongoose');

const downloadUsageSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  requestId: {
    type: String,
    required: true,
    maxlength: 120,
  },
  status: {
    type: String,
    enum: ['reserved', 'completed', 'failed'],
    required: true,
    default: 'reserved',
  },
  reservedAt: {
    type: Date,
    required: true,
  },
  completedAt: {
    type: Date,
    default: null,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, {
  timestamps: true,
  bufferCommands: false,
});

downloadUsageSchema.index({ userId: 1, requestId: 1 }, { unique: true });
downloadUsageSchema.index({ userId: 1, status: 1, completedAt: 1 });
downloadUsageSchema.index({ userId: 1, status: 1, expiresAt: 1 });
downloadUsageSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: 'reserved' } },
);

module.exports = mongoose.models.DownloadUsage || mongoose.model('DownloadUsage', downloadUsageSchema);
