'use strict';

const winston = require('winston');
const config = require('./index');

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

// ── Format: pretty-printed for local development ─────────────────────────────
const devFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    let line = `${ts} ${level}: ${message}`;
    if (Object.keys(meta).length) {
      line += ` ${JSON.stringify(meta)}`;
    }
    if (stack) {
      line += `\n${stack}`;
    }
    return line;
  })
);

// ── Format: structured JSON for production log aggregators ───────────────────
const prodFormat = combine(timestamp(), errors({ stack: true }), json());

// ── Logger instance ──────────────────────────────────────────────────────────
const logger = winston.createLogger({
  level: config.log.level,
  format: config.isProduction ? prodFormat : devFormat,
  transports: [
    new winston.transports.Console({
      // Suppress all output during tests to keep Jest output clean
      silent: config.isTest,
    }),
  ],
});

// ── File transports (production only) ────────────────────────────────────────
// The Dockerfile creates the logs/ directory; they do not exist in dev/test.
if (config.isProduction) {
  logger.add(
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
    })
  );
  logger.add(
    new winston.transports.File({
      filename: 'logs/combined.log',
    })
  );
}

module.exports = logger;
