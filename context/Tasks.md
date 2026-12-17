# Petshop Implementation Tasks

## Task Status Rules

- `[ ]` Not started
- `[-]` In progress
- `[x]` Completed and verified
- `[!]` Blocked; include the reason directly below the task

An agent may mark a task complete only after its acceptance criteria and required verification pass. Update this file after every completed task.

## Phase 0: Repository and Decisions

- [x] Create the npm workspace monorepo.
  - Acceptance: `app/frontend`, `app/backend`, and shared package directories exist and install from the root.
  - Acceptance: root scripts can run frontend and backend development servers.
- [x] Add shared TypeScript, ESLint, Prettier, and EditorConfig configuration.
  - Acceptance: formatting, linting, and type checking run from the root.
- [x] Add `.gitignore` and safe `.env.example` files.
  - Acceptance: secrets, uploads, build output, coverage, logs, and local environment files are ignored.
- [x] Create the initial Architecture Decision Record directory.
  - Acceptance: decisions for monorepo, PostgreSQL access, and token strategy are recorded.
- [x] Preserve the approved reference at `ui/ui.png`.
  - Acceptance: documentation and implementation reference the same path.

## Phase 1: Backend Foundation

- [x] Scaffold the Express TypeScript application.
  - Acceptance: app creation and server startup are separated for testing.
  - Acceptance: graceful startup and shutdown behavior exists.
- [x] Add validated environment configuration.
  - Acceptance: startup fails with a readable error when required configuration is invalid.
- [x] Add structured logging and request IDs.
  - Acceptance: sensitive fields are redacted.
- [x] Add standard success and error response helpers.
  - Acceptance: validation, not-found, application, and unknown errors follow `context/Architecture.md`.
- [x] Add security middleware.
  - Acceptance: Helmet, CORS allow-list, body limits, cookie parsing, and relevant CSRF controls are configured.
- [x] Add API versioning and health endpoint.
  - Acceptance: `/api/v1` exists and health checks do not expose sensitive details.

## Phase 2: PostgreSQL Schema and Data Access

- [x] Configure PostgreSQL connection pooling with `pg`.
  - Acceptance: connections are released correctly and failures are mapped safely.
- [x] Implement the migration system.
  - Acceptance: migrations apply in order and can initialize an empty local database.
- [x] Create user, OTP, refresh-token, and audit-log tables.
  - Acceptance: unique constraints, foreign keys, timestamps, and deletion/status fields are enforced.
- [x] Create category, product, and product-image tables.
  - Acceptance: price and stock constraints prevent invalid data.
- [x] Create address, cart, and cart-item tables.
  - Acceptance: one active cart and one default address rule are enforceable.
- [x] Create order, order-item, and order-status-history tables.
  - Acceptance: order snapshots do not depend on mutable product data.
- [x] Create comment, rating, and favorite tables.
  - Acceptance: ownership and uniqueness constraints match `context/Feature.md`.
- [x] Add necessary indexes.
  - Acceptance: foreign keys and common search/filter fields are indexed based on expected queries.
- [x] Create deterministic seed data.
  - Acceptance: seed data includes all roles and representative feature states without real personal data.

## Phase 3: Authentication and Authorization

- [x] Implement registration and Argon2id password hashing.
  - Acceptance: raw passwords never reach storage or logs.
- [x] Implement Kavenegar behind an SMS provider interface.
  - Acceptance: fake provider is available for local tests.
- [x] Implement OTP send, resend, verification, expiry, and throttling.
  - Acceptance: raw OTPs are not stored; cooldown and attempt limits are tested.
- [x] Implement login by mobile, email, or username.
  - Acceptance: five failed attempts trigger temporary throttling.
- [x] Implement access and refresh tokens with rotation.
  - Acceptance: refresh tokens are hashed, rotated, cookie-protected, and revocable.
- [x] Implement logout and token-family revocation.
  - Acceptance: revoked refresh tokens cannot be reused.
- [x] Implement password recovery through verified mobile OTP.
  - Acceptance: recovery does not enumerate accounts and revokes old sessions.
- [x] Implement authentication, role, and ownership middleware.
  - Acceptance: backend integration tests prove guest, customer, and administrator boundaries.

