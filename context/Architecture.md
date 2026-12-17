# Petshop Architecture

## 1. Architecture Overview

Petshop uses a TypeScript monorepo with a separately runnable frontend and backend.

- Frontend: React, Next.js App Router, TypeScript, Tailwind CSS
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL using the `pg` driver through a repository/data-access layer
- Client state: Zustand
- Server state: TanStack Query
- API style: internal versioned REST API using JSON
- Authentication: short-lived JWT access tokens and rotated refresh tokens
- Mobile verification: Kavenegar SMS service
- Package manager: npm

Use an active Node.js LTS release. Do not depend on an unpinned non-LTS release merely because it is numerically newer.

```mermaid
flowchart TD
    Browser["Browser: React and Next.js"] -->|HTTPS and JSON| API["Express REST API"]
    API --> Service["Application Services"]
    Service --> Repo["Repositories"]
    Repo --> DB[(PostgreSQL)]
    Service --> SMS["Kavenegar SMS"]
    Service --> Media["Local Media Storage"]
```

## 2. Monorepo Structure

```text
petshop/
├── AGENTS.md
├── context/
│   ├── Project.md
│   ├── Architecture.md
│   ├── Feature.md
│   ├── UI.md
│   └── Tasks.md
├── package.json
├── package-lock.json
├── .editorconfig
├── .gitignore
├── .env.example
├── ui/
│   └── ui.png
├── app/
│   ├── frontend/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   ├── hooks/
│   │   │   ├── lib/
│   │   │   ├── providers/
│   │   │   ├── store/
│   │   │   ├── styles/
│   │   │   └── types/
│   │   ├── public/
│   │   ├── tests/
│   │   └── package.json
│   └── backend/
│       ├── src/
│       │   ├── config/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── addresses/
│       │   │   ├── products/
│       │   │   ├── categories/
│       │   │   ├── carts/
│       │   │   ├── orders/
│       │   │   ├── reviews/
│       │   │   ├── favorites/
│       │   │   └── admin/
│       │   ├── shared/
│       │   │   ├── database/
│       │   │   ├── errors/
│       │   │   ├── middleware/
│       │   │   ├── security/
│       │   │   ├── storage/
│       │   │   ├── validation/
│       │   │   └── utils/
│       │   ├── app.ts
│       │   └── server.ts
│       ├── migrations/
│       ├── seeds/
│       ├── uploads/
│       ├── tests/
│       └── package.json
└── packages/
    ├── contracts/
    ├── eslint-config/
    └── tsconfig/
```

Each backend module should normally contain its route, controller, service, repository, validation schema, types, and tests. Avoid a single global folder containing unrelated controllers or services.

### 2.1 Backend File Naming

- Name backend TypeScript modules using `<module-or-entity>.<file-type>.ts`; compiled output uses `.js`.
- Use the singular entity name for entity-specific files and the module name for module-level files.
- Examples: `auth.controller.ts`, `product.service.ts`, and `user.model.ts`.
- Keep the module or entity name and file type in lowercase; separate words within either part with hyphens when needed.

## 3. Frontend Architecture

### 3.1 Rendering Strategy

- Use Server Components by default for public, read-heavy pages.
- Use Client Components only when browser state, events, or client-only APIs are required.
- Use server rendering or static generation for SEO-relevant storefront pages where practical.
- Keep authenticated dashboard data dynamic and protected.
- Do not fetch internal data through the browser when a Server Component can securely call the API.

### 3.2 State Ownership

| State type                           | Owner                            |
| ------------------------------------ | -------------------------------- |
| Component-only interaction state     | React `useState` or `useReducer` |
| Shared client UI state               | Zustand                          |
| Remote API data and cache            | TanStack Query                   |
| Authentication truth and permissions | Backend                          |
| Cart prices, stock, order totals     | Backend                          |
| URL filters, search, sort, page      | URL search parameters            |

