'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const config = require('./config');
const requestLogger = require('./middleware/requestLogger');
const { globalLimiter } = require('./middleware/rateLimiter');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const apiRoutes = require('./routes');
const setupSwagger = require('./docs/swagger');

const app = express();

// ── 1. Security headers ───────────────────────────────────────────────────────
// Helmet sets sensible HTTP security headers (CSP, HSTS, X-Frame-Options, etc.)
app.use(helmet());

// ── 2. CORS ───────────────────────────────────────────────────────────────────
// Origin is configured via CORS_ORIGIN env var — never hardcode '*' in production
app.use(
  cors({
    origin: config.cors.origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ── 3. Body parsers ───────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── 4. HTTP request logging (Morgan → Winston) ────────────────────────────────
app.use(requestLogger);

// ── 5. Global rate limiting ───────────────────────────────────────────────────
app.use(globalLimiter);

// ── 6. API routes ─────────────────────────────────────────────────────────────
setupSwagger(app);
app.use('/api/v1', apiRoutes);

// ── 7. 404 handler — must be after all routes ─────────────────────────────────
app.use(notFound);

// ── 8. Centralized error handler — must be last ───────────────────────────────
app.use(errorHandler);

module.exports = app;
