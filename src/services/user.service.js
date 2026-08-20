'use strict';

const User = require('../models/User');
const mongoose = require('mongoose');
const { NotFoundError, BusinessLogicError } = require('../utils/AppError');

/**
 * Get users (Admin only)
 */
const getAdminUsers = async (filters, options) => {
  const { page = 1, limit = 20 } = options;
  const skip = (page - 1) * limit;

  const query = {};

  if (filters.role) {
    query.role = filters.role;
  }

  if (typeof filters.isActive === 'boolean') {
    query.isActive = filters.isActive;
  }

  if (filters.search) {
    query.$or = [
      { name: { $regex: filters.search, $options: 'i' } },
      { email: { $regex: filters.search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select('_id name email role isActive avatar createdAt updatedAt') // explicitly select safe fields, omit password
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(query),
  ]);

  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };
};

/**
 * Get user by ID (Admin only)
 */
const getAdminUserById = async (userId) => {
  const user = await User.findById(userId)
    .select('_id name email role isActive avatar createdAt updatedAt')
    .lean();

  if (!user) {
    throw new NotFoundError('User not found', 'USER_NOT_FOUND');
  }

  return user;
};

/**
 * Update user status (Activate/Deactivate)
 */
const updateUserStatus = async (targetUserId, isActive, adminId) => {
  // 1. Prevent self-deactivation
  if (targetUserId === adminId.toString() && isActive === false) {
    throw new BusinessLogicError(
      'Cannot deactivate your own account',
      'SELF_DEACTIVATION_NOT_ALLOWED'
    );
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const user = await User.findById(targetUserId).session(session);

    if (!user) {
      throw new NotFoundError('User not found', 'USER_NOT_FOUND');
    }

    // Idempotency: return early if status already matches
    if (user.isActive === isActive) {
      await session.commitTransaction();
      return user.toObject({ getters: true });
    }

    // 2. Prevent deactivating the last active admin
    if (user.role === 'admin' && isActive === false) {
      // To prevent write-skew anomalies in MongoDB's snapshot isolation during concurrent
      // deactivations of DIFFERENT admins, we acquire an explicit write lock on the executing admin's document.
      // This serialization ensures accurate active admin counts globally.
      await User.findByIdAndUpdate(adminId, { $set: { updatedAt: new Date() } }, { session });

      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: true }).session(
        session
      );
      if (activeAdminCount <= 1) {
        throw new BusinessLogicError(
          'Cannot deactivate the last active administrator',
          'LAST_ACTIVE_ADMIN_REQUIRED'
        );
      }
    }

    user.isActive = isActive;
    await user.save({ session });

    await session.commitTransaction();

    // Strip password before returning
    const updatedUser = user.toObject({ getters: true });
    delete updatedUser.password;

    return updatedUser;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

module.exports = {
  getAdminUsers,
  getAdminUserById,
  updateUserStatus,
};
