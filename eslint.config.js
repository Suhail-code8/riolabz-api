'use strict';

const js = require('@eslint/js');
const globals = require('globals');

/** @type {import('eslint').Linter.Config[]} */
module.exports = [
  // ── Global ignores ──────────────────────────────────────────────────────────
  {
    ignores: ['node_modules/**', 'coverage/**', 'logs/**', 'dist/**'],
  },

  // ── Base recommended rules ──────────────────────────────────────────────────
  js.configs.recommended,

  // ── Source and script files ─────────────────────────────────────────────────
  {
    files: ['src/**/*.js', 'scripts/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        ...globals.es2022,
      },
    },
    rules: {
      // Disallow console — use the Winston logger instead
      'no-console': 'warn',
      // Unused vars are usually bugs; allow underscore-prefixed params (e.g. _req)
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Prefer const/let over var
      'no-var': 'error',
      'prefer-const': 'error',
      // Strict equality
      eqeqeq: ['error', 'always'],
      // Don't throw literals — always throw Error instances
      'no-throw-literal': 'error',
    },
  },

  // ── Test files ──────────────────────────────────────────────────────────────
  {
    files: ['tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
        ...globals.jest,
      },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-var': 'error',
      'prefer-const': 'error',
      // Allow console in test files for debugging
      'no-console': 'off',
    },
  },
];
