'use strict';

const userService = require('../services/user.service');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Get all users (Admin only)
 * @route   GET /api/v1/users/admin
 * @access  Private/Admin
 */
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, role, isActive, search } = req.query;

  const filters = { search, role };
  if (isActive !== undefined) {
    filters.isActive = isActive;
  }

  const options = {
    page: parseInt(page, 10) || 1,
    limit: parseInt(limit, 10) || 20,
  };

  const result = await userService.getAdminUsers(filters, options);

  res.status(200).json({
    success: true,
    data: result,
  });
});

/**
 * @desc    Get user by ID (Admin only)
 * @route   GET /api/v1/users/admin/:id
 * @access  Private/Admin
 */
const getUser = asyncHandler(async (req, res) => {
  const user = await userService.getAdminUserById(req.params.id);

  res.status(200).json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Activate/Deactivate user
 * @route   PATCH /api/v1/users/admin/:id/status
 * @access  Private/Admin
 */
const updateUserStatus = asyncHandler(async (req, res) => {
  const { isActive } = req.body;
  const adminId = req.user._id;

  const user = await userService.updateUserStatus(req.params.id, isActive, adminId);

  res.status(200).json({
    success: true,
    data: user,
  });
});

module.exports = {
  listUsers,
  getUser,
  updateUserStatus,
};