## Phase 4: Frontend Foundation and Design System

- [x] Scaffold React with Next.js App Router and TypeScript.
  - Acceptance: route groups support storefront, authentication, customer, and administrator layouts.
- [x] Configure Tailwind CSS and semantic design tokens.
  - Acceptance: colors and typography are centralized and derived from `ui/ui.png`.
- [x] Load and configure Vazirmatn and Inter.
  - Acceptance: font loading avoids visible layout shift.
- [x] Establish global RTL and logical-property conventions.
  - Acceptance: the app sets `lang="fa"` and `dir="rtl"` without breaking mixed-direction content.
- [x] Configure TanStack Query and typed API client.
  - Acceptance: request IDs and standard API errors are handled consistently.
- [x] Configure focused Zustand stores.
  - Acceptance: remote API data is not duplicated into global client state.
- [x] Build core UI primitives.
  - Acceptance: buttons, inputs, dialogs, drawers, cards, badges, skeletons, toasts, pagination, and accordion meet accessibility rules.
- [x] Add global error, not-found, forbidden, and loading experiences.
  - Acceptance: 403, 404, and 500 experiences are branded and recoverable.

## Phase 5: Public Home Page

- [x] Implement the responsive header and navigation.
  - Acceptance: desktop and mobile navigation match the reference and are keyboard accessible.
- [x] Implement the hero and primary promotional content.
  - Acceptance: layout matches `ui/ui.png` at the target desktop width.
- [x] Implement the category and Bento Grid sections.
  - Acceptance: reading order remains logical as tiles reflow.
- [x] Implement featured/popular product shelves.
  - Acceptance: desktop supports four appropriately tall cards per row.
- [x] Implement product rating placement.
  - Acceptance: star and numeric rating appear above price and use deterministic or API data.
- [x] Implement trust/service highlights.
  - Acceptance: content and icons remain consistent with the approved design.
- [x] Implement the FAQ image and accordion.
  - Acceptance: image is on the left at desktop width, questions have increased width and row height, and accordion motion is accessible.
- [x] Implement the footer.
  - Acceptance: content hierarchy and RTL alignment match the reference.
- [x] Verify home-page responsiveness and visual regression.
  - Acceptance: all viewport targets in `context/UI.md` are checked.

## Phase 6: Product Discovery and Product Details

- [x] Implement public category endpoints.
  - Acceptance: only active categories and valid hierarchy are exposed.
- [x] Implement product listing, filtering, sorting, pagination, and search endpoints.
  - Acceptance: queries are validated, parameterized, and covered by integration tests.
- [x] Implement product details and related-products endpoints.
  - Acceptance: inactive and deleted products are not public.
- [x] Connect the homepage catalog to the public API.
  - Acceptance: the homepage reads published categories and product shelves from PostgreSQL through the API and shows empty sections when the catalog has no matching data.
- [x] Build the products page.
  - Acceptance: search parameters preserve shareable state and all feedback states exist.
- [x] Build reusable tall product cards.
  - Acceptance: rating is above price and card layout does not shift during image loading.
- [x] Build product details page.
  - Acceptance: gallery, purchase information, comments, ratings, and related products are responsive.
- [x] Add SEO metadata for product and category pages.
  - Acceptance: titles, descriptions, canonical behavior, and structured content do not expose invalid products.
- [x] Run browser tests for the Phase 6 catalog.
  - Acceptance: the Playwright command covers browsing, filtering, and SEO on desktop and mobile Chrome using an isolated PostgreSQL test database.
- [x] Verify the default build in the restricted execution environment.
  - Acceptance: the build attempts Turbopack first and reports a successful Webpack retry when the environment denies the Turbopack worker socket.

## Phase 7: Authentication UI

- [x] Build registration form.
  - Acceptance: mobile, optional identifiers, password rules, validation, loading, and duplicate errors are handled.
- [x] Build OTP verification and resend flow.
  - Acceptance: paste, countdown, retry, expiry, and accessible error states work.
- [x] Build login form.
  - Acceptance: mobile, email, or username identifiers work with safe error feedback.
- [x] Build password recovery and reset flows.
  - Acceptance: flow does not expose account existence.
