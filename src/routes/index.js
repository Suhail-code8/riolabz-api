'use strict';

const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const categoryRoutes = require('./category.routes');
const productRoutes = require('./product.routes');

/**
 * API v1 root router.
 *
 * Business domain routers (auth, users, categories, products, orders) will be
 * mounted here in subsequent phases.
 */
const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);

const orderRoutes = require('./order.routes');
const userRoutes = require('./user.routes');

// Phase 3+: categories, products, orders routes will be added here
router.use('/orders', orderRoutes);
router.use('/users', userRoutes);

module.exports = router;
