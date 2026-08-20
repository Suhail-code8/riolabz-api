'use strict';

/**
 * Admin seeding script — Phase 7 implementation placeholder.
 *
 * When fully implemented this script will:
 *   1. Connect to MongoDB using MONGODB_URI from the environment
 *   2. Check whether a user with ADMIN_EMAIL already exists
 *   3. If the user exists and is already an admin — report and exit cleanly
 *   4. If the user exists but is not an admin — warn and exit without modifying
 *   5. If no such user exists — create one with role: 'admin' and isActive: true
 *   6. Disconnect and exit
 *
 * Required environment variables:
 *   ADMIN_NAME     — Display name for the admin account
 *   ADMIN_EMAIL    — Email address (used as login credential)
 *   ADMIN_PASSWORD — Plain-text password (will be bcrypt-hashed by this script)
 *
 * Usage:
 *   cp .env.example .env   # fill in ADMIN_* variables
 *   npm run seed:admin
 */

// eslint-disable-next-line no-console
console.log('[seed:admin] Admin seeding script — not yet implemented (Phase 7).');
// eslint-disable-next-line no-console
console.log('[seed:admin] This script will be fully implemented in Phase 7.');

process.exit(0);
