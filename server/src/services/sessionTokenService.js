const User = require('../models/User');

async function findUserForTokenIssue(userId, session) {
  const user = await User.findById(userId).select('+googleSubject').session(session);
  if (!user) return null;

  const result = await User.updateOne(
    { _id: userId },
    { $inc: { sessionRevision: 1 } },
    { session },
  );
  return result.matchedCount === 1 ? user : null;
}

module.exports = { findUserForTokenIssue };
