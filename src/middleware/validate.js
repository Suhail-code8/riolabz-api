'use strict';

const { validationResult } = require('express-validator');
const { ValidationError } = require('../utils/AppError');

/**
 * Middleware that checks for express-validator errors.
 * If errors exist, it throws an AppError ValidationError which is formatted
 * nicely by the global errorHandler.
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);

  if (errors.isEmpty()) {
    return next();
  }

  const details = errors.array().map((err) => ({
    field: err.path || err.param,
    message: err.msg,
  }));

  next(new ValidationError('Validation failed', details));
};

module.exports = validate;
