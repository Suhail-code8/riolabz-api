'use strict';

const mongoose = require('mongoose');
const Category = require('../models/Category');
const buildCategoryTree = require('../utils/buildCategoryTree');
const { ConflictError, NotFoundError, BusinessLogicError } = require('../utils/AppError');

/**
 * Generate a URL-safe slug from a string.
 */
const slugify = (text) => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // Replace spaces with -
    .replace(/[^\w-]+/g, '') // Remove all non-word chars
    .replace(/--+/g, '-'); // Replace multiple - with single -
};

/**
 * Ensures a slug is globally unique by appending a suffix if necessary.
 */
const generateUniqueSlug = async (name, excludeId = null) => {
  let baseSlug = slugify(name);
  if (!baseSlug) baseSlug = 'category';

  let slug = baseSlug;
  let counter = 1;
  let isUnique = false;

  while (!isUnique) {
    const query = { slug };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const existing = await Category.findOne(query).select('_id').lean();
    if (existing) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    } else {
      isUnique = true;
    }
  }

  return slug;
};

/**
 * Create a new category.
 */
const createCategory = async (data, adminId) => {
  const { name, description, parent } = data;

  const slug = await generateUniqueSlug(name);
  let ancestors = [];
  let depth = 0;

  if (parent) {
    const parentCategory = await Category.findById(parent).lean();
    if (!parentCategory) {
      throw new NotFoundError('Parent category not found');
    }
    if (!parentCategory.isActive) {
      throw new BusinessLogicError(
        'Cannot create a category under an inactive parent',
        'INACTIVE_PARENT'
      );
    }
    ancestors = [...parentCategory.ancestors, parentCategory._id];
    depth = ancestors.length;
  }

  try {
    const category = await Category.create({
      name,
      slug,
      description,
      parent: parent || null,
      ancestors,
      depth,
      createdBy: adminId,
    });
    return category;
  } catch (error) {
    if (error.code === 11000) {
      throw new ConflictError('A category with this name already exists under the chosen parent');
    }
    throw error;
  }
};

/**
 * Get all flat categories, optionally filtered, ordered by depth and name.
 */
const getCategories = async (filter = {}) => {
  return Category.find(filter).sort({ depth: 1, name: 1 }).lean();
};

/**
 * Get category by ID.
 */
const getCategoryById = async (id) => {
  const category = await Category.findById(id).lean();
  if (!category) {
    throw new NotFoundError('Category not found');
  }
  return category;
};

/**
 * Get full category tree.
 */
const getCategoryTree = async (filter = { isActive: true }) => {
  const allCategories = await Category.find(filter).sort({ depth: 1, name: 1 }).lean();
  return buildCategoryTree(allCategories);
};

/**
 * Update and potentially re-parent a category inside a transaction.
 */
const updateCategory = async (id, data) => {
  const { name, description, isActive, parent: newParentIdStr } = data;
  const category = await Category.findById(id);

  if (!category) {
    throw new NotFoundError('Category not found');
  }

  const updates = {};
  if (name !== undefined && name !== category.name) {
    updates.name = name;
    updates.slug = await generateUniqueSlug(name, category._id);
  }
  if (description !== undefined) updates.description = description;
  if (isActive !== undefined) updates.isActive = isActive;

  // Check if reparenting is requested and actually changing
  const isReparenting =
    'parent' in data && newParentIdStr !== (category.parent ? category.parent.toString() : null);

  if (!isReparenting) {
    Object.assign(category, updates);
    try {
      await category.save();
      return category;
    } catch (error) {
      if (error.code === 11000) {
        throw new ConflictError('A category with this name already exists under the chosen parent');
      }
      throw error;
    }
  }

  // --- RE-PARENTING LOGIC ---
  const newParentId = newParentIdStr || null;

  if (newParentId === category._id.toString()) {
    throw new BusinessLogicError(
      'A category cannot be its own parent',
      'CIRCULAR_CATEGORY_REFERENCE'
    );
  }

  let newParent = null;
  let newAncestors = [];
  let newDepth = 0;

  if (newParentId) {
    newParent = await Category.findById(newParentId).lean();
    if (!newParent) {
      throw new NotFoundError('New parent category not found');
    }
    // Check if new parent is a descendant of the moving category
    const isDescendant = newParent.ancestors.some(
      (anc) => anc.toString() === category._id.toString()
    );
    if (isDescendant) {
      throw new BusinessLogicError(
        'Cannot move a category under its own descendant',
        'CIRCULAR_CATEGORY_REFERENCE'
      );
    }

    newAncestors = [...newParent.ancestors, newParent._id];
    newDepth = newAncestors.length;
  }

  const oldAncestors = category.ancestors;

  Object.assign(category, updates);
  category.parent = newParentId;
  category.ancestors = newAncestors;
  category.depth = newDepth;

  // Use transaction
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1. Save moving category
    await category.save({ session });

    // 2. Find all descendants
    const descendants = await Category.find({ ancestors: category._id }).session(session);

    if (descendants.length > 0) {
      // 3. Prepare bulk operations for descendants
      const bulkOps = descendants.map((descendant) => {
        const relativeSuffix = descendant.ancestors.slice(oldAncestors.length + 1);
        const newDescendantAncestors = [...newAncestors, category._id, ...relativeSuffix];

        return {
          updateOne: {
            filter: { _id: descendant._id },
            update: {
              $set: {
                ancestors: newDescendantAncestors,
                depth: newDescendantAncestors.length,
              },
            },
          },
        };
      });

      // 4. Execute bulk write
      await Category.bulkWrite(bulkOps, { session });
    }

    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    if (error.code === 11000) {
      throw new ConflictError('A category with this name already exists under the chosen parent');
    }
    throw error;
  } finally {
    session.endSession();
  }

  return category;
};

/**
 * Delete a category.
 * Rejects if child categories exist.
 */
const deleteCategory = async (id) => {
  const category = await Category.findById(id);
  if (!category) {
    throw new NotFoundError('Category not found');
  }

  const childCount = await Category.countDocuments({ parent: id });
  if (childCount > 0) {
    throw new ConflictError(
      'Cannot delete category because it has child categories',
      'CATEGORY_IN_USE'
    );
  }

  // Check productCount
  const Product = require('../models/Product');
  const productCount = await Product.countDocuments({ category: id });
  if (productCount > 0) {
    throw new ConflictError('Cannot delete a category that contains products', 'CATEGORY_IN_USE');
  }

  await Category.findByIdAndDelete(id);
};

module.exports = {
  createCategory,
  getCategories,
  getCategoryById,
  getCategoryTree,
  updateCategory,
  deleteCategory,
};
