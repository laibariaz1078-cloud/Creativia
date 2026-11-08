const mongoose = require('mongoose');

const stripeWebhookEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  eventType: { type: String, required: true },
  processedAt: { type: Date, default: null },
}, {
  timestamps: true,
  bufferCommands: false,
});

module.exports = mongoose.models.StripeWebhookEvent
  || mongoose.model('StripeWebhookEvent', stripeWebhookEventSchema);