Do not duplicate the same remote data across Zustand and TanStack Query. Zustand should not become an unstructured global cache.

### 3.3 Frontend Boundaries

- `app/`: routes, layouts, loading states, error boundaries, and metadata
- `features/`: feature-specific UI and client logic
- `components/`: reusable design-system and cross-feature components
- `lib/api/`: typed API client and request helpers
- `store/`: small Zustand stores
- `providers/`: query, authentication, notification, and theme providers
- `types/`: frontend-only types; API contracts belong in `packages/contracts`

## 4. Backend Architecture

Use a modular layered architecture:

```text
Route -> Middleware -> Controller -> Service -> Repository -> PostgreSQL
```

### Responsibilities

- Route: endpoint registration and middleware composition
- Middleware: authentication, authorization, validation, rate limiting, and upload handling
- Controller: translate HTTP input and output; no business logic
- Service: business rules, transactions, authorization decisions, and orchestration
- Repository: parameterized SQL and data mapping
- Validation: runtime request validation before controller execution

Controllers must remain thin. Repositories must not know about HTTP request or response objects.

## 5. Database Design

Use PostgreSQL migrations for every schema change. Use UUID primary keys, `timestamptz` timestamps, explicit foreign keys, and database constraints.

### Core Tables

| Table            | Purpose                                                   |
| ---------------- | --------------------------------------------------------- |
| `users`          | Identity, credentials, role, verification, account status |
| `addresses`      | Customer delivery addresses                               |
| `categories`     | Hierarchical product categories                           |
| `products`       | Product catalog, price, stock, visibility, slug           |
| `product_images` | Ordered product media                                     |
| `carts`          | Active customer carts                                     |
| `cart_items`     | Cart product quantities                                   |
| `orders`         | Order header, totals, status, delivery snapshot           |
| `order_items`    | Immutable product and price snapshots                     |
| `comments`       | Moderated written product feedback                        |
| `ratings`        | One numeric product rating per eligible customer          |
| `favorites`      | Customer-product favorites                                |
| `otp_codes`      | Hashed, expiring verification codes and attempt counts    |
| `refresh_tokens` | Hashed token records, rotation, revocation, and expiry    |
| `audit_logs`     | Administrative and security-sensitive events              |

### Important Columns and Constraints

#### `users`

- `id uuid primary key`
- `username varchar unique null`
- `email varchar unique null`
- `mobile varchar unique not null`
- `password_hash text not null`
- `role enum/customer/admin`
- `mobile_verified_at timestamptz null`
- `status enum/active/suspended/deleted`
- `created_at`, `updated_at`, `deleted_at`
- Require at least one supported login identifier and a verified mobile number before ordering.

#### `categories`

- `id`, `name`, `slug`, `description`
- `parent_id` self-reference, nullable
- `is_active`, timestamps, `deleted_at`
- Unique active slug
- Prevent circular parent relationships

#### `products`

- `id`, `title`, `slug`, `description`
- `price_amount bigint` stored as integer Iranian toman consistently
- `stock_quantity integer check >= 0`
- `category_id`
- `is_active`, `is_featured`
- `created_at`, `updated_at`, `deleted_at`
- Rating averages are derived or cached from `ratings`; never accept an average from clients.

#### `orders`

- Store immutable delivery address, product title, unit price, quantity, and totals as order snapshots.
- Do not recalculate historical order values from mutable product records.
- Use database transactions for checkout and inventory updates.

### Deletion Policy

- Soft delete or deactivate users, products, and categories.
- Never hard-delete an order after creation.
- Hard-delete expired OTP records and revoked refresh-token records during cleanup.
- Administrative changes that affect access, catalog, inventory, moderation, or orders must create audit entries.

## 6. Authentication and Authorization

### Authentication Flow

