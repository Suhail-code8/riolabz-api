'use strict';

/**
 * Rounds a number to 2 decimal places properly handling JavaScript floating point errors.
 * @param {number} amount - The amount to round
 * @returns {number} Rounded amount
 */
const roundMoney = (amount) => {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
};

/**
 * Multiplies two numbers (like price and quantity) and returns rounded 2 decimal float.
 * @param {number} a - First number
 * @param {number} b - Second number
 * @returns {number} Result of multiplication rounded to 2 decimal places
 */
const multiplyMoney = (a, b) => {
  return roundMoney(a * b);
};

/**
 * Sums an array of money amounts and returns rounded 2 decimal float.
 * @param {number[]} amounts - Array of numbers to sum
 * @returns {number} Result rounded to 2 decimal places
 */
const sumMoney = (amounts) => {
  const sum = amounts.reduce((acc, curr) => acc + curr, 0);
  return roundMoney(sum);
};

module.exports = {
  roundMoney,
  multiplyMoney,
  sumMoney,
};
