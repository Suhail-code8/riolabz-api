'use strict';

const { MongoMemoryReplSet } = require('mongodb-memory-server');
const path = require('path');
const fs = require('fs');

/**
 * Path to the temp file that carries the MongoDB URI from this main-process
 * globalSetup into Jest worker processes (workers cannot read `global.*`).
 */
const TEMP_CONFIG_PATH = path.join(__dirname, '.test-db-config.json');

/**
 * Jest globalSetup — runs ONCE before any test suite.
 *
 * Creates a single-node MongoMemoryReplSet so that:
 *   - MongoDB transactions are available in integration tests.
 *   - Concurrent order/stock tests behave identically to production.
 *
 * The replica-set URI is written to a temp file that dbHelper.js reads in
 * worker processes. It is also set on process.env for convenience (Jest
 * propagates env changes from globalSetup to workers on supported versions).
 */
module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 }, // single-node replica set
  });

  // Wait until the primary is elected and ready to accept connections
  await replSet.waitUntilRunning();

  const uri = replSet.getUri();

  // Store the instance so globalTeardown (same process) can stop it
  global.__MONGO_REPLSET__ = replSet;

  // Write URI to disk for worker processes
  fs.writeFileSync(TEMP_CONFIG_PATH, JSON.stringify({ uri }), 'utf8');

  // Also inject into process.env (propagated to workers in most Jest versions)
  process.env.MONGODB_URI = uri;
  process.env.NODE_ENV = 'test';
};
