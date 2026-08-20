'use strict';

/**
 * Server entry point.
 *
 * Responsibilities:
 *   1. Load configuration (triggers dotenv)
 *   2. Connect to MongoDB (fail fast if unavailable)
 *   3. Start the HTTP server
 *   4. Register graceful shutdown handlers
 *
 * The app factory (app.js) is required AFTER the DB connection is established
 * so that any module-level DB interactions during startup are safe.
 */

const { connectDB } = require('./config/database');
const logger = require('./config/logger');
const config = require('./config');

const startServer = async () => {
  try {
    // ── Step 1: Connect to MongoDB ─────────────────────────────────────────────
    // The application will NOT start accepting HTTP traffic until this succeeds.
    await connectDB();

    // ── Step 2: Load and start the Express application ─────────────────────────
    const app = require('./app');

    const server = app.listen(config.server.port, () => {
      logger.info(`Server started on port ${config.server.port} [${config.env}]`);

      if (!config.isProduction && process.env.JWT_SECRET === config.jwt.secret) {
        logger.warn(
          'JWT_SECRET is using the development default. Set a real secret before going to production.'
        );
      }
    });

    // ── Step 3: Graceful shutdown ──────────────────────────────────────────────
    const gracefulShutdown = async (signal) => {
      logger.info(`${signal} received — shutting down gracefully`);

      // Stop accepting new connections; finish in-flight requests
      server.close(async () => {
        logger.info('HTTP server closed');

        try {
          const mongoose = require('mongoose');
          await mongoose.connection.close();
          logger.info('MongoDB connection closed');
        } catch (err) {
          logger.error('Error closing MongoDB connection', { error: err.message });
        }

        process.exit(0);
      });

      // Force-kill after 10 seconds if graceful shutdown stalls
      setTimeout(() => {
        logger.error('Graceful shutdown timed out — forcing exit');
        process.exit(1);
      }, 10_000).unref();
    };

    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

    // ── Step 4: Unhandled rejection safety net ────────────────────────────────
    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled promise rejection — initiating shutdown', {
        reason: reason instanceof Error ? reason.message : reason,
      });
      gracefulShutdown('unhandledRejection');
    });

    return server;
  } catch (err) {
    logger.error('Failed to start server', { error: err.message });
    process.exit(1);
  }
};

startServer();
