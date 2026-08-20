'use strict';

const morgan = require('morgan');
const config = require('../config');
const logger = require('../config/logger');

/**
 * Write Morgan's HTTP log lines into Winston at the 'http' level.
 * This keeps all log output in a single, structured stream.
 */
const morganStream = {
  write: (message) => logger.http(message.trimEnd()),
};

/**
 * Skip request logging during tests to keep Jest output clean.
 */
const skipInTest = () => config.isTest;

/**
 * HTTP request logger middleware.
 *
 * - 'combined' format in production (Apache Combined Log format — includes IP,
 *   user agent, referrer — suitable for log aggregators).
 * - 'dev'      format in development (colorized, concise).
 */
const requestLogger = morgan(config.isProduction ? 'combined' : 'dev', {
  stream: morganStream,
  skip: skipInTest,
});

module.exports = requestLogger;
