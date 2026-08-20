# Riolabz E-commerce REST API

## Overview

A robust, highly scalable E-commerce REST API built with Node.js and Express. It uses MongoDB and Mongoose for data persistence, featuring deeply nested category hierarchies, atomic stock updates, and a transaction-safe order management system.

## Features

- JWT authentication
- RBAC (Role-Based Access Control: Admin & Customer)
- Admin user management
- Unlimited category hierarchy
- Product management
- Search/filter/sort/pagination
- Parent-category product filtering
- Order management
- Atomic stock handling
- Transactions
- Concurrent oversell protection
- Request logging
- Rate limiting
- Centralized error handling
- Docker
- Automated tests
- Swagger
- Postman

## Tech Stack

- Node.js & Express
- MongoDB & Mongoose
- JWT (jsonwebtoken) & bcrypt
- Jest & Supertest
- Docker & Docker Compose
- Swagger/OpenAPI (swagger-ui-express, yamljs)
- Winston (logging)
- Helmet (security)
- Morgan (HTTP logging)

## Architecture

The API strictly adheres to a layered architecture:

```
Controller
    ?
Service
    ?
Mongoose Model
```

We intentionally omit a traditional Repository layer. Mongoose natively acts as the Repository and Unit of Work via its Model and Session/Transaction mechanisms. Adding an abstraction layer over Mongoose often leads to leaky abstractions or redundant mapping without concrete benefits in a standard Node/MongoDB stack.

## Project Structure

```text
src/
  config/
  controllers/
  docs/
  middleware/
  models/
  routes/
  services/
  utils/
  validators/

tests/
  unit/
  integration/

docs/
  postman/
```

## Environment Setup

Copy the example environment file and configure it:

```bash
cp .env.example .env
```

Update `.env` with your desired configuration (MongoDB URI, JWT secret, ports).

## Local Setup

Ensure you have Node.js and MongoDB installed locally.

```bash
npm install
npm run dev
```

## Docker Setup

You can run the entire stack (API and MongoDB replica set) using Docker Compose. A replica set is required for MongoDB transactions.

```bash
docker compose up --build
```

To stop the application:

```bash
docker compose down
```

## Database

The application connects to MongoDB using Mongoose. Transactions require MongoDB to be running as a replica set, which is fully automated within the provided `docker-compose.yml`.

## Authentication

JSON Web Tokens (JWT) are used for authentication. On successful login or registration, a token is issued. Include it in the `Authorization` header as `Bearer <token>` for protected routes.

## Roles

- `admin`: Full access to system configuration, user management, products, categories, and order fulfillment.
- `customer`: Can view active products, create orders, and track personal order history.

## API Documentation

Interactive Swagger UI is available at:
`GET /api/docs`

The raw OpenAPI YAML/JSON schema is available at:
`GET /api/docs.json`

A complete Postman Collection and Environment configuration can be found in the `docs/postman/` directory.

## Testing

The project features extensive Unit and Integration testing using Jest and Supertest against an in-memory MongoDB instance.

```bash
npm test
npm run test:coverage
```

## Linting

```bash
npm run lint
```

## Formatting

```bash
npm run format:check
npm run format
```

## Security

- **Password hashing**: Passwords are mathematically hashed via `bcrypt` before storage.
- **JWT**: Stateless, cryptographically signed authentication.
- **Role-based access**: Hardened via global custom middleware.
- **Rate limiting**: `express-rate-limit` prevents brute-force abuse.
- **Helmet**: Secures Express apps by setting various HTTP headers.
- **CORS**: Configured for safe cross-origin resource sharing.
- **Validation**: Strict Joi schemas validate all incoming requests, dropping unknown properties.
- **Centralized error handling**: Safely scrubs stack traces in production.
- **Atomic stock updates & Transactions**: Orders utilize atomic `$inc` decrements inside ACID MongoDB transactions to strictly prevent overselling.
- **Protected fields**: Sensitive data like passwords are removed globally using Mongoose `select: false`.

## Category Architecture

Categories use a Materialized Path and Adjacency List hybrid pattern:

- `parent`: Direct hierarchical link.
- `ancestors`: Array of all parent IDs leading back to the root.
- `depth`: Integer representing distance from root.

This supports highly efficient unlimited nesting. Searching for products within an entire subtree only requires querying `category: { $in: [categoryId, ...children] }`, enabling blazing-fast descendant lookups.

## Order Consistency

- **Backend pricing**: Client prices are strictly ignored; the system dynamically re-calculates subtotals utilizing the actual database price.
- **Transaction**: Orders and stock decrements are encapsulated in a single MongoDB transaction.
- **Atomic stock decrement**: Queries explicitly match `{ stock: { $gte: requiredQuantity } }` to guarantee no race conditions.
- **Rollback**: If stock is insufficient, the transaction aborts and rolls back completely.
- **Concurrency protection**: Optimistic and atomic conditions naturally prevent race-condition oversells.
- **Snapshots**: Product name, price, and SKU are snapshotted into the `OrderItem` at checkout to permanently preserve the order's historical integrity regardless of future product updates.

## API Examples

**Register Customer**

```bash
curl -X POST http://localhost:5000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name": "John Doe", "email": "john@test.com", "password": "password123"}'
```

**Get Products**

```bash
curl -X GET "http://localhost:5000/api/v1/products?limit=10"
```
