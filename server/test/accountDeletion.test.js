const assert = require('node:assert/strict');
const { test } = require('node:test');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const RefreshToken = require('../src/models/RefreshToken');
const DownloadUsage = require('../src/models/DownloadUsage');
const Subscription = require('../src/models/Subscription');
const { deleteAccount } = require('../src/services/accountDeletionService');
const requireActiveUser = require('../src/middleware/requireActiveUser');
const { findUserForTokenIssue } = require('../src/services/sessionTokenService');
const { deleteCurrentUser } = require('../src/controllers/userController');
const bcrypt = require('bcryptjs');

test('account deletion transaction removes only the authenticated user and linked server records idempotently', async () => {
  const userId = '507f1f77bcf86cd799439011';
  const operations = [];
  let transactionCount = 0;
  let endCount = 0;
  const session = {
    async withTransaction(callback) {
      transactionCount += 1;
      await callback();
    },
    async endSession() {
      endCount += 1;
    },
  };
  const originals = {
    startSession: mongoose.startSession,
    refreshDeleteMany: RefreshToken.deleteMany,
    usageDeleteMany: DownloadUsage.deleteMany,
    subscriptionDeleteMany: Subscription.deleteMany,
    userDeleteOne: User.deleteOne,
  };

  mongoose.startSession = async () => session;
  RefreshToken.deleteMany = async (filter, options) => {
    operations.push(['refresh', filter, options.session]);
    return { deletedCount: 1 };
  };
  DownloadUsage.deleteMany = async (filter, options) => {
    operations.push(['usage', filter, options.session]);
    return { deletedCount: 1 };
  };
  Subscription.deleteMany = async (filter, options) => {
    operations.push(['subscription', filter, options.session]);
    return { deletedCount: 1 };
  };
  User.deleteOne = async (filter, options) => {
    operations.push(['user', filter, options.session]);
    return { deletedCount: 1 };
  };

  try {
    await deleteAccount(userId);
    await deleteAccount(userId);
  } finally {
    mongoose.startSession = originals.startSession;
    RefreshToken.deleteMany = originals.refreshDeleteMany;
    DownloadUsage.deleteMany = originals.usageDeleteMany;
    Subscription.deleteMany = originals.subscriptionDeleteMany;
    User.deleteOne = originals.userDeleteOne;
  }

  assert.equal(transactionCount, 2);
  assert.equal(endCount, 2);
  assert.deepEqual(operations.map(([model]) => model), [
    'refresh', 'usage', 'subscription', 'user',
    'refresh', 'usage', 'subscription', 'user',
  ]);
  for (const [, filter, transactionSession] of operations) {
    assert.ok(Object.values(filter).every((value) => value === userId));
    assert.equal(transactionSession, session);
  }
});

test('deleted accounts cannot continue using existing access tokens', async () => {
  const originalExists = User.exists;
  User.exists = async () => null;
  let receivedError;
  try {
    await requireActiveUser({ auth: { userId: '507f1f77bcf86cd799439011' } }, {}, (error) => {
      receivedError = error;
    });
  } finally {
    User.exists = originalExists;
  }

  assert.equal(receivedError.status, 401);
  assert.equal(receivedError.code, 'INVALID_ACCESS_TOKEN');
});

test('token issuance writes to the user inside its transaction as a deletion fence', async () => {
  const userId = '507f1f77bcf86cd799439011';
  const session = {};
  const user = { id: userId };
  const originalFindById = User.findById;
  const originalUpdateOne = User.updateOne;
  let observedId;
  let observedSession;
  let observedUpdate;

  User.findById = (id) => {
    observedId = id;
    return {
      select(fields) {
        assert.equal(fields, '+googleSubject');
        return this;
      },
      async session(value) { observedSession = value; return user; },
    };
  };
  User.updateOne = async (filter, update, options) => {
    observedUpdate = { filter, update, options };
    return { matchedCount: 1 };
  };

  try {
    assert.equal(await findUserForTokenIssue(userId, session), user);
  } finally {
    User.findById = originalFindById;
    User.updateOne = originalUpdateOne;
  }

  assert.equal(observedId, userId);
  assert.equal(observedSession, session);
  assert.deepEqual(observedUpdate, {
    filter: { _id: userId },
    update: { $inc: { sessionRevision: 1 } },
    options: { session },
  });
});

test('missing user cannot receive a refresh token after deletion', async () => {
  const originalFindById = User.findById;
  const originalUpdateOne = User.updateOne;
  let updateCalled = false;
  User.findById = () => ({
    select(fields) {
      assert.equal(fields, '+googleSubject');
      return this;
    },
    async session() { return null; },
  });
  User.updateOne = async () => { updateCalled = true; return { matchedCount: 0 }; };

  try {
    assert.equal(await findUserForTokenIssue('507f1f77bcf86cd799439011', {}), null);
  } finally {
    User.findById = originalFindById;
    User.updateOne = originalUpdateOne;
  }
  assert.equal(updateCalled, false);
});

test('incorrect deletion password is rejected before deleting account records', async () => {
  const originalFindById = User.findById;
  const passwordHash = await bcrypt.hash('correct-password', 4);
  User.findById = () => ({
    async select() {
      return { passwordHash };
    },
  });
  const response = {
    statusCode: null,
    status(code) { this.statusCode = code; return this; },
    end() {},
  };

  try {
    await assert.rejects(
      deleteCurrentUser({
        auth: { userId: '507f1f77bcf86cd799439011' },
        validatedBody: { password: 'incorrect-password' },
      }, response),
      { status: 403, code: 'REAUTHENTICATION_FAILED' },
    );
  } finally {
    User.findById = originalFindById;
  }
  assert.equal(response.statusCode, null);
});
