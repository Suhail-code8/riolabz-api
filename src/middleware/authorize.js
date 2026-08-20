'use strict';

const { AuthorizationError } = require('../utils/AppError');

/**
 * Express middleware to authorize users based on their role.
 * Must be used AFTER the authenticate middleware.
 *
 * Inspects `req.user.role` (which was loaded authoritatively from the DB).
 *
 * @param {...string} roles - Allowed roles (e.g., 'admin', 'customer')
 * @returns {Function} Express middleware
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return next(
        new AuthorizationError('User role not found. Ensure authenticate middleware is used first.')
      );
    }

    if (!roles.includes(req.user.role)) {
      return next(new AuthorizationError('Insufficient permissions', 'INSUFFICIENT_PERMISSIONS'));
    }

    next();
  };
};

module.exports = authorize;
