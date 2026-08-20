'use strict';

const productService = require('../../src/services/product.service');
const { ConflictError, NotFoundError, BusinessLogicError } = require('../../src/utils/AppError');
const Product = require('../../src/models/Product');
const Category = require('../../src/models/Category');

jest.mock('../../src/models/Product', () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  aggregate: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock('../../src/models/Category', () => ({
  findById: jest.fn(),
  find: jest.fn(),
}));

describe('Product Service Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createProduct()', () => {
    test('throws NotFoundError if category does not exist', async () => {
      Category.findById.mockReturnValue({ lean: jest.fn().mockResolvedValue(null) });
      await expect(
        productService.createProduct({ category: 'cat1', sku: 'SKU1' }, 'admin1')
      ).rejects.toThrow(NotFoundError);
    });

    test('throws BusinessLogicError if category is inactive', async () => {
      Category.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: 'cat1', isActive: false }),
      });
      await expect(
        productService.createProduct({ category: 'cat1', sku: 'SKU1' }, 'admin1')
      ).rejects.toThrow(BusinessLogicError);
    });

    test('throws ConflictError if SKU already exists', async () => {
      Category.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: 'cat1', isActive: true }),
      });
      Product.findOne.mockReturnValue({
        select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: 'prod1' }) }),
      });
      await expect(
        productService.createProduct({ category: 'cat1', sku: 'SKU1' }, 'admin1')
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('updateProduct()', () => {
    test('throws ConflictError if updating to an existing SKU', async () => {
      Product.findById.mockResolvedValue({ _id: 'prod1', sku: 'OLD-SKU' });
      // The second query checking for SKU conflicts:
      Product.findOne.mockReturnValue({
        select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ _id: 'prod2' }) }),
      });

      await expect(productService.updateProduct('prod1', { sku: 'NEW-SKU' })).rejects.toThrow(
        ConflictError
      );
    });
  });

  describe('deleteProduct() (Archival)', () => {
    test('archives a product rather than physical delete', async () => {
      const mockSave = jest.fn();
      Product.findById.mockResolvedValue({
        _id: 'prod1',
        status: 'active',
        save: mockSave,
        toObject: () => ({ _id: 'prod1', status: 'archived' }),
      });

      const result = await productService.deleteProduct('prod1');
      expect(mockSave).toHaveBeenCalled();
      expect(result.status).toBe('archived');
    });
  });
});
