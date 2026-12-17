# Petshop Project Context

## 1. Project Summary

Petshop is a Persian-language e-commerce portfolio project for selling products for dogs, cats, and birds in Iran. The application must demonstrate production-oriented full-stack engineering, a polished responsive interface, secure authentication, role-based access control, product discovery, order management, and separate customer and administrator dashboards.

The first release is a portfolio MVP. It runs locally and does not process real online payments.

## 2. Product Vision

Build a friendly, trustworthy, and technically credible pet-supplies store that allows pet owners to discover products, evaluate them through ratings and comments, place orders, and track order progress. The project must also provide administrators with complete operational control over the catalog, categories, users, comments, and orders.

## 3. Project Goals

- Deliver a professional portfolio project with realistic e-commerce workflows.
- Demonstrate a separated frontend and backend connected through a versioned REST API.
- Use a modern React and Next.js frontend with a TypeScript Express backend.
- Provide secure mobile verification, authentication, and authorization.
- Support searchable and categorized product discovery.
- Provide a complete order lifecycle without an online payment gateway.
- Provide maintainable architecture, tests, documentation, and consistent coding standards.
- Achieve a friendly RTL experience across desktop, tablet, and mobile devices.

## 4. Target Audience

Primary users are Persian-speaking pet owners in Iran who purchase supplies for:

- Dogs
- Cats
- Birds

Secondary users are store administrators who maintain products, categories, inventory, customers, comments, and orders.

## 5. Market and Language

- Market: Iran
- Interface language: Persian
- Layout direction: RTL
- Code, identifiers, comments, documentation, and API fields: English
- Currency display: Iranian toman by default
- Date display: Persian-friendly presentation in the UI; UTC timestamps in the API and database

## 6. Product Roles

### Guest

- Browse the home page, categories, and products.
- Search and filter products.
- Read public product ratings and approved comments.
- Register or sign in.
- Cannot place an order, submit comments or ratings, or manage favorites.

### Customer

- Use all guest capabilities.
- Manage profile and verified mobile number.
- Manage delivery addresses.
- Add and update cart items.
- Add or remove favorites.
- Place orders.
- View order history and order status.
- Submit product comments and ratings under defined eligibility rules.
- View and manage their own comments where allowed.

### Administrator

- Access a protected administrator dashboard.
- Manage products, categories, product images, inventory, and visibility.
- View and manage customers according to privacy rules.
- Review and moderate comments.
- View and update orders through valid status transitions.
- Review operational and security audit logs.

## 7. MVP Scope

### Storefront

- Home page based on `ui/ui.png`
- Product listing page
- Product details page
- Category browsing
- Product search, filtering, sorting, and pagination
- Product cards with rating above the price
- Favorites
- Shopping cart
- Checkout without online payment
- Authentication and mobile verification
- Password recovery
- Customer dashboard
- Comments and ratings
- Friendly 403, 404, and 500 error pages

### Administrator Dashboard

- Administrator authentication and authorization
- Product CRUD and product image upload
- Category CRUD and parent-child category management
- Product-category assignment
- Inventory and price management
- User listing, detail viewing, and account status management
- Order listing, details, and status management
- Comment moderation
- Audit log viewing

## 8. Out of Scope for the MVP

- Online payment gateway
- Native mobile applications
- Multi-vendor marketplace functionality
- Blog or content-management system
- Social login
- Dark mode
- Support tickets and online support chat
- Docker-based development
- Public third-party API access
- Production deployment and production infrastructure

These items may be reconsidered after the MVP is stable.

## 9. Reference Material

- Primary visual reference: `ui/ui.png`
- Product and layout inspiration: `https://petstore.ir/`
- The local UI reference is authoritative whenever it conflicts with a general design description.

External references may inspire information architecture and common commerce patterns, but must not be copied verbatim.

## 10. Success Criteria

The MVP is complete when:

- All required storefront and dashboard routes are implemented.
- Guest, customer, and administrator permissions are enforced on the server.
- A customer can verify a mobile number, sign in, add products to a cart, place an order, and track it.
- An administrator can manage catalog data and progress orders through valid states.
- Product comments and ratings follow moderation and eligibility rules.
- Core unit, integration, and end-to-end tests pass.
- The interface is usable in RTL mode across supported screen sizes.
- Accessibility and Lighthouse checks meet the targets defined in `context/UI.md` and `context/Architecture.md`.
- No secret, password, token, or sensitive user field is exposed in source control, logs, or API responses.

## 11. Product Principles

- Security decisions are enforced by the backend, never trusted to the client.
- Prices, inventory, totals, discounts, roles, and order state are server-authoritative.
- User-facing failures must be understandable and recoverable.
- Destructive administrative actions require confirmation and are auditable.
- Existing visual language must remain consistent with `ui/ui.png`.
- The MVP should be extensible without adding unnecessary complexity before it is needed.

## 12. Assumptions

- Development is local for the MVP.
- PostgreSQL is available locally.
- Kavenegar credentials are supplied only through environment variables.
- Product media is stored locally during development behind a storage abstraction.
- Seed data is synthetic and safe for a public portfolio repository.
- No real customer data is required for development or demonstration.

## 13. Documentation Map

- `context/Project.md`: goals, scope, users, and success criteria
- `context/Architecture.md`: technical architecture, security, data, API, and project structure
- `context/Feature.md`: behavior, permissions, workflows, and acceptance rules
- `context/UI.md`: design system, layout, responsive behavior, and accessibility
- `context/Tasks.md`: implementation plan, dependencies, and acceptance checklists
- `AGENTS.md`: mandatory instructions for AI coding agents at the project root
