'use strict';

const express = require('express');
const { listUsers, getUser, updateUserStatus } = require('../controllers/user.controller');
const {
  listUsersValidator,
  userIdValidator,
  updateUserStatusValidator,
} = require('../validators/user.validator');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');

const router = express.Router();

// All user routes are currently restricted to Admin only.
router.use(authenticate);
router.use(authorize('admin'));

// GET /api/v1/users/admin
router.get('/admin', listUsersValidator, listUsers);

// GET /api/v1/users/admin/:id
router.get('/admin/:id', userIdValidator, getUser);

// PATCH /api/v1/users/admin/:id/status
router.patch('/admin/:id/status', updateUserStatusValidator, updateUserStatus);

module.exports = router;
