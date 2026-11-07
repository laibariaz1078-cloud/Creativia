const DownloadUsage = require('../models/DownloadUsage');
const User = require('../models/User');
const ApiError = require('../errors/ApiError');
const { getAccountEntitlements } = require('./entitlementService');
const {
  FREE_DOWNLOAD_LIMIT,
  isDownloadQuotaAvailable,
} = require('./downloadUsageService');

const RESERVATION_TTL_MS = 30 * 60 * 1000;

async function reserveDownload(userId, requestId, now = new Date()) {
  const session = await DownloadUsage.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const previous = await DownloadUsage.findOne({ userId, requestId }).session(session);
      if (previous) {
        if (previous.status === 'reserved' && previous.expiresAt > now) {
          result = { requestId, status: 'reserved', idempotent: true };
          return;
        }
        if (previous.status === 'completed') {
          result = { requestId, status: 'completed', idempotent: true };
          return;
        }
        throw new ApiError(409, 'DOWNLOAD_RESERVATION_FINISHED', 'This download reservation has already finished. Start a new export.');
      }

      const userWrite = await User.updateOne(
        { _id: userId },
        { $inc: { downloadQuotaVersion: 1 } },
        { session },
      );
      if (!userWrite.matchedCount) {
        throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
      }

      const entitlements = await getAccountEntitlements(userId, now, session);
      if (!isDownloadQuotaAvailable(
        entitlements.plan,
        entitlements.usage.downloadsThisUtcMonth,
        entitlements.usage.downloadsPending,
      )) {
        throw new ApiError(403, 'DOWNLOAD_LIMIT_REACHED', `The Free plan allows ${FREE_DOWNLOAD_LIMIT} successful downloads per UTC calendar month.`);
      }

      const reservation = new DownloadUsage({
        userId,
        requestId,
        status: 'reserved',
        reservedAt: now,
        expiresAt: new Date(now.getTime() + RESERVATION_TTL_MS),
      });
      await reservation.save({ session });
      result = { requestId, status: 'reserved', idempotent: false };
    });
  } catch (error) {
    if (error.code === 11000) {
      const previous = await DownloadUsage.findOne({ userId, requestId }).lean();
      if (previous && ['reserved', 'completed'].includes(previous.status)) {
        return { requestId, status: previous.status, idempotent: true };
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return result;
}

async function finishDownload(userId, requestId, succeeded, now = new Date()) {
  const session = await DownloadUsage.startSession();
  let result;
  let expired = false;
  try {
    await session.withTransaction(async () => {
      expired = false;
      const reservation = await DownloadUsage.findOne({ userId, requestId }).session(session);
      if (!reservation) throw new ApiError(404, 'DOWNLOAD_RESERVATION_NOT_FOUND', 'Download reservation was not found for this account.');
      if (reservation.status === 'completed') {
        result = { requestId, status: 'completed', idempotent: true };
        return;
      }
      if (reservation.status === 'failed') {
        if (!succeeded) {
          result = { requestId, status: 'failed', idempotent: true };
          return;
        }
        throw new ApiError(409, 'DOWNLOAD_RESERVATION_FINISHED', 'A failed download reservation cannot be completed. Start a new export.');
      }
      if (reservation.expiresAt <= now) {
        reservation.status = 'failed';
        await reservation.save({ session });
        expired = true;
        result = { requestId, status: 'failed', idempotent: false };
        return;
      }
      if (succeeded) {
        reservation.status = 'completed';
        reservation.completedAt = now;
      } else {
        reservation.status = 'failed';
      }
      await reservation.save({ session });
      result = { requestId, status: reservation.status, idempotent: false };
    });
  } finally {
    await session.endSession();
  }
  if (expired) {
    throw new ApiError(409, 'DOWNLOAD_RESERVATION_EXPIRED', 'This download reservation expired. Start a new export to record usage.');
  }
  return result;
}

module.exports = {
  RESERVATION_TTL_MS,
  finishDownload,
  reserveDownload,
};
