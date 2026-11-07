const mongoose = require('mongoose');

const DATABASE_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function getDatabaseStatus() {
  const state = mongoose.connection.readyState;
  return {
    status: DATABASE_STATES[state] || 'unknown',
    connected: state === 1,
  };
}

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('MONGODB_URI is not configured; database health will remain disconnected.');
    return;
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log('MongoDB connected.');
}

module.exports = { connectToDatabase, getDatabaseStatus };
