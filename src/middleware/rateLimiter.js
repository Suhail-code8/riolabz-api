'use strict';

const rateLimit = require('express-rate-limit');
const config = require('../config');

// ── Shared options ────────────────────────────────────────────────────────────
const sharedOptions = {
  // Use RFC-compliant RateLimit-* headers
  standardHeaders: true,
  // Disable the deprecated X-RateLimit-* headers
  legacyHeaders: false,
  // Skip rate limiting entirely in the test environment
  skip: () => config.isTest,
  // Use the default in-memory store (sufficient for single-process; swap for
  // Redis/ioredis store in a multi-instance production deployment)
};

/**
 * Global rate limiter — applied to all API routes.
 * Limits configurable via RATE_LIMIT_WINDOW_MS and RATE_LIMIT_MAX.
 */
const globalLimiter = rateLimit({
  ...sharedOptions,
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests from this IP. Please try again later.',
    },
  },
});

/**
 * Authentication limiter — stricter, applied to /api/v1/auth routes.
 * Limits configurable via AUTH_RATE_LIMIT_MAX (same window as global).
 *
 * Applied in auth routes during Phase 2.
 */
const authLimiter = rateLimit({
  ...sharedOptions,
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMax,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication attempts from this IP. Please try again later.',
    },
  },
});

module.exports = { globalLimiter, authLimiter };
