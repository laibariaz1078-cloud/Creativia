function currentUtcMonth(now = new Date()) {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function getUsage(ledger, now = new Date(), limit = 10) {
  const month = currentUtcMonth(now);
  const completed = Object.values(ledger.completed).filter((entry) => entry.month === month).length;
  const reserved = Object.values(ledger.reservations).filter((entry) => entry.expiresAt > now.getTime()).length;
  return { month, completed, reserved, remaining: Math.max(0, limit - completed - reserved) };
}

function reserve(ledger, requestId, now = new Date(), limit = 10, reservationTtlMs = 30 * 60 * 1000) {
  if ((ledger.reservations[requestId]?.expiresAt || 0) > now.getTime()) {
    return { ledger, result: { requestId, status: 'reserved', ...getUsage(ledger, now, limit), idempotent: true } };
  }
  if (hasOwn(ledger.completed, requestId)) {
    return { ledger, result: { requestId, status: 'completed', ...getUsage(ledger, now, limit), idempotent: true } };
  }
  const reservations = Object.fromEntries(Object.entries(ledger.reservations)
    .filter(([, value]) => value.expiresAt > now.getTime()));
  const next = { ...ledger, reservations };
  const usage = getUsage(next, now, limit);
  if (usage.completed + usage.reserved >= limit) {
    const error = new Error(`The Free plan allows ${limit} successful downloads per UTC calendar month.`);
    error.code = 'DOWNLOAD_LIMIT_REACHED';
    throw error;
  }
  next.reservations[requestId] = { expiresAt: now.getTime() + reservationTtlMs };
  return { ledger: next, result: { requestId, status: 'reserved', ...getUsage(next, now, limit), idempotent: false } };
}

function finish(ledger, requestId, succeeded, now = new Date()) {
  if (hasOwn(ledger.completed, requestId)) {
    return { ledger, result: { requestId, status: 'completed', idempotent: true } };
  }
  if (!hasOwn(ledger.reservations, requestId)) {
    if (!succeeded) return { ledger, result: { requestId, status: 'failed', idempotent: true } };
    const error = new Error('The local download reservation is no longer available.');
    error.code = 'DOWNLOAD_RESERVATION_NOT_FOUND';
    throw error;
  }
  if (succeeded && ledger.reservations[requestId].expiresAt <= now.getTime()) {
    const error = new Error('This download reservation expired. Start a new export to record usage.');
    error.code = 'DOWNLOAD_RESERVATION_EXPIRED';
    throw error;
  }
  const reservations = { ...ledger.reservations };
  delete reservations[requestId];
  const completed = succeeded
    ? { ...ledger.completed, [requestId]: { month: currentUtcMonth(now), completedAt: now.toISOString() } }
    : ledger.completed;
  return {
    ledger: { ...ledger, completed, reservations },
    result: { requestId, status: succeeded ? 'completed' : 'failed', idempotent: false },
  };
}

module.exports = { currentUtcMonth, finish, getUsage, reserve };
