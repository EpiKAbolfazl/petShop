# Petshop

Persian RTL pet-supplies portfolio storefront. The approved visual reference is
`ui/ui.png`. Online support messaging and real online payments are outside MVP
scope.

## Requirements

- Node.js 26 LTS (see `.nvmrc`)
- npm 11
- PostgreSQL on `localhost:5432`

## Setup

Run commands from the repository root.

```sh
npm install
cp app/backend/.env.example app/backend/.env
cp app/frontend/.env.example app/frontend/.env.local
```

Generate a local cookie secret and place it in `app/backend/.env` as
`COOKIE_SECRET`. Set `DATABASE_URL` for the local `pet_shop` database. Do not
commit the generated value or database credentials.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run db:migrate
npm run db:seed
npm run dev
```

The frontend listens on `http://localhost:3000`, and the backend on port 4000.
Use the `localhost` storefront URL for the local session. The default setup
redirects storefront requests from `http://127.0.0.1:3000` to
`http://localhost:3000` and preserves the requested path and query.
Use `npm run dev:backend` or `npm run dev:frontend` to run one application.

## Frontend foundation

The App Router has separate storefront, authentication, customer, and admin
route groups. `/account` opens the customer dashboard, and `/cart` opens the
customer's cart. Guests sign in before accessing either feature. The `/admin`
entry point requires an administrator session.

The root layout sets Persian RTL and preloads local Vazirmatn and Inter subsets
from Google Fonts. The font licenses are in `app/frontend/public/fonts`.
Shared Tailwind tokens and components live under `app/frontend/src/styles` and
`app/frontend/src/components/ui`. Keep storefront copy in
`app/frontend/src/content/fa.ts`.

The typed client reads `NEXT_PUBLIC_API_URL` and preserves request IDs on both
successful results and API errors. TanStack Query owns remote data; the Zustand
store holds UI notifications.

## Backend configuration

The backend loads its workspace `.env` through Node's environment-file support.
The application factory has no environment loading or listener side effects.

| Variable                       | Rule                                                                |
| ------------------------------ | ------------------------------------------------------------------- |
| NODE_ENV                       | development, test, or production; defaults to development           |
| API_PORT                       | Integer from 1 to 65535; defaults to 4000                           |
| WEB_ORIGIN                     | Required comma-separated exact HTTP(S) origins; HTTPS in production |
| COOKIE_SECRET                  | Required, at least 32 characters                                    |
| LOG_LEVEL                      | debug, info, warn, error, or silent; defaults to info               |
| BODY_LIMIT_BYTES               | Integer from 1 to 1048576; defaults to 16384                        |
| SHUTDOWN_TIMEOUT_MS            | Integer from 100 to 60000; defaults to 10000                        |
| DATABASE_URL                   | Required PostgreSQL URL; local database name is `pet_shop`          |
| DATABASE_POOL_MAX              | Connection-pool size from 1 to 50; defaults to 10                   |
| DATABASE_IDLE_TIMEOUT_MS       | Idle connection lifetime from 1000 to 300000 ms                     |
| DATABASE_CONNECTION_TIMEOUT_MS | Connection timeout from 100 to 60000 ms                             |
| ACCESS_TOKEN_SECRET            | At least 32 characters; required explicitly in production           |
| ACCESS_TOKEN_TTL               | Duration such as `15m`; defaults to 15 minutes                      |
| REFRESH_TOKEN_SECRET           | At least 32 characters; required explicitly in production           |
| REFRESH_TOKEN_TTL              | Duration such as `30d`; defaults to 30 days                         |
| OTP_HASH_SECRET                | At least 32 characters; required explicitly in production           |
| OTP_TTL_SECONDS                | OTP lifetime from 60 to 900 seconds; defaults to 300                |
| OTP_RESEND_COOLDOWN_SECONDS    | Resend cooldown from 30 to 600 seconds; defaults to 60              |
| OTP_DAILY_SEND_LIMIT           | Per-user, per-purpose daily limit; defaults to 5                    |
| OTP_MAX_ATTEMPTS               | Verification attempts from 3 to 10; defaults to 5                   |
| LOGIN_ATTEMPT_WINDOW_SECONDS   | Failed-login rolling window; defaults to 900                        |
| LOGIN_LOCK_SECONDS             | Login throttle duration; defaults to 900                            |
| SMS_PROVIDER                   | `fake` or `kavenegar`; fake is forbidden in production              |
| FAKE_SMS_CODE                  | Optional fixed six-digit development code                           |
| KAVENEGAR_API_KEY              | Required when `SMS_PROVIDER=kavenegar`                              |
| KAVENEGAR_TEMPLATE             | Approved VerifyLookup template name                                 |

