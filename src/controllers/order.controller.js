'use strict';

const orderService = require('../services/order.service');
const asyncHandler = require('../utils/asyncHandler');

const createOrder = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const itemsPayload = req.body.items;

  const order = await orderService.createOrder(userId, itemsPayload);
  res.status(201).json({
    success: true,
    message: 'Order placed successfully',
    data: order,
  });
});

const getCustomerOrders = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const pagination = {
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  };

  const result = await orderService.getMyOrders(userId, pagination);
  res.status(200).json({
    success: true,
    ...result,
  });
});

const getCustomerOrderById = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const orderId = req.params.id;

  const order = await orderService.getMyOrderById(userId, orderId);
  res.status(200).json({
    success: true,
    data: order,
  });
});

const getAdminOrders = asyncHandler(async (req, res) => {
  const filters = {
    status: req.query.status,
    userId: req.query.userId,
  };
  const pagination = {
    page: req.query.page || 1,
    limit: req.query.limit || 10,
  };

  const result = await orderService.getAdminOrders(filters, pagination);
  res.status(200).json({
    success: true,
    ...result,
  });
});

const getAdminOrderById = asyncHandler(async (req, res) => {
  const orderId = req.params.id;
  const order = await orderService.getAdminOrderById(orderId);
  res.status(200).json({
    success: true,
    data: order,
  });
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const orderId = req.params.id;
  const newStatus = req.body.status;
  const adminId = req.user._id;

  const order = await orderService.updateOrderStatus(orderId, newStatus, adminId);
  res.status(200).json({
    success: true,
    data: order,
  });
});

module.exports = {
  createOrder,
  getCustomerOrders,
  getCustomerOrderById,
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
};
