'use strict';

const path = require('path');

// Load .env file. No-op if variables are already set (e.g. Docker, test env).
require('dotenv').config({ path: path.resolve(process.cwd(), '.env') });

const env = process.env.NODE_ENV || 'development';
const isProduction = env === 'production';
const isTest = env === 'test';
const isDevelopment = env === 'development';

// ── Production-only hard requirements ────────────────────────────────────────
if (isProduction) {
  const requiredInProd = ['MONGODB_URI', 'JWT_SECRET'];
  const missing = requiredInProd.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(
      `[Config] Missing required production environment variables: ${missing.join(', ')}`
    );
  }

  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
    throw new Error('[Config] JWT_SECRET must be at least 32 characters in production');
  }
}

// ── Exported configuration object ────────────────────────────────────────────
const config = {
  env,
  isProduction,
  isDevelopment,
  isTest,

  server: {
    port: parseInt(process.env.PORT, 10) || 3000,
  },

  db: {
    // Lazy getter: supports test environments that inject MONGODB_URI after module load
    get uri() {
      return process.env.MONGODB_URI;
    },
  },

  jwt: {
    /**
     * In production this MUST come from the environment (validated above).
     * In development/test a default is provided but a warning is logged at startup.
     */
    get secret() {
      return (
        process.env.JWT_SECRET || 'dev-secret-do-not-use-in-production-must-be-32-chars-minimum'
      );
    },
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },

  cors: {
    origin: process.env.CORS_ORIGIN || (isProduction ? false : 'http://localhost:3000'),
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 15 * 60 * 1000, // 15 min
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
    authMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX, 10) || 10,
  },

  log: {
    level: process.env.LOG_LEVEL || (isTest ? 'silent' : isProduction ? 'warn' : 'debug'),
  },
};

module.exports = config;