Development may omit the three authentication secrets; separate keys are
derived from `COOKIE_SECRET` with domain separation. Production requires all
three explicit secrets. Secrets and credentials must not be placed in public
frontend environment variables.

## PostgreSQL data

Create `pet_shop` for local development and a separate `pet_shop_test` database
for integration tests. The test suite refuses a `TEST_DATABASE_URL` whose
database name does not end in `_test`. This prevents schema tests from touching
development data.

Migrations are immutable, checksum-verified SQL files applied in lexical order.
Seeds are deterministic, synthetic, versioned, and disabled in production.
Seed accounts remain non-login fixtures unless all `SEED_ADMIN_*` values are
provided. `npm run db:seed` then provisions the synthetic administrator with an
Argon2id password; these local credentials must never be committed. Monetary
columns contain integer Iranian toman values.

```sh
npm run db:migrate
npm run db:seed
```

## Authentication API

Authentication routes are mounted under `/api/v1/auth`:

- `POST /register`
- `POST /verify-mobile`
- `POST /resend-otp`
- `POST /login`
- `POST /refresh`
- `POST /logout`
- `POST /forgot-password`
- `POST /reset-password`

Registration, verification-code resend, and recovery requests return
`data.otp.expiresIn` and `data.otp.resendAfter` in seconds. Recovery accepts a
valid request with the same public response whether or not a code was sent.

Passwords use Node's Argon2id implementation. Access tokens are short-lived JWTs.
Opaque refresh tokens are stored only as keyed hashes, rotated on every refresh,
and delivered in signed HttpOnly, SameSite cookies. Reuse of a rotated token
revokes its whole family. Five failed logins in the configured rolling window
temporarily throttle that normalized identifier.

`SMS_PROVIDER=kavenegar` calls Kavenegar VerifyLookup through the REST adapter;
it never uses the regular Send endpoint or a configured sender number. Automated
tests inject the fake provider and never send a real message.

## Customer account API

A verified customer uses their Bearer access token with `/api/v1/users/me`.

- `GET /users/me` reads the profile. `PATCH /users/me` accepts `username` and
  `email`. Send `null` to clear either optional field.
- `GET /users/me/addresses` lists addresses and `POST /users/me/addresses`
  creates one. Use `GET`, `PUT`, or `DELETE` on `/users/me/addresses/:addressId`
  to read, replace, or remove that address. `PUT /users/me/addresses/:addressId/default`
  selects it as the default. The first address becomes the default, and removing
  it promotes the newest remaining address.
- `GET /users/me/favorites` lists saved products. `GET`, `PUT`, and `DELETE` on
  `/users/me/favorites/:productId` read, add, or remove the saved state. An
  unavailable saved product has a `null` product summary and can be removed.

Both collections accept `page` and `pageSize` query parameters and return the
standard pagination envelope. The storefront keeps the access token in memory
and uses the existing refresh flow for expired sessions.

## Customer feedback

Verified customers can submit comments on product pages and manage their own
feedback under `/account/feedback` and `/account/feedback/ratings`.

- `GET /users/me/feedback/products/:productId` reads eligibility, active comment
  status, and the customer's rating for a public product.
- `GET /users/me/comments` and `GET /users/me/ratings` return paginated private
  lists. `POST /users/me/comments` accepts `{ productId, content }`.
- `PUT /users/me/comments/:commentId` accepts `{ content }` for a pending or
  approved comment. `DELETE /users/me/comments/:commentId` removes a pending comment.
- `PUT /users/me/ratings/:productId` accepts an integer `{ score }` from 1 through 5. A delivered order belonging to the customer must contain the product.

A customer may have one pending or approved comment per product. New comments
and edits to approved comments require moderation before appearing in the
public catalog. A comment gets the verified-purchase badge if the customer had
a delivered order containing the product at submission time. The administrator
moderation interface is planned for Phase 11.

## Administrator overview and comment moderation

