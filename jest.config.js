'use strict';

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',

  // MongoMemoryReplSet is created once for the entire test suite
  globalSetup: '<rootDir>/tests/integration/setup/globalSetup.js',
  globalTeardown: '<rootDir>/tests/integration/setup/globalTeardown.js',

  // Discover all test files
  testMatch: ['<rootDir>/tests/**/*.test.js'],

  // Timeout: MongoMemoryReplSet can take a few seconds to initialise
  testTimeout: 30000,

  // Coverage
  collectCoverageFrom: [
    '<rootDir>/src/**/*.js',
    '!<rootDir>/src/server.js', // entry point — not unit-testable
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],

  // Always show individual test results
  verbose: true,

  // Ensure Jest exits even if async handles remain open
  forceExit: false,

  // Clear mock state between tests
  clearMocks: true,
};
