'use strict';

const { roundMoney, multiplyMoney, sumMoney } = require('../../src/utils/money');

describe('Money Utilities', () => {
  describe('roundMoney', () => {
    it('rounds 1.005 to 1.01', () => {
      expect(roundMoney(1.005)).toBe(1.01);
    });

    it('rounds 1.004 to 1.00', () => {
      expect(roundMoney(1.004)).toBe(1.0);
    });
  });

  describe('multiplyMoney', () => {
    it('multiplies and rounds properly (e.g. 0.1 * 0.2 !== 0.02 normally)', () => {
      expect(multiplyMoney(0.1, 0.2)).toBe(0.02);
    });

    it('multiplies and rounds correctly for prices', () => {
      expect(multiplyMoney(19.99, 3)).toBe(59.97);
    });
  });

  describe('sumMoney', () => {
    it('sums and rounds properly avoiding JS float issues (0.1 + 0.2 === 0.3)', () => {
      expect(sumMoney([0.1, 0.2])).toBe(0.3);
    });

    it('sums multiple prices correctly', () => {
      expect(sumMoney([19.99, 29.99, 9.99])).toBe(59.97);
    });
  });
});
