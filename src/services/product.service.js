'use strict';

const Product = require('../models/Product');
const Category = require('../models/Category');
const { ConflictError, NotFoundError, BusinessLogicError } = require('../utils/AppError');

/**
 * URL-safe slug generation
 */
const slugify = (text) => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
};

/**
 * Generate globally unique slug for a product
 */
const generateUniqueSlug = async (name, excludeId = null) => {
  const baseSlug = slugify(name) || 'product';
  let slug = baseSlug;
  let counter = 1;
  let isUnique = false;

  while (!isUnique) {
    const query = { slug };
    if (excludeId) query._id = { $ne: excludeId };
    const existing = await Product.findOne(query).select('_id').lean();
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
 * Ensure the category exists and is active
 */
const validateCategory = async (categoryId) => {
  const category = await Category.findById(categoryId).lean();
  if (!category) {
    throw new NotFoundError('Category not found');
  }
  if (!category.isActive) {
    throw new BusinessLogicError(
      'Cannot assign product to an inactive category',
      'CATEGORY_INACTIVE'
    );
  }
  return category;
};

/**
 * Adds effectivePrice calculation to a plain product object
 */
const computeEffectivePrice = (product) => {
  if (!product) return product;
  const hasValidSale = typeof product.salePrice === 'number' && product.salePrice < product.price;
  product.effectivePrice = hasValidSale ? product.salePrice : product.price;
  return product;
};

const createProduct = async (data, adminId) => {
  await validateCategory(data.category);

  // Normalize SKU
  const sku = data.sku.trim().toUpperCase();

  // Check SKU unique
  const existingSku = await Product.findOne({ sku }).select('_id').lean();
  if (existingSku) {
    throw new ConflictError('A product with this SKU already exists');
  }

  const slug = await generateUniqueSlug(data.name);

  const product = await Product.create({
    ...data,
    sku,
    slug,
    createdBy: adminId,
  });

  return computeEffectivePrice(product.toObject());
};

const updateProduct = async (id, data) => {
  const product = await Product.findById(id);
  if (!product) throw new NotFoundError('Product not found');

  if (data.category && data.category !== product.category.toString()) {
    await validateCategory(data.category);
  }

  if (data.sku !== undefined) {
    const newSku = data.sku.trim().toUpperCase();
    if (newSku !== product.sku) {
      const existingSku = await Product.findOne({ sku: newSku, _id: { $ne: product._id } })
        .select('_id')
        .lean();
      if (existingSku) throw new ConflictError('A product with this SKU already exists');
      product.sku = newSku;
    }
  }

  if (data.name !== undefined && data.name !== product.name) {
    product.name = data.name;
    product.slug = await generateUniqueSlug(data.name, product._id);
  }

  ['description', 'price', 'salePrice', 'stock', 'category', 'status', 'images', 'tags'].forEach(
    (field) => {
      if (data[field] !== undefined) {
        product[field] = data[field];
      }
    }
  );

  // Re-run mongoose validators (specifically salePrice < price)
  try {
    await product.save();
  } catch (err) {
    if (err.name === 'ValidationError') {
      throw new BusinessLogicError(err.message, 'VALIDATION_ERROR');
    }
    throw err;
  }

  return computeEffectivePrice(product.toObject());
};

const deleteProduct = async (id) => {
  const product = await Product.findById(id);
  if (!product) throw new NotFoundError('Product not found');

  // Soft delete / Archival
  product.status = 'archived';
  await product.save();
  return computeEffectivePrice(product.toObject());
};

const getProductById = async (id, forPublic = false) => {
  const product = await Product.findById(id).lean();
  if (!product) throw new NotFoundError('Product not found');

  if (forPublic) {
    if (product.status !== 'active') throw new NotFoundError('Product not found');

    // Ensure the product's category is active (and ancestors)
    const category = await Category.findById(product.category).lean();
    if (!category || !category.isActive) {
      throw new NotFoundError('Product not found');
    }
  }

  return computeEffectivePrice(product);
};

const getCustomerProducts = async (query = {}) => {
  const {
    search,
    category: categoryId,
    minPrice,
    maxPrice,
    page = 1,
    limit = 20,
    sort = 'createdAt',
    order = 'desc',
  } = query;

  const matchStage = { status: 'active' };

  // 1. Text Search
  if (search) {
    matchStage.$text = { $search: search };
  }

  // 2. Category Descendant Resolution
  if (categoryId) {
    const selectedCategory = await Category.findById(categoryId).lean();
    if (!selectedCategory || !selectedCategory.isActive) {
      throw new NotFoundError('Category not found');
    }

    // Ensure all ancestors of the selected category are also active
    if (selectedCategory.ancestors && selectedCategory.ancestors.length > 0) {
      const ancestors = await Category.find({ _id: { $in: selectedCategory.ancestors } })
        .select('isActive')
        .lean();
      if (ancestors.some((a) => !a.isActive)) {
        throw new NotFoundError('Category not found');
      }
    }

    // Fetch descendants that are active
    const descendants = await Category.find({
      ancestors: selectedCategory._id,
      isActive: true,
    })
      .select('ancestors')
      .lean();

    // A descendant is only truly active if ALL its ancestors are active.
    // However, since we already verified the selectedCategory and its ancestors are active,
    // we only need to worry about descendants that might have an inactive intermediate parent.
    // To be safe, we can resolve all inactive categories and exclude descendants that have them.
    const inactiveCategories = await Category.find({ isActive: false }).select('_id').lean();
    const inactiveIds = new Set(inactiveCategories.map((c) => c._id.toString()));

    const validDescendants = descendants.filter((d) => {
      // Check if any ancestor is in the inactive set
      return !d.ancestors.some((ancId) => inactiveIds.has(ancId.toString()));
    });

    const categoryIds = [selectedCategory._id, ...validDescendants.map((d) => d._id)];
    matchStage.category = { $in: categoryIds };
  } else {
    // If no specific category is requested, exclude products in inactive categories
    // AND categories that have an inactive ancestor.
    const allCategories = await Category.find({}).select('_id isActive ancestors').lean();
    const inactiveIds = new Set(
      allCategories.filter((c) => !c.isActive).map((c) => c._id.toString())
    );

    const trulyActiveCategories = allCategories.filter((c) => {
      if (!c.isActive) return false;
      if (c.ancestors && c.ancestors.some((ancId) => inactiveIds.has(ancId.toString())))
        return false;
      return true;
    });

    matchStage.category = { $in: trulyActiveCategories.map((c) => c._id) };
  }

  // Define Aggregation Pipeline
  const pipeline = [{ $match: matchStage }];

  // 3. Add effectivePrice
  pipeline.push({
    $addFields: {
      effectivePrice: {
        $cond: {
          if: {
            $and: [{ $gt: ['$salePrice', null] }, { $lt: ['$salePrice', '$price'] }],
          },
          then: '$salePrice',
          else: '$price',
        },
      },
    },
  });

  // 4. Match minPrice / maxPrice against effectivePrice
  if (minPrice !== undefined || maxPrice !== undefined) {
    const priceFilter = {};
    if (minPrice !== undefined) priceFilter.$gte = Number(minPrice);
    if (maxPrice !== undefined) priceFilter.$lte = Number(maxPrice);
    pipeline.push({ $match: { effectivePrice: priceFilter } });
  }

  // 5. Sorting
  const sortOptions = ['price', 'name', 'createdAt', 'stock', 'effectivePrice'];
  let sortField = sortOptions.includes(sort) ? sort : 'createdAt';
  if (sortField === 'price') sortField = 'effectivePrice'; // When user sorts by price, they usually mean effectivePrice

  const sortDirection = order === 'asc' ? 1 : -1;
  const sortStage = {};

  if (search && sortField === 'createdAt') {
    // If searching, default to text score relevance unless explicitly sorting otherwise
    sortStage.score = { $meta: 'textScore' };
  } else {
    sortStage[sortField] = sortDirection;
  }

  // Tie-breaker for stable pagination
  sortStage._id = 1;
  pipeline.push({ $sort: sortStage });

  // 6. Pagination
  const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));

  // We use $facet to get total count and paginated results simultaneously
  pipeline.push({
    $facet: {
      metadata: [{ $count: 'total' }],
      data: [{ $skip: skip }, { $limit: Number(limit) }],
    },
  });

  const [result] = await Product.aggregate(pipeline);

  const total = result.metadata.length > 0 ? result.metadata[0].total : 0;
  const data = result.data;

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

const getAdminProducts = async (query = {}) => {
  const { page = 1, limit = 20 } = query;
  const skip = (Math.max(1, Number(page)) - 1) * Math.max(1, Number(limit));

  const [data, total] = await Promise.all([
    Product.find({}).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
    Product.countDocuments(),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    data: data.map(computeEffectivePrice),
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

module.exports = {
  createProduct,
  updateProduct,
  deleteProduct,
  getProductById,
  getCustomerProducts,
  getAdminProducts,
};
