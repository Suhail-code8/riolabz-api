'use strict';

const Joi = require('joi');
const { ValidationError } = require('../utils/AppError');

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createOrderSchema = Joi.object({
  items: Joi.array()
    .items(
      Joi.object({
        product: Joi.string().regex(objectIdPattern).required().messages({
          'string.pattern.base': 'Invalid ObjectId format for product',
        }),
        quantity: Joi.number().integer().min(1).required(),
      })
    )
    .min(1)
    .required(),
});

const getOrdersSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).optional(),
});

const getAdminOrdersSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).optional(),
  status: Joi.string()
    .valid('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')
    .optional(),
  userId: Joi.string().regex(objectIdPattern).optional().messages({
    'string.pattern.base': 'Invalid ObjectId format for userId',
  }),
});

const updateOrderStatusSchema = Joi.object({
  status: Joi.string()
    .valid('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')
    .required(),
});

const orderIdParamSchema = Joi.object({
  id: Joi.string().regex(objectIdPattern).required().messages({
    'string.pattern.base': 'Invalid ObjectId format for order id',
  }),
});

/**
 * Middleware wrapper for Joi schemas
 */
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
      return next(new ValidationError('Validation failed', details));
    }
    // Update req with validated/transformed values
    req[source] = value;
    next();
  };
};

module.exports = {
  createOrderValidator: validate(createOrderSchema, 'body'),
  getOrdersValidator: validate(getOrdersSchema, 'query'),
  getAdminOrdersValidator: validate(getAdminOrdersSchema, 'query'),
  updateOrderStatusValidator: [
    validate(orderIdParamSchema, 'params'),
    validate(updateOrderStatusSchema, 'body'),
  ],
  orderIdParamValidator: validate(orderIdParamSchema, 'params'),
};
