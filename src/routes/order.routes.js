'use strict';

const express = require('express');
const orderController = require('../controllers/order.controller');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const {
  createOrderValidator,
  getOrdersValidator,
  getAdminOrdersValidator,
  updateOrderStatusValidator,
  orderIdParamValidator,
} = require('../validators/order.validator');

const router = express.Router();

// Admin Routes (must precede /:id)
router.get(
  '/admin',
  authenticate,
  authorize('admin'),
  getAdminOrdersValidator,
  orderController.getAdminOrders
);

router.get(
  '/admin/:id',
  authenticate,
  authorize('admin'),
  orderIdParamValidator,
  orderController.getAdminOrderById
);

router.patch(
  '/admin/:id/status',
  authenticate,
  authorize('admin'),
  updateOrderStatusValidator,
  orderController.updateOrderStatus
);

// Customer Routes
router.post(
  '/',
  authenticate,
  authorize('customer'),
  createOrderValidator,
  orderController.createOrder
);

router.get(
  '/',
  authenticate,
  authorize('customer'),
  getOrdersValidator,
  orderController.getCustomerOrders
);

router.get(
  '/:id',
  authenticate,
  authorize('customer'),
  orderIdParamValidator,
  orderController.getCustomerOrderById
);

module.exports = router;
