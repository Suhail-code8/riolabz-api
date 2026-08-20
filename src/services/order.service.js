'use strict';

const mongoose = require('mongoose');
const crypto = require('crypto');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Category = require('../models/Category');
const { BusinessLogicError, NotFoundError, ConflictError } = require('../utils/AppError');
const { multiplyMoney, sumMoney } = require('../utils/money');

const ALLOWED_TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

/**
 * Generate a unique, human-readable order number
 */
const generateOrderNumber = () => {
  const timestamp = Date.now().toString(36).toUpperCase();
  const randomStr = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${timestamp}-${randomStr}`;
};

/**
 * Merge duplicate items in the request payload
 */
const mergeDuplicateItems = (items) => {
  const merged = {};
  for (const item of items) {
    if (!merged[item.product]) {
      merged[item.product] = 0;
    }
    merged[item.product] += item.quantity;
  }
  return Object.keys(merged).map((productId) => ({
    product: productId,
    quantity: merged[productId],
  }));
};

/**
 * Validates if the category for a product is truly active (including ancestors)
 */
const checkCategoryActive = async (categoryId, session) => {
  const category = await Category.findById(categoryId).session(session).lean();
  if (!category || !category.isActive) return false;

  if (category.ancestors && category.ancestors.length > 0) {
    const ancestors = await Category.find({ _id: { $in: category.ancestors } })
      .select('isActive')
      .session(session)
      .lean();
    if (ancestors.some((a) => !a.isActive)) return false;
  }
  return true;
};

/**
 * Create a new order (Transaction safe)
 */
const createOrder = async (userId, itemsPayload) => {
  let attempt = 0;
  const MAX_RETRIES = 3;

  while (attempt < MAX_RETRIES) {
    attempt++;
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      const mergedItems = mergeDuplicateItems(itemsPayload);
      const productIds = mergedItems.map((item) => item.product);

      // Fetch all requested products
      const products = await Product.find({ _id: { $in: productIds } })
        .session(session)
        .lean();

      const productMap = new Map();
      products.forEach((p) => productMap.set(p._id.toString(), p));

      const orderItems = [];
      let subtotal = 0;

      for (const item of mergedItems) {
        const product = productMap.get(item.product);

        if (!product) {
          throw new NotFoundError(`Product not found: ${item.product}`);
        }

        if (product.status !== 'active') {
          throw new BusinessLogicError(
            `Product is not available for purchase: ${product.name}`,
            422
          );
        }

        const isCategoryActive = await checkCategoryActive(product.category, session);
        if (!isCategoryActive) {
          throw new BusinessLogicError(`Product category is inactive: ${product.name}`, 422);
        }

        // Backend authoritative pricing
        const unitPrice =
          product.salePrice !== null &&
          product.salePrice !== undefined &&
          product.salePrice < product.price
            ? product.salePrice
            : product.price;

        const lineTotal = multiplyMoney(unitPrice, item.quantity);
        subtotal = sumMoney([subtotal, lineTotal]);

        orderItems.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unitPrice,
          originalPrice: product.price,
          quantity: item.quantity,
          lineTotal,
        });

        // ATOMIC STOCK DECREMENT
        const updateResult = await Product.updateOne(
          {
            _id: product._id,
            status: 'active',
            stock: { $gte: item.quantity },
          },
          {
            $inc: { stock: -item.quantity },
          },
          { session }
        );

        if (updateResult.modifiedCount !== 1) {
          throw new ConflictError(`Insufficient stock for ${product.name}`);
        }
      }

      const orderNumber = generateOrderNumber();
      const total = subtotal;

      // Create the order
      const [order] = await Order.create(
        [
          {
            orderNumber,
            user: userId,
            items: orderItems,
            subtotal,
            total,
            status: 'pending',
            statusHistory: [
              {
                status: 'pending',
                changedAt: new Date(),
                changedBy: userId,
              },
            ],
          },
        ],
        { session }
      );

      await session.commitTransaction();
      return order;
    } catch (error) {
      await session.abortTransaction();

      if (
        error.hasErrorLabel &&
        error.hasErrorLabel('TransientTransactionError') &&
        attempt < MAX_RETRIES
      ) {
        // Retry the transaction
        continue;
      }

      if (error.hasErrorLabel && error.hasErrorLabel('TransientTransactionError')) {
        const { ConflictError } = require('../utils/AppError');
        throw new ConflictError(
          'Order could not be processed due to high concurrency. Please try again.'
        );
      }

      throw error;
    } finally {
      session.endSession();
    }
  } // end while loop
};

/**
 * Get Customer Orders
 */
const getMyOrders = async (userId, pagination) => {
  const { page, limit } = pagination;
  const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));

  const [result] = await Order.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId) } },
    { $sort: { createdAt: -1, _id: 1 } },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        data: [{ $skip: skip }, { $limit: Number(limit) }],
      },
    },
  ]);

  const total = result.metadata.length > 0 ? result.metadata[0].total : 0;
  const data = result.data;
  const totalPages = Math.ceil(total / limit);

  return {
    data,
    meta: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

/**
 * Get single customer order
 */
const getMyOrderById = async (userId, orderId) => {
  const order = await Order.findOne({ _id: orderId, user: userId }).lean();
  if (!order) {
    throw new NotFoundError('Order not found');
  }
  return order;
};

/**
 * Get all orders (Admin)
 */
const getAdminOrders = async (filters, pagination) => {
  const { status, userId } = filters;
  const { page, limit } = pagination;
  const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));

  const matchStage = {};
  if (status) matchStage.status = status;
  if (userId) matchStage.user = new mongoose.Types.ObjectId(userId);

  const [result] = await Order.aggregate([
    { $match: matchStage },
    { $sort: { createdAt: -1, _id: 1 } },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        data: [{ $skip: skip }, { $limit: Number(limit) }],
      },
    },
  ]);

  const total = result.metadata.length > 0 ? result.metadata[0].total : 0;
  const data = result.data;
  const totalPages = Math.ceil(total / limit);

  return {
    data,
    meta: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

/**
 * Get single admin order
 */
const getAdminOrderById = async (orderId) => {
  const order = await Order.findById(orderId).lean();
  if (!order) {
    throw new NotFoundError('Order not found');
  }
  return order;
};

/**
 * Update order status (Admin) with Stock Restoration for Cancellation
 */
const updateOrderStatus = async (orderId, newStatus, adminId) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const order = await Order.findById(orderId).session(session);
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    const currentStatus = order.status;
    const allowedNext = ALLOWED_TRANSITIONS[currentStatus];

    if (!allowedNext || !allowedNext.includes(newStatus)) {
      throw new BusinessLogicError('INVALID_ORDER_STATUS_TRANSITION', 422);
    }

    // Cancellation stock restoration
    if (newStatus === 'cancelled') {
      for (const item of order.items) {
        // Stock restoration for cancelled items.
        // Even if product is archived/inactive, we restore stock
        await Product.updateOne(
          { _id: item.product },
          { $inc: { stock: item.quantity } },
          { session }
        );
      }
    }

    order.status = newStatus;
    order.statusHistory.push({
      status: newStatus,
      changedAt: new Date(),
      changedBy: adminId,
    });

    await order.save({ session });
    await session.commitTransaction();

    return order;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getMyOrderById,
  getAdminOrders,
  getAdminOrderById,
  updateOrderStatus,
};