1. User registers with mobile, password, and optional username/email.
2. Backend normalizes and validates identifiers.
3. Password is hashed with Argon2id.
4. A random OTP is generated, stored only as a hash, rate-limited, and sent through Kavenegar.
5. User verifies the mobile number.
6. Login issues a short-lived access token and a rotated refresh token.
7. Refresh tokens are stored as hashes and delivered in `Secure`, `HttpOnly`, `SameSite` cookies.
8. Logout revokes the active refresh token.

### Token Rules

- Access token target lifetime: 10 to 15 minutes
- Refresh token target lifetime: 7 to 30 days, configured by environment
- Rotate refresh tokens on every use.
- Detect reuse of revoked rotated tokens and revoke the affected token family.
- Never store raw refresh tokens in the database.
- Prefer HttpOnly cookies for refresh tokens; do not persist authentication tokens in `localStorage`.

### Authorization

- Enforce roles and resource ownership in backend middleware and services.
- UI route guards improve UX but are never the security boundary.
- Administrator routes require the `admin` role.
- Customer resources must be scoped to the authenticated user unless an explicit administrator operation permits access.

## 7. API Design

Base path:

```text
/api/v1
```

### Response Envelope

Successful single-resource response:

```json
{
  "success": true,
  "data": {},
  "meta": null
}
```

