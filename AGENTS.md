# AGENTS.md

## 1. Purpose

This file contains mandatory instructions for AI coding agents working on the Petshop repository. Follow the project context in this order:

1. `AGENTS.md`
2. The user's current request
3. `context/Project.md`
4. `context/Architecture.md`
5. `context/Feature.md`
6. `context/UI.md`
7. `context/Tasks.md`

If the current request conflicts with an approved architectural or product decision, explain the conflict and ask for confirmation before changing the decision.

## 2. Language Rules

- Write code, identifiers, comments, commit text, tests, API fields, logs, and documentation in English.
- User-facing storefront copy is Persian and must support full RTL behavior.
- Do not place Persian text in source-code identifiers, filenames, database identifiers, logs, or developer documentation.
- Keep translatable user-facing strings centralized. Do not scatter hard-coded Persian strings across unrelated components.

## 3. Required Workflow

Before editing:

1. Read the relevant context documents and nearby implementation.
2. Inspect existing conventions before introducing a new pattern.
3. State a short implementation plan for a large or cross-cutting change.
4. Ask a focused question when ambiguity would materially change behavior, architecture, security, data, or UI.

During editing:

1. Make small, cohesive changes.
2. Preserve unrelated user changes.
3. Do not install a package without explicit user approval.
4. Keep changes inside the project directory.
5. Never access or modify files outside the project scope.
6. Do not silently change architecture, database semantics, authentication, API contracts, or approved UI direction.

After editing:

1. Run the smallest relevant tests and checks.
2. Run broader checks when the change crosses boundaries.
3. Update `context/Tasks.md` only after acceptance criteria pass.
4. Update affected context documents when an approved decision changes.
5. Report changed files, behavior, verification, and any remaining risk or follow-up.

## 4. Autonomy and Approval

The agent may:

- Read and edit files inside the project.
- Run safe project-local commands.
- Add or update tests.
- Change project structure when required by the approved architecture.
- Delete project files only when the deletion is clearly necessary and the impact has been checked.

The agent must ask before:

- Installing, removing, or upgrading a dependency
- Changing the database technology or access strategy
- Changing authentication or token storage strategy
- Introducing a new external service
- Changing the REST API's public contract incompatibly
- Replacing Tailwind CSS, Zustand, TanStack Query, Express, Next.js, React, or PostgreSQL
- Removing a major feature or approved UI section
- Running commands that affect files or services outside the project
- Performing destructive database operations against a non-test database

## 5. Technology Baseline

- Monorepo: npm workspaces
- Frontend: React, Next.js App Router, TypeScript, Tailwind CSS
- Server state: TanStack Query
- Shared client state: Zustand
- Backend: Node.js, Express.js, TypeScript
- Database: PostgreSQL with `pg`
- API: versioned REST JSON API
- Password hashing: Argon2id
- Authentication: short-lived JWT access token plus rotated refresh token
- SMS: Kavenegar behind an adapter
- Tests: Vitest, React Testing Library, Supertest, Playwright
- Formatting: Prettier
- Static analysis: ESLint and TypeScript strict mode

Do not replace an approved tool merely because another tool is more familiar.

## 6. Code Quality

- Enable strict TypeScript.
- Avoid `any`; if unavoidable, isolate and justify it.
- Prefer explicit domain types over loose objects.
- Keep functions focused and modules cohesive.
- Prefer early returns over deeply nested branches.
- Avoid duplicated business logic.
- Use dependency injection at external boundaries where it improves testing.
- Keep controllers thin and business rules in services or domain utilities.
- Keep SQL in repositories and always parameterize values.
- Do not over-engineer abstractions before a second real use case exists.
- Do not leave dead code, commented-out implementations, debug logs, or unresolved TODOs without an associated task.

## 7. Naming Conventions

- React components and classes: `PascalCase`
- Functions, variables, hooks, and object properties: `camelCase`
- Constants: `UPPER_SNAKE_CASE` only for true constants and environment keys
- Files: follow the established folder convention; prefer `kebab-case` for ordinary modules and `PascalCase` only when the project convention requires component filenames
- Database tables and columns: `snake_case`
- API paths: plural `kebab-case` resources where needed
- Boolean names: begin with `is`, `has`, `can`, or `should`
- Event handlers: begin with `handle`
- React hooks: begin with `use`

## 8. Comments and Documentation

- Comments must be in English.
- Add a short section-level comment only when it explains intent, a non-obvious constraint, or a business rule.
- Do not comment obvious syntax line by line.
- Document public shared utilities and complex domain behavior.
- Record cross-cutting architectural decisions as ADRs.
- Keep API contract types and examples synchronized with implementation.

## 9. Frontend Rules

- Use Server Components by default.
- Add `"use client"` only when the component needs browser state, effects, event handlers, or client-only libraries.
- Keep client-component boundaries as small as practical.
- Use TanStack Query for remote server state.
- Use Zustand only for genuinely shared client state.
- Use URL search parameters for product search, filters, sorting, and pagination.
- Do not store access-control truth, authoritative price, inventory, or order totals in client state.
- Use shared typed API utilities; do not duplicate ad hoc `fetch` handling.
- Provide loading, empty, error, success, and disabled states.
- Avoid hydration-sensitive random values and time-dependent rendering.
- Use Next.js image optimization for product and marketing images.

