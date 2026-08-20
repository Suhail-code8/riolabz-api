'use strict';

const { NotFoundError } = require('../utils/AppError');

/**
 * 404 fallback middleware.
 *
 * Must be placed AFTER all route definitions.
 * Returns a structured JSON 404 instead of Express's default HTML response.
 */
const notFound = (req, res, next) => {
  next(new NotFoundError(`Route not found`));
};

module.exports = notFound;
