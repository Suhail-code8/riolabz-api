'use strict';

const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

/**
 * GET /api/v1/health
 *
 * Returns application status and database connectivity.
 * Intended for load-balancer health checks and uptime monitoring.
 */
router.get('/', (req, res) => {
  const dbState = mongoose.connection.readyState;

  // Mongoose readyState: 0=disconnected, 1=connected, 2=connecting, 3=disconnecting
  const dbStatus = dbState === 1 ? 'connected' : dbState === 2 ? 'connecting' : 'disconnected';

  return res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      environment: process.env.NODE_ENV || 'development',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    },
  });
});

// ── Test-error route ──────────────────────────────────────────────────────────
// Available in non-production environments only.
// Used by integration tests to verify the centralized error handler.
if (process.env.NODE_ENV !== 'production') {
  router.get('/test-error', (_req, _res, next) => {
    next(new Error('Intentional test error to verify error handler'));
  });
}

module.exports = router;