Sign in as the synthetic administrator to open `/admin`. The overview shows
the number of products, active products with five or fewer units, orders
awaiting confirmation, comments awaiting review, and recent moderation.
Open `/admin/comments` to filter by status and product and review purchase
verification. An optional moderation reason is visible to the comment author.

The following authenticated API routes require the `admin` role:

| Method and path                    | Behavior                                             |
| ---------------------------------- | ---------------------------------------------------- |
| `GET /api/v1/admin/overview`       | Returns operational counts and recent moderation     |
| `GET /api/v1/admin/comments`       | Filters with `status`, `product`, `page`, `pageSize` |
| `PATCH /api/v1/admin/comments/:id` | Accepts `{ status, revision, reason? }`              |

The product filter matches a title substring or a product ID. Valid decisions
are pending to approved or rejected, and approved to hidden. The request uses
the revision from the moderation list so an edited comment must be reviewed
again. The API returns `409` for stale revisions and invalid transitions.
Successful decisions and their audit records are saved in one transaction.

## Administrator product management

Open `/admin/products` to search by title or slug, filter by status, add and
edit products, or change storefront visibility. New products are published in
the selected public category. Confirming soft deletion moves the product to
the deleted status and hides it from the storefront. Its inventory and order
history are preserved. The deleted filter reveals the product for restoration.

The following API routes require the `admin` role:

| Method and path                               | Behavior                                            |
| --------------------------------------------- | --------------------------------------------------- |
| `GET /api/v1/admin/products`                  | Filters with `q`, `status`, `page`, and `pageSize`  |
| `GET /api/v1/admin/products/:id`              | Returns the product fields and current revision     |
| `POST /api/v1/admin/products`                 | Creates a product in a public category              |
| `PUT /api/v1/admin/products/:id`              | Updates editable fields against the given revision  |
| `PATCH /api/v1/admin/products/:id/visibility` | Accepts `{ isActive, revision }`                    |
| `DELETE /api/v1/admin/products/:id`           | Soft-deletes with a JSON body containing `revision` |

Product fields are `title`, `slug`, `categoryId`, `description`, `priceToman`
(a decimal integer string), `stockQuantity` (an integer), and `isFeatured`.
Updates, visibility changes, and soft deletion return `409` for stale revisions. Publishing
also returns `409` if an active product uses the slug or its category is
unavailable. The product write and its audit event commit together.

## Administrator product images

Use the Images action on an existing product to upload one JPEG, PNG, or WebP
at a time (up to 5 MiB and eight images per product). Alternative text is
optional. Moving an image to the first position makes it the storefront cover.
Removal requires confirmation. All gallery edits take effect immediately.

| Method and path                                     | Behavior                                                        |
| --------------------------------------------------- | --------------------------------------------------------------- |
| `GET /api/v1/admin/products/:id/images`             | Returns ordered images and a gallery revision                   |
| `POST /api/v1/admin/products/:id/images`            | Accepts multipart `image`, `altText`, and `revision` fields     |
| `PUT /api/v1/admin/products/:id/images/order`       | Accepts `{ revision, ids }` with the full ordered image ID list |
| `DELETE /api/v1/admin/products/:id/images/:imageId` | Accepts `{ revision }` and removes the selected image           |
| `GET /api/v1/media/products/:filename`              | Serves a referenced uploaded image by its generated filename    |

Gallery mutations require the administrator role and return the updated image
list and revision. A stale revision returns `409`. The first image is primary;
positions and audit records are saved transactionally. Raw uploads are limited
and validated by MIME signature, size, and filename extension before storage.
Files are generated under `app/backend/uploads/product-images/`, outside source
control. The browser never supplies a storage path. Removing a reference removes
the managed file once it is unreferenced; seed artwork is not deleted. The API
logs cleanup failures without exposing internal paths. Back up the media
directory with the database if you want to preserve local uploaded products.

## API foundation

`GET /api/v1/health` returns process liveness:

```json
{ "success": true, "data": { "status": "ok" }, "meta": null }
```

It does not check database readiness. Every response includes a generated
`X-Request-ID`. Errors use the envelope in `context/Architecture.md`, with the
same request ID in `error.requestId`.

Unsafe methods require an exact allowed `Origin`, including requests from
non-browser clients. Cookies are parsed with the configured signing secret.
Request bodies are JSON with a configurable byte limit. Proxy forwarding is
disabled until a concrete trusted proxy deployment is approved.

