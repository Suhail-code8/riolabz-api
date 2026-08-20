'use strict';

const express = require('express');
const authController = require('../controllers/auth.controller');
const authenticate = require('../middleware/authenticate');
const { authLimiter } = require('../middleware/rateLimiter');
const {
  registerValidator,
  loginValidator,
  updateProfileValidator,
  changePasswordValidator,
} = require('../validators/auth.validator');

const router = express.Router();

// ── Public Routes ─────────────────────────────────────────────────────────────
// Apply stricter rate limiting to authentication endpoints
router.post('/register', authLimiter, registerValidator, authController.register);
router.post('/login', authLimiter, loginValidator, authController.login);

// ── Protected Routes ──────────────────────────────────────────────────────────
// Require valid JWT token
router.use(authenticate);

router.get('/me', authController.getMe);
router.put('/me', updateProfileValidator, authController.updateMe);
router.put('/me/password', changePasswordValidator, authController.changePassword);

if (process.env.NODE_ENV !== 'production') {
  const authorize = require('../middleware/authorize');
  router.get('/test-admin-only', authorize('admin'), (req, res) => {
    res.status(200).json({ success: true, message: 'Admin access granted' });
  });
}

module.exports = router;
