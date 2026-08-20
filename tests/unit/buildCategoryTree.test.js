'use strict';

const buildCategoryTree = require('../../src/utils/buildCategoryTree');

describe('buildCategoryTree Utility', () => {
  test('returns empty array when input is empty', () => {
    expect(buildCategoryTree([])).toEqual([]);
  });

  test('builds single root tree correctly', () => {
    const input = [{ _id: '1', name: 'Root', parent: null }];

    const expected = [{ _id: '1', name: 'Root', parent: null, children: [] }];

    expect(buildCategoryTree(input)).toEqual(expected);
  });

  test('builds multiple roots correctly', () => {
    const input = [
      { _id: '1', name: 'Root 1', parent: null },
      { _id: '2', name: 'Root 2', parent: null },
    ];

    const expected = [
      { _id: '1', name: 'Root 1', parent: null, children: [] },
      { _id: '2', name: 'Root 2', parent: null, children: [] },
    ];

    expect(buildCategoryTree(input)).toEqual(expected);
  });

  test('builds a deep nested hierarchy correctly', () => {
    // Root -> Child -> Grandchild -> GreatGrandchild
    const input = [
      { _id: '1', name: 'Root', parent: null },
      { _id: '2', name: 'Child', parent: '1' },
      { _id: '4', name: 'GreatGrandchild', parent: '3' },
      { _id: '3', name: 'Grandchild', parent: '2' },
    ];

    const tree = buildCategoryTree(input);

    expect(tree.length).toBe(1);
    expect(tree[0]._id).toBe('1');
    expect(tree[0].children.length).toBe(1);
    expect(tree[0].children[0]._id).toBe('2');
    expect(tree[0].children[0].children.length).toBe(1);
    expect(tree[0].children[0].children[0]._id).toBe('3');
    expect(tree[0].children[0].children[0].children.length).toBe(1);
    expect(tree[0].children[0].children[0].children[0]._id).toBe('4');
  });

  test('treats orphaned categories (missing parent in dataset) as roots if promoteOrphans is true', () => {
    const input = [
      { _id: '1', name: 'Valid Root', parent: null },
      { _id: '2', name: 'Orphan', parent: 'non-existent-id' },
    ];

    const tree = buildCategoryTree(input, { promoteOrphans: true });
    expect(tree.length).toBe(2);
    expect(tree[1]._id).toBe('2');
  });

  test('drops orphaned categories from the tree by default', () => {
    const input = [
      { _id: '1', name: 'Valid Root', parent: null },
      { _id: '2', name: 'Orphan', parent: 'non-existent-id' },
    ];

    const tree = buildCategoryTree(input);
    expect(tree.length).toBe(1);
    expect(tree[0]._id).toBe('1');
  });
});
