'use strict';

/**
 * Base class for all known, operational application errors.
 *
 * `isOperational = true` distinguishes expected business errors
 * (e.g. "not found", "validation failed") from unexpected programmer
 * errors (e.g. null reference), allowing the error handler to decide
 * whether to log a full stack trace.
 */
class AppError extends Error {
  /**
   * @param {string} message   - Human-readable error message
   * @param {number} statusCode - HTTP status code
   * @param {string} code       - Machine-readable error code (e.g. 'NOT_FOUND')
   * @param {*}      [details]  - Optional structured details (e.g. validation field errors)
   */
  constructor(message, statusCode, code, details = null) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    // Exclude the constructor from the stack trace
    Error.captureStackTrace(this, this.constructor);
  }
}

// ── 400 Bad Request ──────────────────────────────────────────────────────────
class ValidationError extends AppError {
  /**
   * @param {string} [message]
   * @param {Array<{field:string, message:string}>} [details]
   */
  constructor(message = 'Validation failed', details = null) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

// ── 401 Unauthorized ─────────────────────────────────────────────────────────
class AuthenticationError extends AppError {
  /**
   * @param {string} [message]
   * @param {string} [code]
   */
  constructor(message = 'Authentication required', code = 'AUTHENTICATION_REQUIRED') {
    super(message, 401, code);
  }
}

// ── 403 Forbidden ─────────────────────────────────────────────────────────────
class AuthorizationError extends AppError {
  /**
   * @param {string} [message]
   * @param {string} [code]
   */
  constructor(message = 'Insufficient permissions', code = 'INSUFFICIENT_PERMISSIONS') {
    super(message, 403, code);
  }
}

// ── 404 Not Found ─────────────────────────────────────────────────────────────
class NotFoundError extends AppError {
  /** @param {string} [message] */
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

// ── 409 Conflict ─────────────────────────────────────────────────────────────
class ConflictError extends AppError {
  /**
   * @param {string} [message]
   * @param {string} [code]
   */
  constructor(message = 'Resource already exists', code = 'DUPLICATE_RESOURCE') {
    super(message, 409, code);
  }
}

// ── 422 Unprocessable Entity ─────────────────────────────────────────────────
class BusinessLogicError extends AppError {
  /**
   * @param {string} message
   * @param {string} [code]
   * @param {*}      [details]
   */
  constructor(message, code = 'BUSINESS_LOGIC_ERROR', details = null) {
    super(message, 422, code, details);
  }
}

// ── 500 Internal Server Error ─────────────────────────────────────────────────
class InternalError extends AppError {
  /** @param {string} [message] */
  constructor(message = 'Internal server error') {
    super(message, 500, 'INTERNAL_SERVER_ERROR');
    // Internal errors are NOT operational — log the full stack trace
    this.isOperational = false;
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  BusinessLogicError,
  InternalError,
};
