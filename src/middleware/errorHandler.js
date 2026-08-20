'use strict';

const mongoose = require('mongoose');
const { AppError } = require('../utils/AppError');
const logger = require('../config/logger');
const config = require('../config');

// ── Helper: build the standard error response body ───────────────────────────
const buildErrorBody = (code, message, details = null) => {
  const error = { code, message };
  if (details !== null) {
    error.details = details;
  }
  return { success: false, error };
};

// ── Mongoose-specific error translators ──────────────────────────────────────

/** Mongoose schema validation failure → 400 */
const fromMongooseValidation = (err) => {
  const details = Object.values(err.errors).map((e) => ({
    field: e.path,
    message: e.message,
  }));
  return { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Validation failed', details };
};

/** MongoDB duplicate key error (code 11000) → 409 */
const fromMongoDuplicateKey = (err) => {
  const field = Object.keys(err.keyValue || {})[0] || 'field';
  return {
    statusCode: 409,
    code: 'DUPLICATE_RESOURCE',
    message: `A resource with that ${field} already exists`,
    details: null,
  };
};

/** Mongoose CastError (invalid ObjectId etc.) → 400 */
const fromMongooseCast = (err) => ({
  statusCode: 400,
  code: 'VALIDATION_ERROR',
  message: `Invalid value for field '${err.path}'`,
  details: null,
});

// ── Centralized error handler ─────────────────────────────────────────────────
// Must declare all four parameters so Express recognises it as an error handler.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'Something went wrong';
  let details = null;

  // 1. Known operational errors (AppError subclasses)
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;

    if (!err.isOperational) {
      // eslint-disable-next-line no-console
      console.error('🔥 UNEXPECTED ERROR 🔥', err);
      logger.error('Non-operational AppError', {
        code,
        message: err.message,
        stack: err.stack,
      });
    }
  }

  // 2. Mongoose schema validation
  else if (err instanceof mongoose.Error.ValidationError) {
    const parsed = fromMongooseValidation(err);
    ({ statusCode, code, message, details } = parsed);
  }

  // 3. MongoDB duplicate key
  else if (err.code === 11000) {
    const parsed = fromMongoDuplicateKey(err);
    ({ statusCode, code, message, details } = parsed);
  }

  // 4. Mongoose CastError
  else if (err instanceof mongoose.Error.CastError) {
    // eslint-disable-next-line no-console
    console.error('CASTER ERROR DETECTED:', err);
    const parsed = fromMongooseCast(err);
    ({ statusCode, code, message, details } = parsed);
  }

  // 5. Unexpected errors — log the full stack, return a generic message
  else {
    logger.error('Unexpected error', {
      message: err.message,
      stack: err.stack,
      method: req.method,
      url: req.originalUrl,
    });

    // Expose the actual message in development to aid debugging
    if (config.isDevelopment) {
      message = err.message || message;
    }
  }

  return res.status(statusCode).json(buildErrorBody(code, message, details));
};

module.exports = errorHandler;
