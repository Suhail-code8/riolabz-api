'use strict';

const express = require('express');
const productController = require('../controllers/product.controller');
const authenticate = require('../middleware/authenticate');
const authorize = require('../middleware/authorize');
const {
  createProductValidator,
  updateProductValidator,
  listProductsValidator,
  productIdValidator,
} = require('../validators/product.validator');

const router = express.Router();

// Admin Routes (must precede /:id)
router.get(
  '/admin',
  authenticate,
  authorize('admin'),
  listProductsValidator,
  productController.getAdminProducts
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  createProductValidator,
  productController.createProduct
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  updateProductValidator,
  productController.updateProduct
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  productIdValidator,
  productController.deleteProduct
);

// Public Routes
router.get('/', listProductsValidator, productController.getCustomerProducts);

// Optional authentication for public single-product fetch
// (so the controller knows if it's an admin requesting it)
const optionalAuth = (req, res, next) => {
  authenticate(req, res, (err) => {
    // We ignore auth errors here so unauthenticated users just proceed as guests
    if (err) {
      req.user = null;
    }
    next();
  });
};

router.get('/:id', optionalAuth, productIdValidator, productController.getProductById);

module.exports = router;
