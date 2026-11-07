const DownloadUsage = require('../models/DownloadUsage');

const FREE_DOWNLOAD_LIMIT = 10;

function isDownloadQuotaAvailable(plan, completed, reserved) {
  return plan === 'pro' || completed + reserved < FREE_DOWNLOAD_LIMIT;
}

function getUtcMonthRange(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start, end };
}

async function getAccountDownloadUsage(userId, now = new Date(), session = null) {
  const { start, end } = getUtcMonthRange(now);
  let completedQuery = DownloadUsage.countDocuments({
    userId,
    status: 'completed',
    completedAt: { $gte: start, $lt: end },
  });
  let reservedQuery = DownloadUsage.countDocuments({
    userId,
    status: 'reserved',
    expiresAt: { $gt: now },
  });
  if (session) {
    completedQuery = completedQuery.session(session);
    reservedQuery = reservedQuery.session(session);
  }
  const completed = await completedQuery;
  const reserved = await reservedQuery;
  return {
    completed,
    reserved,
    start,
    end,
    remaining: Math.max(0, FREE_DOWNLOAD_LIMIT - completed - reserved),
  };
}

module.exports = {
  FREE_DOWNLOAD_LIMIT,
  getAccountDownloadUsage,
  getUtcMonthRange,
  isDownloadQuotaAvailable,
};
