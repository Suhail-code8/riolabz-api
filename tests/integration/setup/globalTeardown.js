'use strict';

const path = require('path');
const fs = require('fs');

const TEMP_CONFIG_PATH = path.join(__dirname, '.test-db-config.json');

/**
 * Jest globalTeardown — runs ONCE after all test suites complete.
 *
 * Stops the MongoMemoryReplSet and cleans up the temp config file.
 * global.__MONGO_REPLSET__ is accessible here because globalSetup and
 * globalTeardown run in the same Node.js process.
 */
module.exports = async () => {
  if (global.__MONGO_REPLSET__) {
    await global.__MONGO_REPLSET__.stop();
  }

  if (fs.existsSync(TEMP_CONFIG_PATH)) {
    fs.unlinkSync(TEMP_CONFIG_PATH);
  }
};
