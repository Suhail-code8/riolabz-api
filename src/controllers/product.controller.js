'use strict';

const productService = require('../services/product.service');
const asyncHandler = require('../utils/asyncHandler');

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body, req.user._id);
  res.status(201).json({ success: true, data: product });
});

const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.params.id, req.body);
  res.status(200).json({ success: true, data: product });
});

const deleteProduct = asyncHandler(async (req, res) => {
  await productService.deleteProduct(req.params.id);
  res.status(200).json({ success: true, data: null });
});

const getProductById = asyncHandler(async (req, res) => {
  // If not admin, restrict to active products only
  const isAdmin = req.user && req.user.role === 'admin';
  const forPublic = !isAdmin;

  const product = await productService.getProductById(req.params.id, forPublic);
  res.status(200).json({ success: true, data: product });
});

const getCustomerProducts = asyncHandler(async (req, res) => {
  const result = await productService.getCustomerProducts(req.query);
  res.status(200).json({ success: true, ...result });
});

const getAdminProducts = asyncHandler(async (req, res) => {
  const result = await productService.getAdminProducts(req.query);
  res.status(200).json({ success: true, ...result });
});

module.exports = {
  createProduct,
  updateProduct,
  deleteProduct,
  getProductById,
  getCustomerProducts,
  getAdminProducts,
};