- [x] Add authenticated route behavior.
  - Acceptance: unauthorized users are redirected safely and server enforcement remains authoritative.

## Phase 8: Customer Profile and Dashboard

- [x] Implement current-user profile endpoints and UI.
  - Acceptance: customers can update allowed fields but cannot change role or verification directly.
- [x] Implement address CRUD and dashboard UI.
  - Acceptance: only one default address exists and historical orders remain unchanged.
- [x] Implement responsive customer dashboard navigation.
  - Acceptance: desktop sidebar becomes an accessible mobile navigation pattern.
- [x] Implement favorites endpoints and UI.
  - Acceptance: add/remove is idempotent and unavailable products are handled safely.

## Phase 9: Cart and Order Creation

- [x] Implement cart services and endpoints.
  - Acceptance: quantity, stock, active-product, and ownership rules are tested.
- [x] Build cart UI.
  - Acceptance: totals are server-sourced and stock conflicts provide recovery actions.
- [x] Implement transactional checkout and idempotency.
  - Acceptance: duplicate requests do not create duplicate orders and stock cannot become negative.
- [x] Build address selection and order confirmation UI.
  - Acceptance: no online payment success is simulated.
- [x] Implement customer order history and details.
  - Acceptance: only the owner can view an order and status history is clear.
- [x] Implement customer cancellation request where eligible.
  - Acceptance: invalid transitions return conflict responses.

## Phase 10: Comments and Ratings

- [ ] Implement comment submission, editing, deletion, and ownership rules.
  - Acceptance: public users see only approved comments.
- [ ] Implement one-per-customer product rating behavior.
  - Acceptance: values are integers from 1 through 5 and averages are server-derived.
- [ ] Implement feedback eligibility and verified-purchase state.
  - Acceptance: delivered-order checks are tested.
- [ ] Build product comment and rating UI.
  - Acceptance: submission, moderation state, rating summary, loading, empty, and error states exist.
- [ ] Build customer comment and rating management UI.
  - Acceptance: customers see only their own feedback and permitted actions.

## Phase 11: Administrator Dashboard

- [ ] Build protected administrator layout and overview.
  - Acceptance: non-administrators receive a server-enforced forbidden response.
- [ ] Implement administrator product APIs and UI.
  - Acceptance: create, edit, deactivate, restore, soft delete, search, and pagination work.
- [ ] Implement secure product image upload and ordering.
  - Acceptance: format, signature, size, count, and path rules are enforced.
- [ ] Implement category administration.
  - Acceptance: cycles and unsafe deletion are prevented.
- [ ] Implement user administration.
  - Acceptance: sensitive credential/token fields are never returned.
- [ ] Implement order administration and status transitions.
  - Acceptance: invalid transitions fail safely and every change is audited.
- [ ] Implement comment moderation.
  - Acceptance: approve, reject, and hide actions update public visibility correctly.
- [ ] Implement audit-log viewer.
  - Acceptance: logs are read-only and filterable by action, actor, resource, and date.

## Phase 12: Quality, Accessibility, and Performance

- [ ] Complete unit tests for critical business rules.
  - Acceptance: authorization, order transitions, totals, OTP rules, and validation are covered.
- [ ] Complete integration tests for critical API flows.
  - Acceptance: tests use an isolated PostgreSQL database.
- [ ] Complete Playwright critical journeys.
  - Acceptance: guest browsing, registration/verification, login, order placement, feedback, and admin catalog/order workflows pass.
- [ ] Run accessibility checks and keyboard review.
  - Acceptance: core workflows meet the requirements in `context/UI.md`.
- [ ] Run responsive browser review.
  - Acceptance: every viewport in the responsive matrix is checked.
- [ ] Run Lighthouse on representative production builds.
  - Acceptance: targets in `context/UI.md` are met or deviations are documented with a remediation task.
- [ ] Review security controls.
  - Acceptance: secrets, token storage, rate limits, upload validation, SQL parameterization, and log redaction are verified.
- [ ] Review build and bundle behavior.
  - Acceptance: frontend and backend production builds complete without warnings that indicate correctness issues.

## Phase 13: Documentation and Handoff

- [ ] Update all context documents to match the implemented system.
  - Acceptance: no documented feature or command contradicts the repository.
