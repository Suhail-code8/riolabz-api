'use strict';

const Joi = require('joi');

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const userIdParamSchema = Joi.object({
  id: Joi.string().regex(objectIdPattern).required().messages({
    'string.pattern.base': 'Invalid ObjectId format for user id',
  }),
});

const listUsersQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  role: Joi.string().valid('admin', 'customer'),
  isActive: Joi.boolean(),
  search: Joi.string().trim().max(100),
});

const updateUserStatusSchema = Joi.object({
  isActive: Joi.boolean().required(),
});

const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      allowUnknown: true,
    });
    if (error) {
      const details = error.details.map((err) => ({
        field: err.path.join('.'),
        message: err.message,
      }));
      // Using generic Error, errorHandler should catch it or I can just respond 400
      // In this setup, AppError's ValidationError handles it
      const { ValidationError } = require('../utils/AppError');
      return next(new ValidationError('Validation failed', details));
    }
    req[source] = value;
    next();
  };
};

module.exports = {
  listUsersValidator: validate(listUsersQuerySchema, 'query'),
  userIdValidator: validate(userIdParamSchema, 'params'),
  updateUserStatusValidator: [
    validate(userIdParamSchema, 'params'),
    validate(updateUserStatusSchema, 'body'),
  ],
};
