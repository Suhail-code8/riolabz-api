'use strict';

const categoryService = require('../services/category.service');
const asyncHandler = require('../utils/asyncHandler');

/**
 * POST /api/v1/categories
 */
const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body, req.user._id);

  res.status(201).json({
    success: true,
    data: category,
  });
});

/**
 * GET /api/v1/categories
 */
const getCategories = asyncHandler(async (req, res) => {
  // Could accept filters like ?isActive=true from req.query
  const filter = {};
  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive === 'true';
  }

  const categories = await categoryService.getCategories(filter);

  res.status(200).json({
    success: true,
    count: categories.length,
    data: categories,
  });
});

/**
 * GET /api/v1/categories/tree
 */
const getCategoryTree = asyncHandler(async (req, res) => {
  // Hide inactive categories by default for tree unless specified (e.g., by admin)
  const filter = {};
  if (req.query.isActive !== undefined) {
    filter.isActive = req.query.isActive === 'true';
  } else if (!req.user || req.user.role !== 'admin') {
    // Only return active categories in tree for public requests by default
    filter.isActive = true;
  }

  const tree = await categoryService.getCategoryTree(filter);

  res.status(200).json({
    success: true,
    data: tree,
  });
});

/**
 * GET /api/v1/categories/:id
 */
const getCategoryById = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryById(req.params.id);

  res.status(200).json({
    success: true,
    data: category,
  });
});

/**
 * PUT /api/v1/categories/:id
 */
const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: 'Category updated successfully',
    data: category,
  });
});

/**
 * DELETE /api/v1/categories/:id
 */
const deleteCategory = asyncHandler(async (req, res) => {
  await categoryService.deleteCategory(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Category deleted successfully',
  });
});

module.exports = {
  createCategory,
  getCategories,
  getCategoryTree,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