- [ ] Add local setup and troubleshooting instructions.
  - Acceptance: a new developer can start the project from a clean environment.
- [ ] Document migrations, seeds, and test database setup.
  - Acceptance: commands are repeatable and safe.
- [ ] Document API endpoints or provide generated API reference later if approved.
  - Acceptance: frontend integration does not rely on undocumented behavior.
- [ ] Perform final portfolio data review.
  - Acceptance: no real secrets or personal data exist in the repository or screenshots.

## Foundation Verification

Phases 0 and 1 were verified on 2026-11-17 using Node.js 26.13.0. Formatting, ESLint, TypeScript, 15 unit tests, 16 HTTP/lifecycle integration tests, and both production builds passed. Root development orchestration returned HTTP 200 from both applications. HTTP tests and development smoke checks required local socket/watcher access outside the restricted execution sandbox. No database was accessed. Playwright verification is deferred until critical user journeys exist; the test:e2e script is not introduced in these foundation phases.

## Phase 2 Verification

Phase 2 was verified on 2026-11-17 against local PostgreSQL 18 on port 5432.
Migrations and deterministic seeds applied successfully to `pet_shop`; repeated
runs applied zero files. The isolated `pet_shop_test` database passed 11 database
tests, including uniqueness and foreign keys, category cycles, money and stock
constraints, historical snapshots, seed repeatability, and transaction rollback
with client release. All 27 unit tests and 27 integration tests passed, as did
formatting, ESLint, TypeScript, and both production builds. A database-backed API
startup and graceful shutdown smoke check returned HTTP 200. Seed identities are
non-login fixtures unless Phase 3 local administrator credentials are supplied.
Playwright remains deferred because no critical browser journey exists yet.

## Phase 3 Verification

Phase 3 was verified on 2026-11-17 with Node.js 26.13.0 and the isolated local
PostgreSQL 18 test database. The authentication migration and normalized seed
identities applied successfully to `pet_shop`. All 38 unit tests and 34
integration tests passed, including Argon2id hashing, OTP cooldown and attempt
limits, five-attempt login throttling, signed HttpOnly refresh cookies, token
rotation and reuse-family revocation, logout, neutral recovery, session
revocation after password reset, and guest/customer/administrator ownership
boundaries. Formatting, ESLint, strict TypeScript, and both production builds
passed. The Kavenegar VerifyLookup adapter was validated with an isolated fake
transport; no real SMS was sent. Playwright remains deferred to Phase 7 because
the authentication UI does not exist yet.

## Phase 4 Verification

Phase 4 was verified on 2026-11-18 using Node.js 26.13.0. Formatting, ESLint,
strict TypeScript, 52 unit and component tests, and 34 integration tests passed.
Both production builds passed with `npm run build -- -- --webpack`. The default
Turbopack build could not bind its internal CSS worker port in this environment.

Chrome checks confirmed the public route shells and the 403 and 404 HTTP
responses. The 404 layout fit all seven target viewports, with RTL rendering,
local font loading, visible keyboard focus, and 44 px recovery controls.
Browser checks also covered dialog and drawer dismissal and focus restoration,
keyboard accordion activation, and 500 recovery with request ID display. The
text and interactive color pairs used in these views passed AA contrast checks.
Playwright verification remains scheduled for Phase 7's critical user flows.

## Phase 5 Verification

Phase 5 was verified on 2026-11-18 using Node.js 26.13.0. Formatting, ESLint,
strict TypeScript, 56 unit and component tests, and 34 integration tests passed.
Both production builds passed with `npm run build -- -- --webpack`. The
Turbopack CSS worker could not bind its internal port in this environment.

Chrome screenshots were reviewed against `ui/ui.png` at all seven target
viewport sizes. Browser checks covered RTL without page overflow, product grid
columns, rating placement, mobile drawer focus and dismissal, carousel controls,
product previews, search and category navigation, and grouped FAQ behavior with
reduced motion. At the end of Phase 5, deterministic fixtures supplied the
homepage and search results. The Phase 6 catalog API replaced those fixtures.
Phase 6 browser tests now run with `npm run test:e2e`.

## Phase 6 Catalog Verification

