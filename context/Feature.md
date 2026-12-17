# Petshop Feature Specification

## 1. Feature Conventions

Every feature must define:

- Actor and permission requirements
- Inputs and validation
- Successful outcome
- Expected failure behavior
- Audit requirements where relevant
- Acceptance criteria

All permission, price, stock, ownership, and order-state rules are enforced by the backend.

## 2. Role and Permission Matrix

| Capability | Guest | Customer | Administrator |
| --- | ---: | ---: | ---: |
| Browse and search products | Yes | Yes | Yes |
| Read approved comments and ratings | Yes | Yes | Yes |
| Manage cart | No | Yes | Yes, as a customer context only |
| Place and view own orders | No | Yes | No customer impersonation |
| Manage own profile and addresses | No | Yes | No |
| Add favorites | No | Yes | No |
| Submit comments and ratings | No | Eligible customers | No privileged bypass |
| Manage catalog | No | No | Yes |
| Moderate comments | No | No | Yes |
| Manage users | No | No | Yes |
| Update order status | No | No | Yes |
| View audit logs | No | No | Yes |

## 3. Authentication

### 3.1 Registration

Required input:

- Iranian mobile number
- Password and password confirmation
- Optional username
- Optional email

Rules:

- Normalize mobile numbers to one canonical format.
- Username, email, and mobile must be unique when present.
- Password must meet the configured length and compromised-pattern rules.
- Hash passwords with Argon2id.
- Registration creates an unverified customer account and initiates mobile verification.
- Do not reveal whether an email or mobile number belongs to an account in public recovery flows.

Acceptance criteria:

- Valid input creates one account and one active OTP challenge.
- Duplicate identifiers return `409 Conflict` with safe field feedback.
- Invalid input returns structured validation errors.
- No raw password or OTP is stored or logged.

### 3.2 Mobile Verification

- Send OTP through the Kavenegar adapter.
- OTP expires after a short configured period.
- Resend is subject to cooldown and daily limits.
- Verification attempts are limited.
- A successful verification marks the mobile number as verified and invalidates outstanding codes.

### 3.3 Login

- Allow login using mobile, email, or username plus password.
- Unverified users may be restricted to verification and recovery flows.
- Five failed attempts within the configured rolling window trigger temporary throttling.
- Successful login resets the relevant failure counter and issues access and refresh tokens.

### 3.4 Session Refresh and Logout

- Rotate refresh tokens on every refresh.
- Revoke the current refresh token on logout.
- Revoke all token families after a password reset or confirmed token-reuse incident.

### 3.5 Password Recovery

- Start recovery through the verified mobile number.
- Verify a short-lived OTP before accepting a new password.
- Revoke existing refresh tokens after reset.
- Return neutral messages that do not enumerate users.

## 4. Product Catalog

### 4.1 Product Listing

Guests and customers can:

- Browse active products.
- Filter by category, availability, price range, and rating.
- Sort by newest, price ascending, price descending, and rating.
- Paginate results.
- Search by product and category text.

Acceptance criteria:

- URL search parameters represent filters, sorting, search, and page.
- Invalid filter values fall back safely or return a clear validation response.
- Inactive and soft-deleted products never appear publicly.
- Product cards show image, title, rating above price, price, stock state, and relevant action.

### 4.2 Product Details

The page contains:

- Product title and image gallery
- Price and stock state
- Category breadcrumb
- Description
- Average rating and count
- Approved comments
- Add-to-cart and favorite controls
- Related products from the same category

The server returns a safe not-found response for inactive, deleted, or unknown products.

### 4.3 Product Administration

Administrators can:

- Create, edit, deactivate, restore, and soft-delete products.
- Upload, order, and remove images.
- Assign one primary category in the MVP.
- Update price, stock, description, slug, featured state, and visibility.

Rules:

- Slugs must be unique among active products.
- Price and stock must be non-negative.
- A product referenced by orders is never hard-deleted.
- Inventory and price changes are audit logged.
- Destructive actions require UI confirmation.

## 5. Categories

- Categories may have one optional parent category.
- Prevent cycles and self-parenting.
- Public category routes show only active categories and products.
- Administrators can create, edit, reorder, deactivate, restore, and soft-delete categories.
- A category with active child categories or products cannot be destructively removed without a reassignment plan.
- Category slugs are unique among active categories.

## 6. Search

- Search title, description, slug, and category name.
- Trim and normalize the query.
- Minimum useful query length: two characters.
- Apply pagination and allow-listed sorting.
- Show an intentional empty state with suggestions when no result is found.
- Never interpolate raw search input into SQL.

## 7. Favorites

- Authenticated customers can add or remove an active product from favorites.
- The operation is idempotent.
- A product can appear only once per customer.
- Deleted or inactive products are not actionable but may be represented as unavailable in prior favorite history if needed.

## 8. Cart

### 8.1 Cart Operations

Customers can:

- Add an active in-stock product.
- Change item quantity.
- Remove an item.
- Clear the cart.
- View server-calculated subtotal and availability warnings.

Rules:

- One active cart per customer.
- Quantity must be a positive integer and must not exceed the configured per-item maximum.
- Cart price is informative; checkout revalidates price and inventory.
- Product stock is not reserved merely by adding an item to the cart.

### 8.2 Cart Failure Behavior

- Out-of-stock products cannot be added.
- Reduced stock returns a clear conflict and the latest available quantity.
- Inactive products are flagged and must be removed before checkout.

