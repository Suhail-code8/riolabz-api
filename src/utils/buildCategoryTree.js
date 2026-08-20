'use strict';

/**
 * Builds a nested tree structure from a flat array of categories.
 * O(n) complexity using a Map for lookups.
 *
 * @param {Array} categories - Array of flat category objects
 * @param {Object} options - Configuration options
 * @param {boolean} options.promoteOrphans - Whether to promote categories with missing parents to roots (default: false)
 * @returns {Array} - Array of root category objects, each containing a `children` array
 */
const buildCategoryTree = (categories, options = {}) => {
  const { promoteOrphans = false } = options;
  const categoryMap = new Map();
  const roots = [];

  // First pass: initialize all categories in the map with a children array
  for (const cat of categories) {
    const catData = cat.toObject ? cat.toObject() : { ...cat };
    catData.children = [];
    categoryMap.set(catData._id.toString(), catData);
  }

  // Second pass: attach to parents or to roots
  for (const cat of categoryMap.values()) {
    if (cat.parent) {
      const parentIdStr = cat.parent.toString();
      const parent = categoryMap.get(parentIdStr);
      if (parent) {
        parent.children.push(cat);
      } else if (promoteOrphans) {
        // Orphaned category: its parent doesn't exist in the provided dataset.
        // If promoteOrphans is true, treat as a root. Otherwise, it is dropped from the tree.
        roots.push(cat);
      }
    } else {
      roots.push(cat);
    }
  }

  return roots;
};

module.exports = buildCategoryTree;