The public catalog API, homepage integration, and product list were verified
on 2026-12-14. Formatting, ESLint, strict TypeScript, 56 unit and component
tests, and 47 integration tests passed. Both production builds passed using
`npm run build -- -- --webpack`. Turbopack's CSS worker could not bind its
internal port in this environment.

The production build rendered both pages against the isolated PostgreSQL test
catalog. Browser checks covered the category link, product filters, rating and
price order, the product preview, and RTL layout at all seven target viewport
sizes.

The product details and category SEO work was also verified on 2026-12-14.
Formatting, ESLint, strict TypeScript, 60 unit and component tests, and 48
integration tests passed. Both production builds passed with Webpack. The
standard Turbopack build still reached the CSS worker port restriction.

The built site served product and category metadata and structured data from
the test catalog. Missing product and category pages returned HTTP 404 and
`noindex` to browser and crawler user agents. Responsive browser checks covered
both pages at all seven target viewports, including category navigation,
product-card links, gallery rendering, and the quick preview.

The Phase 6 closeout ran 66 unit and component tests, 48 integration tests,
and six Playwright checks on installed Chrome. Formatting, lint, and strict
TypeScript checks passed. The end-to-end command starts separate loopback
servers and uses only the configured PostgreSQL test database.

An isolated Next.js and Tailwind project reproduced the same Turbopack worker
socket denial. In the escalated build session, the parent Node process bound
a loopback port successfully and an explicit Turbopack build still received
`EPERM`. The default `npm run build` now attempts Turbopack first and retries
once with Webpack after this specific error. The full default command passed.

## Phase 7 Authentication UI Verification

Phase 7 was verified on 2026-12-15. Formatting, ESLint, strict TypeScript,
70 unit and component tests, 49 integration tests, and 12 Playwright tests
passed. The default production build passed after its Webpack retry for the
restricted Turbopack worker socket.

Playwright ran against a production storefront build, the isolated PostgreSQL
test database, and the fake SMS provider. Desktop and mobile Chrome covered
registration, verification and resend, login with each identifier, concurrent
session refresh across tabs, protected entry points, logout, and password reset.
The authentication routes fit all seven target viewports, and registration
screenshots were reviewed at each size.

## Phase 8 Customer Dashboard Verification

Phase 8 was verified on 2026-12-15. Formatting, ESLint, strict TypeScript,
73 unit and component tests, 52 integration tests, and 16 Playwright tests
passed. The default production build passed with the Webpack fallback for the
restricted Turbopack worker socket.

The API tests covered the profile field allow-list, address ownership,
concurrent default-address changes, order snapshots after address changes,
and favorite idempotence and visibility. Chrome exercised the customer flows
on desktop and mobile against the isolated PostgreSQL database. The dashboard
navigation fit all seven target viewports.

## Phase 9 Cart and Order Verification

On 2026-12-15, formatting, ESLint, strict TypeScript, 77 unit and component
tests, 56 integration tests, and all 20 Playwright tests passed. The production
build passed with the Webpack fallback for the restricted Turbopack worker
socket. Playwright used Chrome and the isolated PostgreSQL test database.

The checkout scenario covered losing the response after an order was created,
reloading, and recovering the same order, followed by cancellation. Playwright
checked horizontal reflow of cart, checkout, order list, and order details at
all seven reference viewport sizes. The follow-up tests covered the server's
purchase limit, preserving guest quantity, keyboard focus after cart clearing
and cancellation, the accessible order link name, page preservation after
signing in again, and copying the complete order number. The UI review checked
the six fixes in source and the 320 px and 1440 px Chrome screenshots.

A checkout recovery regression was verified on the same date. A saved attempt
keeps delivery addresses visible while the cart contains items. An explicit
submission reuses the saved idempotency key. Both desktop and mobile Playwright
scenarios covered reloading after a failed request and recovering a committed
order after its response was lost. A simulated idempotency conflict verified
that explicitly starting a new order retains the selected delivery address
and waits for the next submission before creating a new key.

## Required Verification After Changes

Run the smallest relevant checks during implementation. Before declaring a phase complete, run the complete applicable set:

```text
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

Run `npm run test:e2e` after changes to critical user journeys or before milestone completion.

If a command does not yet exist, create it in the appropriate foundation phase before relying on it.
