'use strict';

/**
 * Wraps an async Express route handler so that any rejected promise is forwarded
 * to Express's next() error handler — eliminating the need for try/catch in every
 * async controller.
 *
 * Note: express-async-errors is also installed as a safety net, but this explicit
 * wrapper is preferred in controllers for clarity.
 *
 * Usage:
 *   router.get('/route', asyncHandler(async (req, res) => {
 *     const data = await someService();
 *     res.json({ success: true, data });
 *   }));
 *
 * @param {Function} fn - Async route handler function
 * @returns {Function} Express-compatible middleware
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
