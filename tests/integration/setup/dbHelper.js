'use strict';

const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const TEMP_CONFIG_PATH = path.join(__dirname, '.test-db-config.json');

/**
 * Resolve the MongoDB URI for integration tests.
 *
 * Priority:
 *   1. process.env.MONGODB_URI — set by globalSetup (propagated to workers in most Jest configs)
 *   2. Temp config file         — written by globalSetup as a reliable fallback
 *
 * @returns {string} MongoDB connection URI
 */
const getTestMongoUri = () => {
  if (process.env.MONGODB_URI) {
    return process.env.MONGODB_URI;
  }

  if (fs.existsSync(TEMP_CONFIG_PATH)) {
    const { uri } = JSON.parse(fs.readFileSync(TEMP_CONFIG_PATH, 'utf8'));
    return uri;
  }

  throw new Error(
    '[dbHelper] Test MongoDB URI not found. ' +
      'Ensure Jest globalSetup has run and MongoMemoryReplSet is ready.'
  );
};

/**
 * Connect Mongoose to the test replica set.
 * Safe to call multiple times — skips if already connected.
 */
const connectTestDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    return; // already connected
  }

  const uri = getTestMongoUri();
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 30_000,
  });
};

/**
 * Drop the test database and disconnect Mongoose.
 * Call in afterAll() to ensure clean state across test files.
 */
const disconnectTestDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
};

/**
 * Delete all documents from every collection.
 * Call in afterEach() to isolate individual test cases.
 */
const clearTestDB = async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((col) => col.deleteMany({})));
};

module.exports = { connectTestDB, disconnectTestDB, clearTestDB, getTestMongoUri };