Successful collection response:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "pageSize": 20,
    "totalItems": 125,
    "totalPages": 7
  }
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields.",
    "fields": {
      "mobile": ["Mobile number format is invalid."]
    },
    "requestId": "generated-request-id"
  }
}
```

Do not expose stack traces, SQL errors, secret values, token contents, or internal file paths to clients.

### Endpoint Groups

- `/auth`: register, verify mobile, resend OTP, login, refresh, logout, forgot/reset password
- `/users/me`: profile, addresses, password, comments, ratings, favorites, orders
- `/products`: listing, search, details, comments, ratings
- `/categories`: hierarchy and category product listings
- `/cart`: current cart and cart items
- `/orders`: checkout, list, details, eligible cancellation
- `/admin/products`: product and media management
- `/admin/categories`: category management
- `/admin/users`: user and account-status management
- `/admin/orders`: order inspection and valid status updates
- `/admin/comments`: moderation
- `/admin/audit-logs`: read-only audit access

### Cart and Checkout

| Method and path                      | Request and behavior                                                  |
| ------------------------------------ | --------------------------------------------------------------------- |
| `GET /cart`                          | Current cart, stock availability, server totals, and checkout version |
| `POST /cart/items`                   | `{ productId, quantity }` adds units to the current quantity          |
| `PUT /cart/items/:productId`         | `{ quantity }` replaces the quantity of an existing line              |
| `DELETE /cart/items/:productId`      | Removes one line and returns the current cart                         |
| `DELETE /cart`                       | Clears the current cart and returns the empty cart                    |
| `POST /orders`                       | `{ addressId, cartVersion }` with `Idempotency-Key` creates an order  |
| `GET /orders?page=1&pageSize=20`     | Lists the current customer's orders using the pagination envelope     |
| `GET /orders/:orderId`               | Returns snapshots, status history, and cancellation eligibility       |
| `POST /orders/:orderId/cancellation` | Cancels an eligible order and returns its updated details             |

The public product detail response includes `purchaseLimit`, the current stock
capped at the cart's per-item maximum. Catalog listing responses expose stock
availability as a boolean. Cart mutations and checkout recheck availability.

All routes in the table require a verified customer session. Quantities range
from 1 through the `maxItemQuantity` returned by the cart. Money fields use
decimal strings in integer Iranian toman. Stock conflicts include `productId`
and `availableQuantity` in the error envelope's `fields` object. Adding to a
cart does not reserve stock.

Send the latest cart `version` as `cartVersion`. The checkout compares the
version with the locked products, quantities, and prices and returns
`CART_CHANGED` with HTTP 409 if the cart needs review. The customer-scoped
idempotency key binds the address and cart version to one order. The first
successful response has status 201 and a successful replay has status 200.
MVP delivery and discount amounts are zero, with payment due upon delivery.

Before shipment, customers can cancel orders in `pending_confirmation`,
`confirmed`, or `processing`. Cancellation records the transition and restores
inventory in the same transaction. Requests for unavailable transitions return
HTTP 409. Orders belonging to another customer return HTTP 404.

### API Rules

- Validate body, path, and query inputs at runtime.
- Use consistent status codes and machine-readable error codes.
- Use cursor or page-based pagination consistently; MVP uses page-based pagination.
- Use allow-listed sort fields.
- Normalize search input and escape wildcard behavior.
- Make order creation idempotent using an idempotency key.
- Return `409 Conflict` for stock races and invalid state transitions.

## 8. Search and Indexing

Searchable product fields:

- Title
- Slug
- Description
- Category name

Recommended indexes:

- Unique indexes for normalized mobile, email, username, and active slugs
- B-tree indexes for category, price, creation time, status, and foreign keys
- PostgreSQL full-text or trigram index for product search when basic `ILIKE` no longer meets quality targets
- Composite indexes based on measured query patterns

Do not add speculative indexes without checking actual query plans.

## 9. File Uploads

- Product image upload is administrator-only.
- Allowed formats: JPEG, PNG, and WebP.
- Maximum size: 5 MB per image.
- Maximum product images: 8.
- Validate MIME signature, not only the filename extension.
- Generate unique server-side filenames.
- Prevent path traversal.
- Store files outside executable source directories.
- Generate optimized variants or convert to WebP when image processing is introduced.
- Delete abandoned files after failed database operations.
- Expose media through a controlled static route in local development.

## 10. SMS Integration

- Place Kavenegar behind an `SmsProvider` interface.
- Provide a fake provider for development and automated tests.
- Never log raw OTP values in normal application logs.
- Enforce send cooldown, expiry, attempt limit, and daily limits.
- Treat provider failures as recoverable and show a safe retry message.

## 11. Security Controls

- Argon2id password hashing with configuration stored centrally
- Helmet security headers
- Strict CORS allow-list in local and production configurations
- CSRF protection appropriate to the selected cookie strategy
- Request body size limits
- Parameterized SQL only
- Runtime input validation
- Authentication rate limiting
- OTP send and verify throttling
- Five failed login attempts per rolling window before temporary throttling
- Refresh-token rotation and revocation
- Secure cookie settings outside local HTTP development
- Sensitive-field redaction in logs
- Audit logging for privileged actions
- Safe error mapping
- Dependency and license review before adding packages

Rate limiting is required for authentication and abuse-sensitive routes even though a global rate limit is not required for every public read endpoint.

## 12. Logging and Observability

- Use structured JSON logs on the backend.
- Add a request ID to every request and error response.
- Log method, route template, status, duration, and request ID.
- Do not log passwords, access tokens, refresh tokens, OTPs, cookies, full authorization headers, or unnecessary personal data.
- Record expected business failures at an appropriate level without stack-noise.
- Keep `audit_logs` separate from application logs.

## 13. Validation and Error Handling

- Use one validation library consistently across the backend.
- Convert validation failures into the standard error envelope.
- Use typed application errors with stable error codes.
- A final not-found middleware returns JSON for API routes.
- A final error middleware handles unknown failures and preserves request IDs.
- Frontend error boundaries must provide retry or recovery paths where possible.

## 14. Testing Strategy

### Unit Tests

- Business rules and pure utilities
- Order totals and state transitions
- Authorization policies
- Validation and data mapping

### Integration Tests

- API routes with Supertest
- PostgreSQL repositories against an isolated test database
- Authentication, token rotation, OTP limits, checkout transactions, and permissions

### End-to-End Tests

- Playwright for critical guest, customer, and administrator journeys
- Mobile verification uses a fake SMS provider in tests

### Tools

- Vitest
- React Testing Library
- Supertest
- Playwright

Required commands should include type checking, linting, unit/integration tests, end-to-end tests, and production builds.

## 15. Environment Configuration

Provide `.env.example` files without real secrets.

Expected variables include:

```text
NODE_ENV
WEB_ORIGIN
API_PORT
DATABASE_URL
ACCESS_TOKEN_SECRET
ACCESS_TOKEN_TTL
REFRESH_TOKEN_SECRET
REFRESH_TOKEN_TTL
COOKIE_SECRET
KAVENEGAR_API_KEY
KAVENEGAR_TEMPLATE
SMS_PROVIDER
OTP_HASH_SECRET
OTP_TTL_SECONDS
OTP_RESEND_COOLDOWN_SECONDS
OTP_DAILY_SEND_LIMIT
OTP_MAX_ATTEMPTS
LOGIN_ATTEMPT_WINDOW_SECONDS
LOGIN_LOCK_SECONDS
UPLOAD_DIRECTORY
MAX_UPLOAD_SIZE_BYTES
LOG_LEVEL
```

Fail fast at startup when required environment variables are missing or invalid.

## 16. Local Development

- `npm install` installs workspace dependencies.
- Root scripts orchestrate web and API commands.
- PostgreSQL runs locally.
- Migrations run before seeds.
- Seed scripts create synthetic categories, products, customers, comments, ratings, orders, and one local administrator account from environment-provided credentials.
- Never commit generated uploads, logs, database dumps, or `.env` files.

## 17. Architectural Decisions

Record meaningful decisions in an `docs/adr/` directory using short Architecture Decision Records. Create an ADR when changing authentication strategy, database access approach, storage provider, API versioning, state management, or a cross-cutting dependency.

Do not silently change an approved architectural decision. Update the relevant documentation and request approval first.

## 18. Foundation Runtime Configuration

Phase 1 validates only NODE_ENV, API_PORT, WEB_ORIGIN, COOKIE_SECRET, LOG_LEVEL, BODY_LIMIT_BYTES, and SHUTDOWN_TIMEOUT_MS. Database, token, and SMS configuration becomes required with its respective module. See README.md for defaults and bounds.

Phase 2 additionally requires `DATABASE_URL` and validates bounded pool size,
idle timeout, and connection timeout settings. Local development uses `pet_shop`
on port 5432; database tests require a separate database ending in `_test`.
Startup checks connectivity before accepting HTTP requests and shutdown closes
the pool after draining requests. Migrations and seeds use immutable SQL files,
SHA-256 checksums, advisory locks, and one transaction per file. Money is stored
as integer Iranian toman. Demo credentials remain disabled until Phase 3 adds
Argon2id provisioning from environment-provided credentials.

Phase 3 uses Node's built-in Argon2id implementation for passwords and `jose`
for short-lived HS256 access tokens. Refresh tokens are opaque random values;
only keyed hashes are stored. Rotation, family revocation, and reuse detection
are transactional. Authentication abuse limits are stored in PostgreSQL so they
survive process restarts. OTPs use keyed hashes, one open challenge per purpose,
five-minute expiry by default, cooldown, daily-send limits, and bounded attempts.

SMS is selected through `SMS_PROVIDER`. Automated tests inject the fake provider;
local manual testing may use a configured fixed code. The Kavenegar adapter calls
VerifyLookup directly over HTTPS and requires an approved template. It does not
use the regular Send endpoint or a sender number. Independent access-token,
refresh-token, and OTP secrets are mandatory in production; development may
derive domain-separated keys from the local cookie secret.

The optional `SEED_ADMIN_*` settings provision only the deterministic local
administrator with an Argon2id password. Without them, seed identities remain
non-login fixtures.

GET /api/v1/health reports process liveness only. Unsafe methods require an exact allow-listed Origin, even for non-browser clients. Refresh cookies are signed, HttpOnly, SameSite, and Secure outside local HTTP development. See ADR 0003 for CSRF and token boundaries.
