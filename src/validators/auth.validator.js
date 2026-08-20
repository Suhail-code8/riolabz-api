'use strict';

const { body } = require('express-validator');
const validate = require('../middleware/validate');

/**
 * Validation rules for user registration.
 */
const registerValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail(),

  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long'),

  validate,
];

/**
 * Validation rules for user login.
 */
const loginValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail(),

  body('password').notEmpty().withMessage('Password is required'),

  validate,
];

/**
 * Validation rules for updating profile.
 * Rejects sensitive fields like email, role, isActive, password.
 */
const updateProfileValidator = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),

  body('avatar')
    .optional({ nullable: true })
    .trim()
    .isURL()
    .withMessage('Avatar must be a valid URL'),

  // Reject unauthorized modifications
  body('email').not().exists().withMessage('Cannot modify email through this endpoint'),
  body('role').not().exists().withMessage('Cannot modify role through this endpoint'),
  body('isActive').not().exists().withMessage('Cannot modify account status through this endpoint'),
  body('password').not().exists().withMessage('Cannot modify password through this endpoint'),

  validate,
];

/**
 * Validation rules for changing password.
 */
const changePasswordValidator = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),

  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long')
    .custom((value, { req }) => {
      if (value === req.body.currentPassword) {
        throw new Error('New password must be different from current password');
      }
      return true;
    }),

  validate,
];

module.exports = {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  changePasswordValidator,
};
