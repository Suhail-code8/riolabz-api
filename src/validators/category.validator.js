'use strict';

const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const mongoose = require('mongoose');

const objectIdRule = (value) => {
  if (value && !mongoose.Types.ObjectId.isValid(value)) {
    throw new Error('Invalid ObjectId format');
  }
  return true;
};

const createCategoryValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Category name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('description').optional().trim(),

  body('parent').optional({ nullable: true }).custom(objectIdRule),

  // Prevent clients from overriding server-computed fields
  body('slug').not().exists().withMessage('Slug cannot be provided manually'),
  body('ancestors').not().exists().withMessage('Ancestors cannot be provided manually'),
  body('depth').not().exists().withMessage('Depth cannot be provided manually'),
  body('createdBy').not().exists().withMessage('CreatedBy cannot be provided manually'),

  validate,
];

const updateCategoryValidator = [
  param('id').custom(objectIdRule),

  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Category name cannot be empty')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('description').optional().trim(),

  body('parent').optional({ nullable: true }).custom(objectIdRule),

  body('isActive').optional().isBoolean(),

  // Prevent clients from overriding server-computed fields
  body('slug').not().exists().withMessage('Slug cannot be provided manually'),
  body('ancestors').not().exists().withMessage('Ancestors cannot be provided manually'),
  body('depth').not().exists().withMessage('Depth cannot be provided manually'),
  body('createdBy').not().exists().withMessage('CreatedBy cannot be provided manually'),

  validate,
];

const categoryIdValidator = [param('id').custom(objectIdRule), validate];

module.exports = {
  createCategoryValidator,
  updateCategoryValidator,
  categoryIdValidator,
};
