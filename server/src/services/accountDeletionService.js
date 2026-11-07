const mongoose = require('mongoose');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const DownloadUsage = require('../models/DownloadUsage');
const Subscription = require('../models/Subscription');

async function deleteAccount(userId) {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await RefreshToken.deleteMany({ user: userId }, { session });
      await DownloadUsage.deleteMany({ userId }, { session });
      await Subscription.deleteMany({ userId }, { session });
      await User.deleteOne({ _id: userId }, { session });
    });
  } finally {
    await session.endSession();
  }
}

module.exports = { deleteAccount };
