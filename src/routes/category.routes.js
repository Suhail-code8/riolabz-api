'use strict';

const express = require('express');
const categoryController = require('../controllers/category.controller');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const {
  createCategoryValidator,
  updateCategoryValidator,
  categoryIdValidator,
} = require('../validators/category.validator');

const router = express.Router();

// ── Public Routes ─────────────────────────────────────────────────────────────
// Tree must be defined before /:id to avoid interpreting "tree" as an ObjectId
router.get('/tree', categoryController.getCategoryTree);
router.get('/', categoryController.getCategories);
router.get('/:id', categoryIdValidator, categoryController.getCategoryById);

// ── Protected Routes (Admin Only) ─────────────────────────────────────────────
router.use(authenticate, authorize('admin'));

router.post('/', createCategoryValidator, categoryController.createCategory);
router.put('/:id', updateCategoryValidator, categoryController.updateCategory);
router.delete('/:id', categoryIdValidator, categoryController.deleteCategory);

module.exports = router;