## 10. UI Rules

- Treat `ui/ui.png` as the primary visual reference.
- Preserve the approved light, friendly, Bento Grid visual language.
- Implement full RTL with logical CSS properties.
- Use Vazirmatn for Persian and Inter as the Latin fallback unless approved otherwise.
- Keep product cards tall enough for the approved composition.
- Place the star and numeric product rating above the price.
- Use real API values or deterministic fixtures; never generate a new random rating during render.
- Place the FAQ image on the left in the desktop layout and give accordion rows generous width and height.
- Do not add a dark theme or a UI framework without approval.
- Maintain keyboard access, focus visibility, labels, reduced motion, and WCAG AA contrast.
- Verify all target viewport sizes from `context/UI.md` after meaningful layout changes.

## 11. Backend Rules

- Follow `route -> middleware -> controller -> service -> repository`.
- Controllers translate HTTP concerns and remain thin.
- Services own transactions and business rules.
- Repositories use parameterized SQL and do not know about HTTP.
- Validate body, query, and path input before controller logic.
- Use typed application errors and the standard response envelope.
- Never expose stack traces, SQL errors, secrets, token contents, or internal paths.
- Enforce roles and ownership on the server.
- Add a request ID to errors and structured logs.
- Audit privileged catalog, account, moderation, inventory, and order actions.

## 12. Database Rules

- Every schema change requires a migration.
- Use UUID primary keys and `timestamptz` timestamps.
- Add explicit foreign keys and meaningful constraints.
- Store monetary values as integers in one documented unit; never use floating point for money.
- Use transactions for checkout, inventory changes, order cancellation, and other multi-write invariants.
- Store immutable order-item and delivery snapshots.
- Soft-delete or deactivate users, products, and categories.
- Never hard-delete orders.
- Hard-delete only data whose lifecycle explicitly permits it, such as expired OTP records during cleanup.
- Do not create indexes speculatively; align them with query patterns and constraints.

## 13. Authentication and Security Rules

- Hash passwords with Argon2id.
- Never log passwords, OTPs, authorization headers, access tokens, refresh tokens, cookies, or secret environment values.
- Store refresh-token records as hashes.
- Rotate refresh tokens and support revocation.
- Keep refresh tokens in Secure, HttpOnly cookies outside local HTTP development.
- Do not persist authentication tokens in `localStorage`.
- Apply rate limits to login, registration, OTP, refresh, and recovery endpoints.
- Enforce the five-attempt login throttling rule.
- Validate upload MIME signatures, sizes, counts, and filenames.
- Never trust client-provided role, price, inventory, rating average, order total, or order status.
- Use neutral account-recovery messages to prevent user enumeration.

## 14. API Rules

- Prefix API routes with `/api/v1`.
- Use the response and error envelopes defined in `context/Architecture.md`.
- Use stable machine-readable error codes.
- Use correct HTTP status codes.
- Paginate collection endpoints.
- Allow-list filters and sort fields.
- Make order creation idempotent.
- Return `409 Conflict` for stock races and invalid state transitions.
- Update shared contract types when changing an API request or response.
- Treat an incompatible contract change as an architectural change requiring approval.

## 15. Testing Rules

Add or update tests whenever behavior changes.

Minimum expectations:

- Unit tests for business rules and utilities
- Integration tests for API routes, repositories, authorization, transactions, OTP limits, and token rotation
- Component tests for reusable interactive UI
- Playwright tests for critical user journeys

Use an isolated test database. Never run destructive tests against a development or production database.

Run relevant commands after each task. Before a milestone is marked complete, run:

```text
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run build
```

Run `npm run test:e2e` for critical-flow changes and milestone verification.

If a required command is unavailable, report that fact and create the missing script only if it is within scope.

## 16. Task Tracking

- Work from `context/Tasks.md` dependencies unless the user explicitly changes priority.
- Mark a task `[-]` only while actively working on it.
- Mark a task `[x]` only after its acceptance criteria and verification pass.
- Add a concise blocker under `[!]` tasks.
- Do not delete incomplete tasks to make a phase appear complete.
- If implementation reveals a missing required task, add it in the correct phase.

## 17. Terminal and File Safety

- Run commands only from or against explicit project paths.
- Do not use broad destructive commands.
- Do not delete environment files, user assets, database data, or uploads without checking exact scope and obtaining approval when the impact is material.
- Preserve unrelated local edits.
- Do not rewrite lockfiles unless dependency changes were approved.
- Use npm consistently; do not introduce Yarn or pnpm lockfiles.
- Never commit `.env`, credentials, tokens, real phone numbers, database dumps, or private user data.

## 18. Completion Report

After completing a task, report:

- Outcome
- Files changed
- Important implementation decisions
- Tests and checks run with results
- Any skipped verification and its reason
- Remaining risks or recommended next task

Do not claim that a test passed unless it was actually run successfully.