Logs contain structured JSON with method, route template, status, duration,
and request ID. Raw paths, query strings, request bodies, credentials, and
internal exception messages are not logged.

SIGINT and SIGTERM stop new connections and drain active requests. After the
configured deadline, remaining connections are closed. Listen failures exit
unsuccessfully without exposing internal errors.

## Public catalog

These read-only endpoints use the standard success and pagination envelopes.

| Request                                                                   | Response                                                              |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/v1/categories?page=1&pageSize=20`                               | Active categories with their `parentId`                               |
| `GET /api/v1/categories/cats`                                             | A public category, breadcrumb path, and active children               |
| `GET /api/v1/categories/cats/products`                                    | Products in the category and its active descendants                   |
| `GET /api/v1/products?category=cats&availability=in-stock&sort=price-asc` | Filtered product page                                                 |
| `GET /api/v1/products/adult-cat-dry-food`                                 | Product summary, description, category path, gallery, and star counts |
| `GET /api/v1/products/adult-cat-dry-food/comments`                        | Paginated approved comments                                           |
| `GET /api/v1/products/adult-cat-dry-food/related`                         | Other public products in the same category                            |

The product collection accepts `q`, `category`, `availability` (`in-stock` or
`out-of-stock`), `minPrice`, `maxPrice`, `minRating`, `featured` (`1` or `0`),
and `sort` (`newest`, `price-asc`, `price-desc`, or `rating`). The
category-specific collection derives the category from the path. Pages default
to 20 items and allow up to 100. `priceToman` is a decimal string containing the
exact integer value. Products without ratings return a null average and a zero
count.

The storefront reads the catalog API at request time. Product images use the
database storage key. Two development seed keys resolve to existing bundled
artwork. Uploaded keys (`uploads/<generated-filename>`) use the same-origin
`/images/catalog/media/:filename` route, which proxies the controlled API media
endpoint for Next.js image optimization. Other catalog keys resolve under
`app/frontend/public/images/catalog/`. Cards show a placeholder when an image is absent. The offers section shows
its empty state until the catalog has discount data.

Product and category pages use `/products/[slug]` and `/categories/[slug]`.
Set `STOREFRONT_URL` in the frontend environment to the public HTTP(S) origin
for canonical URLs, social metadata, and JSON-LD. It defaults to
`http://localhost:3000` for local development. Clean category pagination uses
a canonical per page. Filtered catalog views carry a `noindex` directive.
Product metadata converts toman to rial for the ISO currency code `IRR`.

## Verification and production builds

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run build
```

Unit tests cover authentication utilities, environment validation, log
redaction, provider error mapping, safe database-error mapping, frontend API
handling, and interactive UI components. Supertest
integration tests cover registration, OTP limits, multi-identifier login,
refresh rotation and reuse detection, logout, password recovery, authorization,
customer address ownership and defaults, favorites, HTTP boundaries, health,
and shutdown. PostgreSQL integration tests use only an
isolated `_test` database. `npm run test:integration` loads
`TEST_DATABASE_URL` from `app/backend/.env` when present.
Playwright uses an existing Google Chrome installation for desktop and mobile
viewport tests. With `TEST_DATABASE_URL` set, `npm run test:e2e` applies migrations
and seeds to that isolated database, then serves a production storefront build
and the test API on loopback ports 3316 and 4316. The suite covers registration,
mobile verification with fake SMS, login, logout, protected entry points,
password recovery, and customer profile, address, and favorite flows. It also
covers category and product navigation, search and filters, public feedback,
canonical metadata, and 404 responses. Feedback tests cover comment moderation
visibility, verified purchases, managing comments and ratings, and the
administrator moderation queue on desktop and mobile. The default command starts a fresh test API for each browser
project so authentication rate limits apply independently. Pass
`-- --project=desktop` or `-- --project=mobile` to run a single project.

`npm run build` starts with Turbopack. If its local PostCSS worker socket is
denied with `EPERM`, the frontend reports the denial and retries once with
Webpack. To require Turbopack when diagnosing a build, run
`npm run build --workspace @petshop/frontend -- --turbopack`. An explicit
`--webpack` selects that bundler directly.

```sh
npm run start --workspace @petshop/backend
npm run start --workspace @petshop/frontend
```

See `docs/adr/` for decisions and `context/Tasks.md` for phase status.
