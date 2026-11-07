const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ApiError = require('../errors/ApiError');
const { responseUser } = require('../services/tokenService');
const { deleteAccount } = require('../services/accountDeletionService');

async function getCurrentUser(req, res) {
  const user = await User.findById(req.auth.userId).select('+googleSubject');
  if (!user) throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
  res.json({ user: responseUser(user) });
}

async function updateCurrentUser(req, res) {
  const user = await User.findByIdAndUpdate(
    req.auth.userId,
    { $set: req.validatedBody },
    { new: true, runValidators: true },
  ).select('+googleSubject');
  if (!user) throw new ApiError(401, 'INVALID_ACCESS_TOKEN', 'Access token is invalid or expired.');
  res.json({ user: responseUser(user) });
}

async function deleteCurrentUser(req, res) {
  const user = await User.findById(req.auth.userId).select('+passwordHash');
  if (!user) {
    res.status(204).end();
    return;
  }
  const passwordMatches = await bcrypt.compare(req.validatedBody.password, user.passwordHash);
  if (!passwordMatches) {
    throw new ApiError(403, 'REAUTHENTICATION_FAILED', 'The password is incorrect. Verify it and try again.');
  }
  await deleteAccount(req.auth.userId);
  res.status(204).end();
}

module.exports = { getCurrentUser, updateCurrentUser, deleteCurrentUser };
