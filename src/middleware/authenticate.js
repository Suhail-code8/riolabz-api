'use strict';

const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');
const { AuthenticationError, AuthorizationError } = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Express middleware to authenticate requests using JWT.
 *
 * Flow:
 * 1. Extract Bearer token from Authorization header.
 * 2. Verify token signature and expiration.
 * 3. Fetch user from DB using the decoded `sub` claim.
 * 4. Verify user exists and is active.
 * 5. Attach safe user object to `req.user`.
 */
const authenticate = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthenticationError('Authentication required');
  }

  const token = authHeader.split(' ')[1];

  // verifyToken throws AuthenticationError if invalid/expired
  const decoded = verifyToken(token);

  // Database is authoritative. Find user, explicitly excluding password.
  // Using .lean() because we only need the data object, not a full Mongoose document.
  const user = await User.findById(decoded.sub).lean();

  if (!user) {
    throw new AuthenticationError('User associated with this token no longer exists');
  }

  if (!user.isActive) {
    throw new AuthorizationError('Account has been deactivated', 'ACCOUNT_DEACTIVATED');
  }

  // Attach safe user object to request
  req.user = {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    avatar: user.avatar,
  };

  next();
});

module.exports = authenticate;
