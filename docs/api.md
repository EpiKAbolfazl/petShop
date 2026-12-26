# Petshop REST API

The local base URL is `http://localhost:4000/api/v1`. Every path below is
relative to `/api/v1`. Shared request and response types live in
[`packages/contracts/src/index.ts`](../packages/contracts/src/index.ts).

## Requests and responses

- Send `Authorization: Bearer <access-token>` on protected routes. The
  required role is noted per section. The access token stays in client memory.
- Send a configured `Origin` on all mutations, including terminal requests.
  The local default is `http://localhost:3000`. Use `Content-Type:
application/json` for JSON bodies and let the browser supply the multipart
  boundary on image uploads.
- JSON successes return `{ success: true, data, meta }`. On paginated routes,
  `meta` contains `page`, `pageSize`, `totalItems`, and `totalPages`. Page
  defaults to 1 and page size to 20, with a maximum size of 100. Other JSON
  successes return `meta: null`.
- JSON errors return `{ success: false, error: { code, message, fields?,
requestId } }`. Read `error.code` when handling failures programmatically.
  The `X-Request-ID` response header carries the same identifier.
- Monetary amounts are decimal strings in integer Iranian toman. Timestamps
  are ISO 8601 strings. The interface renders dates and amounts for Persian
  users.

Try a public request after [starting both applications](../README.md#local-development):

```sh
curl -fsS 'http://localhost:4000/api/v1/products?category=cats&pageSize=4'
```

## Public catalog and media

| Method and path                  | Response                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `GET /health`                    | Process liveness                                                                     |
| `GET /categories`                | Paginated active categories with parent IDs                                          |
| `GET /categories/:slug`          | Active category, path, and immediate children                                        |
| `GET /categories/:slug/products` | Paginated products from the category and its active descendants                      |
| `GET /products`                  | Paginated products with optional category, search, filters, and sorting              |
| `GET /products/:slug`            | Product copy, category path, ordered images, rating distribution, and purchase limit |
| `GET /products/:slug/comments`   | Paginated approved comments with the verified-purchase flag                          |
| `GET /products/:slug/related`    | Related products in the same category                                                |
| `GET /media/products/:filename`  | Binary image with the corresponding image content type                               |

Product collections accept `q` (2–100 characters before normalization, with
at least two normalized characters), `availability` (`in-stock` or
`out-of-stock`), `minPrice`, `maxPrice`, `minRating` (1–5 with at most one
decimal place), `featured` (`1` or `0`), and `sort` (`newest`, `price-asc`,
`price-desc`, or `rating`). Include `category` on `/products` for a category
slug. On `/categories/:slug/products` the path supplies the category.

Unavailable products and categories return `404`. Products without ratings
return a null average and zero count. Product details expose `purchaseLimit`,
which is the current stock capped at the cart's per-item maximum. The frontend
proxies uploaded images through `/images/catalog/media/:filename` for same-origin
Next.js image optimization.

## Authentication

| Method and path              | Request and result                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register`        | `{ mobile, password, passwordConfirmation, username?, email? }`. Returns the unverified user and OTP timing with `201`.    |
| `POST /auth/verify-mobile`   | `{ mobile, code }`. Verifies the account.                                                                                  |
| `POST /auth/resend-otp`      | `{ mobile }`. Accepts a resend request with `202` and returns OTP timing.                                                  |
| `POST /auth/login`           | `{ identifier, password }`. The identifier accepts mobile, username, or email. Returns the user, access token, and expiry. |
| `POST /auth/refresh`         | Uses the `petshop_refresh` cookie. Rotates it and returns the user, access token, and expiry.                              |
| `POST /auth/logout`          | Revokes the current refresh session when present and clears the refresh cookie.                                            |
| `POST /auth/forgot-password` | `{ mobile }`. Accepts valid requests with a neutral `202` response and OTP timing.                                         |
| `POST /auth/reset-password`  | `{ mobile, code, password, passwordConfirmation }`. Resets the password and revokes existing refresh sessions.             |

Login and refresh set a signed, HttpOnly, SameSite=Strict `petshop_refresh`
cookie scoped to `/api/v1/auth`. The cookie is Secure in production. Browser
clients include credentials for these requests. OTP timing fields
`otp.expiresIn` and `otp.resendAfter` are seconds. OTP codes are six-digit
strings. A throttled authentication request returns `429`.

## Customer account

These routes require an active, mobile-verified `customer` session.

| Method and path                              | Request and result                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /users/me`                              | Read the current profile.                                                     |
| `PATCH /users/me`                            | Update `username` or `email`. Use `null` to clear either field.               |
| `GET /users/me/addresses`                    | List delivery addresses, paginated.                                           |
| `POST /users/me/addresses`                   | Create an address and return it with `201`.                                   |
| `GET /users/me/addresses/:addressId`         | Read an owned address.                                                        |
| `PUT /users/me/addresses/:addressId`         | Replace an owned address.                                                     |
| `PUT /users/me/addresses/:addressId/default` | Select the default address.                                                   |
| `DELETE /users/me/addresses/:addressId`      | Remove the address.                                                           |
| `GET /users/me/favorites`                    | List favorites, paginated. An unavailable product has a null product summary. |
| `GET /users/me/favorites/:productId`         | Read the saved state.                                                         |
| `PUT /users/me/favorites/:productId`         | Save an available product.                                                    |
| `DELETE /users/me/favorites/:productId`      | Remove the saved state.                                                       |

Address writes require `recipientName`, `mobile`, `province`, `city`,
`postalAddress`, and a ten-digit string `postalCode`. Add `label` (string
or null) and `isDefault` when needed. The first address becomes the default.
Removing the default promotes the newest remaining address. Favorite adds and
removals are idempotent.

## Cart and orders

These routes require an active, mobile-verified `customer` session.

| Method and path                      | Request and result                                                            |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `GET /cart`                          | Current lines, availability, totals, quantity cap, and checkout version.      |
| `POST /cart/items`                   | `{ productId, quantity }` adds units to the cart.                             |
| `PUT /cart/items/:productId`         | `{ quantity }` replaces the quantity of an existing line.                     |
| `DELETE /cart/items/:productId`      | Removes one line.                                                             |
| `DELETE /cart`                       | Clears all lines.                                                             |
| `GET /orders`                        | Paginated orders owned by the current customer.                               |
| `POST /orders`                       | `{ addressId, cartVersion }` and an `Idempotency-Key` header create an order. |
| `GET /orders/:orderId`               | Owned order, item and delivery snapshots, status history, and `canCancel`.    |
| `POST /orders/:orderId/cancellation` | Cancels an eligible owned order and returns its updated details.              |

Cart writes return the updated cart. Send the latest cart `version` as
`cartVersion` on checkout. Generate a key per checkout attempt and reuse it
when retrying the same address and cart version. A new order returns `201`.
A successful replay returns `200` with that order. A changed cart returns
`409 CART_CHANGED`; refresh the cart and let the buyer review it before a new
attempt. Inventory is committed at checkout. Payment is due on delivery.
Customers can cancel orders in `pending_confirmation`, `confirmed`, or
`processing`. Requests for another customer's order return `404`.

## Customer feedback

These routes require an active, mobile-verified `customer` session.

| Method and path                              | Request and result                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET /users/me/feedback/products/:productId` | Comment eligibility, active comment, rating eligibility, and current rating.                         |
| `GET /users/me/comments`                     | Paginated comments with their moderation status.                                                     |
| `POST /users/me/comments`                    | `{ productId, content }`. Creates a pending comment and returns `201`.                               |
| `PUT /users/me/comments/:commentId`          | `{ content }` edits a pending or approved comment. An edited approved comment returns to moderation. |
| `DELETE /users/me/comments/:commentId`       | Removes a pending comment.                                                                           |
| `GET /users/me/ratings`                      | Paginated ratings.                                                                                   |
| `PUT /users/me/ratings/:productId`           | `{ score }` writes one rating per product. Score is an integer from 1 through 5.                     |

A delivered order containing the product is required for a rating. A comment
can be submitted without a purchase. The verified-purchase flag records
eligibility at submission time. Each customer can have one pending or approved
comment per product.

## Administrator

All endpoints below require an active, mobile-verified `admin` session.
List endpoints support the standard pagination parameters.

### Overview and moderation

| Method and path                    | Request and result                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /admin/overview`              | Product, low-stock, pending-order, and pending-comment counts plus recent moderation.          |
| `GET /admin/comments`              | Filter by `status` and `product` (title substring or product ID).                              |
| `PATCH /admin/comments/:commentId` | `{ status, revision, reason? }`. Approve or reject a pending comment, or hide an approved one. |

Use the revision from the moderation list. A stale revision or invalid
transition returns `409`. Successful moderation and its audit event commit
together.

### Products and images

| Method and path                                     | Request and result                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `GET /admin/products`                               | Filter by `q` (title or slug) and `status` (`active`, `inactive`, `deleted`).        |
| `GET /admin/products/:productId`                    | Editable fields and current revision.                                                |
| `POST /admin/products`                              | Creates a product in an available category and returns `201`.                        |
| `PUT /admin/products/:productId`                    | Updates editable fields with the product revision.                                   |
| `PATCH /admin/products/:productId/visibility`       | `{ isActive, revision }` deactivates or restores the product.                        |
| `DELETE /admin/products/:productId`                 | `{ revision }` soft-deletes the product.                                             |
| `GET /admin/products/:productId/images`             | Ordered images and a gallery revision.                                               |
| `POST /admin/products/:productId/images`            | Multipart `image`, `revision`, and `altText` fields. Returns the gallery with `201`. |
| `PUT /admin/products/:productId/images/order`       | `{ revision, ids }`. Send every current image ID once, in display order.             |
| `DELETE /admin/products/:productId/images/:imageId` | `{ revision }`. Removes an image and returns the updated gallery.                    |

Editable product fields are `title`, `slug`, `categoryId`, `description`,
`priceToman`, `stockQuantity`, and `isFeatured`. Visibility and deletion
preserve order history. A product revision and a gallery revision are separate.
Stale revisions return `409`. Gallery mutations return the resulting revision.
Upload a single JPEG, PNG, or WebP up to 5 MiB. A gallery holds up to eight
images. Send an empty `altText` field for an image with no alternative text.
The first image is the storefront cover.

### Categories, customers, orders, and audit

| Method and path                      | Request and result                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `GET /admin/categories`              | Filter by `q` (name or slug) and `status` (`active`, `inactive`, `deleted`).                                  |
| `GET /admin/categories/:id/products` | Active products in the category subtree.                                                                      |
| `POST /admin/categories`             | `{ name, slug, description, parentId, sortOrder }`. Top-level categories use `parentId: null`. Returns `201`. |
| `PUT /admin/categories/:id`          | Updates the category fields with an additional `revision`.                                                    |
| `PATCH /admin/categories/:id/status` | `{ status, revision }` changes category visibility or soft-deletion status.                                   |
| `GET /admin/users`                   | Filter customers by `q` (username, mobile, email, ID) and `status` (`active`, `suspended`, `deleted`).        |
| `PATCH /admin/users/:id/status`      | `{ status, revision }` suspends or reactivates a customer.                                                    |
| `GET /admin/orders`                  | Filter by `q` (order number), `customer`, `status`, `from`, and `to`.                                         |
| `GET /admin/orders/:id`              | Order details, permitted next statuses, and status history with actor and reason.                             |
| `PATCH /admin/orders/:id/status`     | `{ previousStatus, status, reason }` records an operational transition.                                       |
| `GET /admin/audit-logs`              | Filter by `action`, `actor`, `resource`, `resourceId`, `from`, and `to`.                                      |

Use inclusive Gregorian `YYYY-MM-DD` date ranges, interpreted in Asia/Tehran.
Send a nonempty reason for cancellations, return requests, or completed
returns. Send an empty reason string for a normal transition without a note.
Status changes check the current status before writing. Audit responses contain
event identifiers and timestamps, actor, action, resource, and request ID.
