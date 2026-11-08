const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  planType: {
    type: String,
    enum: ['monthly', 'yearly'],
    required: true,
  },
  billingInterval: {
    type: String,
    enum: ['month', 'year'],
    default: null,
  },
  amount: {
    type: Number,
    required: true,
    min: 0,
  },
  currency: {
    type: String,
    enum: ['USD'],
    required: true,
  },
  status: {
    type: String,
    enum: [
      'pending',
      'active',
      'past_due',
      'canceled',
      'expired',
      'incomplete',
      'incomplete_expired',
      'trialing',
      'unpaid',
      'paused',
    ],
    required: true,
    default: 'pending',
  },
  provider: {
    type: String,
    enum: ['safepay', 'google_play', 'stripe'],
    required: true,
  },
  providerSubscriptionId: {
    type: String,
    default: null,
  },
  providerCustomerId: {
    type: String,
    default: null,
  },
  providerCheckoutSessionId: {
    type: String,
    default: null,
  },
  startedAt: { type: Date, default: null },
  currentPeriodStart: { type: Date, default: null },
  currentPeriodEnd: { type: Date, default: null },
  cancelAtPeriodEnd: { type: Boolean, default: false },
}, {
  timestamps: true,
  bufferCommands: false,
});

subscriptionSchema.index(
  { provider: 1, providerSubscriptionId: 1 },
  { unique: true, partialFilterExpression: { providerSubscriptionId: { $type: 'string' } } },
);
subscriptionSchema.index({ userId: 1, status: 1, currentPeriodEnd: -1 });

module.exports = mongoose.models.Subscription || mongoose.model('Subscription', subscriptionSchema);
