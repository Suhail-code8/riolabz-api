'use strict';

const { body, query, param } = require('express-validator');
const validate = require('../middleware/validate');
const mongoose = require('mongoose');

const objectIdRule = (value) => {
  if (value && !mongoose.Types.ObjectId.isValid(value)) {
    throw new Error('Invalid ObjectId format');
  }
  return true;
};

const createProductValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Product name is required')
    .isLength({ min: 2, max: 200 })
    .withMessage('Name must be between 2 and 200 characters'),

  body('sku').trim().notEmpty().withMessage('SKU is required'),

  body('description').optional().trim(),

  body('price')
    .isFloat({ min: 0 })
    .withMessage('Price must be a number greater than or equal to 0'),

  body('salePrice')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('Sale price must be a number greater than or equal to 0'),

  body('stock')
    .isInt({ min: 0 })
    .withMessage('Stock must be an integer greater than or equal to 0')
    .toInt(),

  body('category').notEmpty().withMessage('Category is required').custom(objectIdRule),

  body('status').optional().isIn(['active', 'inactive', 'archived']).withMessage('Invalid status'),

  body('images').optional().isArray().withMessage('Images must be an array of strings'),
  body('images.*').isString().trim(),

  body('tags').optional().isArray().withMessage('Tags must be an array of strings'),
  body('tags.*').isString().trim().toLowerCase(),

  // Disallow protected fields
  body('slug').not().exists().withMessage('Slug cannot be provided manually'),
  body('createdBy').not().exists().withMessage('CreatedBy cannot be provided manually'),
  body('effectivePrice').not().exists().withMessage('EffectivePrice is computed dynamically'),

  validate,
];

const updateProductValidator = [
  param('id').custom(objectIdRule),

  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Product name cannot be empty')
    .isLength({ min: 2, max: 200 })
    .withMessage('Name must be between 2 and 200 characters'),

  body('sku').optional().trim().notEmpty().withMessage('SKU cannot be empty'),

  body('description').optional().trim(),

  body('price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Price must be a number greater than or equal to 0'),

  body('salePrice')
    .optional({ nullable: true })
    .isFloat({ min: 0 })
    .withMessage('Sale price must be a number greater than or equal to 0'),

  body('stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Stock must be an integer greater than or equal to 0')
    .toInt(),

  body('category').optional().custom(objectIdRule),

  body('status').optional().isIn(['active', 'inactive', 'archived']).withMessage('Invalid status'),

  body('images').optional().isArray(),
  body('tags').optional().isArray(),

  // Disallow protected fields
  body('slug').not().exists(),
  body('createdBy').not().exists(),
  body('effectivePrice').not().exists(),

  validate,
];

const listProductsValidator = [
  query('search').optional().trim(),
  query('categoryId').optional().custom(objectIdRule),

  query('minPrice').optional().isFloat({ min: 0 }).withMessage('minPrice must be >= 0').toFloat(),

  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('maxPrice must be >= 0')
    .toFloat()
    .custom((val, { req }) => {
      if (req.query.minPrice !== undefined && val < req.query.minPrice) {
        throw new Error('maxPrice cannot be less than minPrice');
      }
      return true;
    }),

  query('sort')
    .optional()
    .isIn(['price', 'name', 'createdAt', 'stock'])
    .withMessage('Invalid sort field'),

  query('order').optional().isIn(['asc', 'desc']).withMessage('Invalid order'),

  query('page').optional().isInt({ min: 1 }).withMessage('Page must be >= 1').toInt(),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),

  validate,
];

const productIdValidator = [param('id').custom(objectIdRule), validate];

module.exports = {
  createProductValidator,
  updateProductValidator,
  listProductsValidator,
  productIdValidator,
};