## 9. Addresses

Customers can create, edit, delete, and choose a default delivery address.

Suggested fields:

- Recipient name
- Mobile number
- Province
- City
- Postal address
- Postal code
- Optional label
- Default flag

Rules:

- Customers can access only their own addresses.
- Deleting an address does not modify historical order snapshots.
- Only one default address is allowed per customer.

## 10. Checkout and Orders

### 10.1 Checkout

Required conditions:

- Authenticated customer
- Verified mobile number
- Valid delivery address
- Non-empty cart
- Every product active and in stock

Process:

1. Receive an idempotency key and selected address.
2. Lock or safely revalidate relevant inventory within a transaction.
3. Load current server prices.
4. Calculate subtotal and final total on the server.
5. Create immutable order and order-item snapshots.
6. Reduce inventory atomically.
7. Clear successfully ordered cart items.
8. Return the created order.

No online payment is collected in the MVP. The project may describe the order as pay-on-delivery or manual settlement in test copy, but it must not simulate a successful online payment.

### 10.2 Order Statuses

Main flow:

```text
pending_confirmation -> confirmed -> processing -> shipped -> delivered
```

Alternate flows:

```text
pending_confirmation -> cancelled
confirmed -> cancelled
processing -> cancelled
delivered -> return_requested -> returned
```

Rules:

- Only approved transitions are permitted.
- Customers may request cancellation only before shipment and according to business rules.
- Administrators perform operational status updates.
- Every status change records actor, timestamp, previous state, next state, and optional reason.
- Inventory restoration on cancellation or return must be explicit, transactional, and idempotent.
- Orders are never hard-deleted.

### 10.3 Customer Order Views

Customers can view:

- Order number
- Creation time
- Item snapshots
- Totals
- Delivery address snapshot
- Current status
- Status history
- Available cancellation or return actions

Customers can never view another customer's order.

## 11. Comments and Ratings

### 11.1 Eligibility

- Only authenticated, mobile-verified customers may submit feedback.
- A customer may rate a product once and update that rating.
- A customer may submit a limited number of comments according to moderation rules.
- Recommended rule: require a delivered order containing the product for a verified-purchase badge and for rating eligibility.

### 11.2 Comment Lifecycle

```text
pending -> approved
pending -> rejected
approved -> hidden
```

- New comments are pending by default.
- Only approved comments are public.
- Customers can view their own pending and rejected comments.
- Customers may edit or delete their own pending comments.
- Editing an approved comment returns it to pending moderation.
- Administrators can approve, reject, or hide comments with an optional reason.

### 11.3 Rating Calculation

- Accept integer ratings from 1 through 5.
- Store individual ratings separately.
- Calculate average and count from valid ratings.
- Never accept a product average from the client.
- UI displays the star beside the numeric rating, above the product price.

## 12. Customer Dashboard

Dashboard sections:

- Overview
- Profile
- Mobile verification state
- Addresses
- Orders and order details
- Favorites
- Comments and ratings
- Security actions, including password change and logout from sessions when implemented

All sections require authentication and must provide loading, empty, success, and error states.

## 13. Administrator Dashboard

### 13.1 Overview

Show operational summaries such as product counts, low-stock products, pending orders, pending comments, and recent administrative activity.

### 13.2 Product Management

- Search, filter, paginate, create, edit, deactivate, restore, and soft-delete products.
- Manage product images, price, category, stock, description, slug, visibility, and featured status.

### 13.3 Category Management

- Manage hierarchy safely.
- Prevent cycles.
- Show affected products before deactivation.

### 13.4 User Management

- Search and inspect customers.
- View only necessary profile and operational information.
- Suspend or reactivate accounts with confirmation and audit logging.
- Never expose password hashes, token hashes, raw OTP data, or unnecessary sensitive fields.

### 13.5 Order Management

- Filter orders by status, date, customer, and order number.
- View order details and status history.
- Apply only valid transitions.
- Require a reason for exceptional cancellation, return, or reversal operations.

### 13.6 Comment Moderation

- Filter by status and product.
- Review content and purchase-verification state.
- Approve, reject, or hide with auditable actions.

## 14. Error Pages and Recovery

- `403`: explain that the user does not have access and provide a safe navigation action.
- `404`: friendly pet-themed empty state with home and product navigation.
- `500`: apologize without revealing technical detail, show a retry action, and provide a request ID when available.
- Route-level and component-level failures must not leave a blank page.

## 15. FAQ Content

The home-page FAQ contains three accordion items:

1. Delivery time: Tehran orders arrive within approximately 48 hours; other cities may require 4 to 5 days.
2. Product guarantee: all products are presented as covered by the store's lifetime guarantee for the portfolio specification.
3. Returns: customers may contact support within 72 hours after delivery to request a return and full refund when dissatisfied, subject to the final store policy.

The accordion must animate smoothly, support keyboard use, and correctly expose expanded state to assistive technologies.

## 16. Cross-Feature Acceptance Rules

- Every list has loading, empty, error, and success states.
- Every mutation prevents accidental duplicate submission.
- Destructive administrator actions require confirmation.
- API errors map to clear user-facing messages.
- All private resources enforce ownership on the backend.
- All forms are keyboard accessible and provide field-level errors.
- All timestamps originate as UTC and are formatted for the user at the presentation layer.
- Every security-sensitive or privileged operation is logged without exposing secrets.
