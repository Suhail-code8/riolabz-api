const categoryService = require('../../src/services/category.service');
const { ConflictError, NotFoundError, BusinessLogicError } = require('../../src/utils/AppError');
const Category = require('../../src/models/Category');
const Product = require('../../src/models/Product');

jest.mock('../../src/models/Category', () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn(),
  findByIdAndDelete: jest.fn(),
  bulkWrite: jest.fn(),
}));

jest.mock('../../src/models/Product', () => ({
  countDocuments: jest.fn(),
}));

describe('Category Service Unit Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createCategory()', () => {
    test('creates root category correctly', async () => {
      Category.findOne.mockReturnValue({
        select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(null) }),
      }); // slug generation
      Category.create.mockResolvedValue({ _id: 'cat1', name: 'Root' });

      await categoryService.createCategory({ name: 'Root' }, 'admin123');

      expect(Category.create).toHaveBeenCalledWith(
        expect.objectContaining({
          parent: null,
          ancestors: [],
          depth: 0,
        })
      );
    });

    test('creates child category with correct ancestors and depth', async () => {
      Category.findOne.mockReturnValue({
        select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(null) }),
      });
      Category.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: 'parent1',
          isActive: true,
          ancestors: ['root1'],
        }),
      });

      await categoryService.createCategory({ name: 'Child', parent: 'parent1' }, 'admin123');

      expect(Category.create).toHaveBeenCalledWith(
        expect.objectContaining({
          parent: 'parent1',
          ancestors: ['root1', 'parent1'],
          depth: 2,
        })
      );
    });
  });

  describe('updateCategory() - Validation Rules', () => {
    test('throws NotFoundError if category does not exist', async () => {
      Category.findById.mockResolvedValue(null);
      await expect(categoryService.updateCategory('cat1', {})).rejects.toThrow(NotFoundError);
    });

    test('throws BusinessLogicError on circular reference (self-parent)', async () => {
      const cat = { _id: 'cat1', parent: null, ancestors: [] };
      Category.findById.mockResolvedValue(cat);

      await expect(categoryService.updateCategory('cat1', { parent: 'cat1' })).rejects.toThrow(
        BusinessLogicError
      );
      await expect(categoryService.updateCategory('cat1', { parent: 'cat1' })).rejects.toThrow(
        'A category cannot be its own parent'
      );
    });

    test('throws BusinessLogicError if moving under own descendant', async () => {
      const cat = { _id: 'cat1', parent: null, ancestors: [], toString: () => 'cat1' };
      Category.findById.mockResolvedValue(cat);

      const newParent = {
        _id: 'desc1',
        ancestors: ['cat1'], // the new parent has moving cat as ancestor
      };

      // Mock finding the new parent
      Category.findById.mockImplementation((id) => {
        if (id === 'desc1') return { lean: jest.fn().mockResolvedValue(newParent) };
        return cat;
      });

      await expect(categoryService.updateCategory('cat1', { parent: 'desc1' })).rejects.toThrow(
        BusinessLogicError
      );
      await expect(categoryService.updateCategory('cat1', { parent: 'desc1' })).rejects.toThrow(
        'Cannot move a category under its own descendant'
      );
    });
  });

  describe('deleteCategory()', () => {
    test('throws ConflictError if child categories exist', async () => {
      Category.findById.mockResolvedValue({ _id: 'cat1' });
      Category.countDocuments.mockResolvedValue(1); // has children

      await expect(categoryService.deleteCategory('cat1')).rejects.toThrow(ConflictError);
    });

    test('throws ConflictError if products exist in category', async () => {
      Category.findById.mockResolvedValue({ _id: 'cat1' });
      Category.countDocuments.mockResolvedValue(0); // no children
      Product.countDocuments.mockResolvedValue(1); // has products

      await expect(categoryService.deleteCategory('cat1')).rejects.toThrow(ConflictError);
    });

    test('deletes category if no children and no products exist', async () => {
      Category.findById.mockResolvedValue({ _id: 'cat1' });
      Category.countDocuments.mockResolvedValue(0);
      Product.countDocuments.mockResolvedValue(0);
      Category.findByIdAndDelete.mockResolvedValue({ _id: 'cat1' });

      await categoryService.deleteCategory('cat1');

      expect(Category.findByIdAndDelete).toHaveBeenCalledWith('cat1');
    });
  });
});
