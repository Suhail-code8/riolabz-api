'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const { AuthenticationError } = require('./AppError');

/**
 * Generate a JWT for a given user ID.
 * Payload contains strictly only the 'sub' claim to prevent leaking sensitive data.
 *
 * @param {string|mongoose.Types.ObjectId} userId
 * @returns {string} Signed JWT
 */
const generateToken = (userId) => {
  return jwt.sign({ sub: userId.toString() }, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
};

/**
 * Verify and decode a JWT.
 * Throws a safe AuthenticationError if the token is invalid, missing, or expired.
 *
 * @param {string} token - The raw JWT string
 * @returns {Object} Decoded payload
 * @throws {AuthenticationError}
 */
const verifyToken = (token) => {
  if (!token) {
    throw new AuthenticationError('No token provided');
  }

  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AuthenticationError('Token has expired', 'TOKEN_EXPIRED');
    }
    // JsonWebTokenError (invalid signature, malformed, etc.)
    throw new AuthenticationError('Invalid token', 'INVALID_TOKEN');
  }
};

module.exports = {
  generateToken,
  verifyToken,
};
