'use strict';

const bcrypt = require('bcrypt');
const User = require('../models/User');
const { generateToken } = require('../utils/jwt');
const { AuthenticationError, AuthorizationError, ConflictError } = require('../utils/AppError');

const SALT_ROUNDS = 12;

/**
 * Register a new user.
 * Strictly forces 'customer' role.
 *
 * @param {Object} data
 * @param {string} data.name
 * @param {string} data.email
 * @param {string} data.password
 * @returns {Object} Safe user data and JWT
 */
const register = async (data) => {
  const normalizedEmail = data.email.trim().toLowerCase();

  // Explicitly check for duplicate to throw a clean 409
  // Alternatively, the global error handler would catch the 11000 error,
  // but an explicit check handles this nicely at the business logic level.
  const existingUser = await User.findOne({ email: normalizedEmail }).lean();
  if (existingUser) {
    throw new ConflictError('Email already in use');
  }

  const hashedPassword = await bcrypt.hash(data.password, SALT_ROUNDS);

  // Build safe user payload explicitly ignoring role, _id, isActive etc from input
  const userPayload = {
    name: data.name,
    email: normalizedEmail,
    password: hashedPassword,
    role: 'customer', // CRITICAL: Force customer role
    isActive: true,
  };

  const user = await User.create(userPayload);

  // Generate token
  const token = generateToken(user._id);

  // Build safe return object
  const userResponse = user.toObject();
  delete userResponse.password;

  return { user: userResponse, token };
};

/**
 * Authenticate a user and return a token.
 *
 * @param {string} email
 * @param {string} password
 * @returns {Object} Safe user data and JWT
 */
const login = async (email, password) => {
  const normalizedEmail = email.trim().toLowerCase();

  // Find user and explicitly select the hidden password field
  const user = await User.findOne({ email: normalizedEmail }).select('+password');

  const genericAuthError = new AuthenticationError('Invalid credentials');

  if (!user) {
    throw genericAuthError; // Do not reveal that email doesn't exist
  }

  // Check if deactivated
  if (!user.isActive) {
    throw new AuthorizationError('Account has been deactivated', 'ACCOUNT_DEACTIVATED');
  }

  // Compare passwords
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw genericAuthError; // Do not reveal that password was wrong
  }

  const token = generateToken(user._id);

  const userResponse = user.toObject();
  delete userResponse.password;

  return { user: userResponse, token };
};

/**
 * Retrieve current user profile.
 *
 * @param {string} userId
 * @returns {Object} Safe user data
 */
const getMe = async (userId) => {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new AuthenticationError('User not found');
  }
  return user;
};

/**
 * Update current user profile.
 * Only allows name and avatar to be updated.
 *
 * @param {string} userId
 * @param {Object} data
 * @returns {Object} Updated safe user data
 */
const updateMe = async (userId, data) => {
  const updates = {};
  if (data.name !== undefined) updates.name = data.name;
  if (data.avatar !== undefined) updates.avatar = data.avatar;

  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  }).lean();

  if (!user) {
    throw new AuthenticationError('User not found');
  }

  return user;
};

/**
 * Change current user's password.
 *
 * @param {string} userId
 * @param {string} currentPassword
 * @param {string} newPassword
 */
const changePassword = async (userId, currentPassword, newPassword) => {
  const user = await User.findById(userId).select('+password');

  if (!user) {
    throw new AuthenticationError('User not found');
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    throw new AuthenticationError('Incorrect current password');
  }

  const hashedPassword = await bcrypt.hash(newPassword, SALT_ROUNDS);
  user.password = hashedPassword;
  await user.save();
};

module.exports = {
  register,
  login,
  getMe,
  updateMe,
  changePassword,
};
