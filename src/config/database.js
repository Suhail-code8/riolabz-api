'use strict';

const mongoose = require('mongoose');
const logger = require('./logger');

/**
 * Establish a Mongoose connection to MongoDB.
 *
 * - Reads MONGODB_URI lazily so the test environment can inject it after module load.
 * - serverSelectionTimeoutMS is raised to 30 s to give a Docker replica set time
 *   to elect a primary before failing.
 * - Connection-level events are wired to the logger so reconnects/errors surface cleanly.
 */
const connectDB = async () => {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not defined');
  }

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 30_000, // wait up to 30 s for primary election
    socketTimeoutMS: 45_000,
  });

  logger.info(`MongoDB connected: ${mongoose.connection.host}`);

  // ── Connection-level lifecycle events ─────────────────────────────────────
  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected');
  });

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { error: err.message });
  });
};

module.exports = { connectDB };
