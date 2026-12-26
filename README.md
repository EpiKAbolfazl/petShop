# Petshop

Petshop is a Persian RTL portfolio storefront for pet supplies. Customers can
browse the catalog, verify an account, order for payment on delivery, and leave
eligible feedback. Administrators manage the catalog, orders, customers, and
moderation. The design reference is [`ui/ui.png`](ui/ui.png).

## Local development

Prerequisites are Node.js 26.x (see [`.nvmrc`](.nvmrc)), npm 11, and a running
PostgreSQL 18 instance with the `createdb` and `psql` tools available. The
commands below use a POSIX shell and run from the repository root.

1. Install the locked workspace dependencies and copy the environment templates.

   ```sh
   npm ci
   test -e app/backend/.env || cp app/backend/.env.example app/backend/.env
   test -e app/frontend/.env.local || cp app/frontend/.env.example app/frontend/.env.local
   ```

2. Create the local databases once, using your PostgreSQL role with permission
   to create databases. If using a role or port other than the defaults below,
   use the corresponding values in both PostgreSQL URLs.

   ```sh
   createdb -h localhost -p 5432 -U postgres pet_shop
   createdb -h localhost -p 5432 -U postgres pet_shop_test
   ```

3. In `app/backend/.env`, set `DATABASE_URL` to `pet_shop` and
   `TEST_DATABASE_URL` to the separate, disposable `pet_shop_test` database.
   Replace the placeholder password in each PostgreSQL URL and percent-encode
   any special characters in the URL credentials. Generate and set a unique
   `COOKIE_SECRET` of at least 32 characters. Keep `SMS_PROVIDER=fake` and set
   `FAKE_SMS_CODE` to a six-digit value for local verification. The supplied
   frontend template already uses the default local ports.

   ```sh
   node -p "require('node:crypto').randomBytes(32).toString('hex')"
   ```

4. Apply migrations and demo data, then start both workspaces.

   ```sh
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

5. Open [the storefront](http://localhost:3000). Check
   [API liveness](http://localhost:4000/api/v1/health) and
   [seeded catalog data](http://localhost:4000/api/v1/products?pageSize=1).
   Use the same `localhost` hostname for both apps. The default configuration
   redirects storefront requests from the `127.0.0.1` alias to `localhost`
   while preserving the path and query.

Run `npm run dev:backend` or `npm run dev:frontend` to start one workspace.
`NEXT_PUBLIC_API_URL` identifies the browser API, including `/api/v1`.
`STOREFRONT_URL` defines the canonical storefront origin. If you change ports,
update those values and the backend's exact `WEB_ORIGIN` together.

### Demo walkthrough

- **Guest.** Start on the home page and browse products and categories. The
  included demo catalog has a cat-food product, a dog toy, and a bird feeder.
- **Customer.** Open `/register` with a fictional mobile number and optional
  `example.test` email. Use the local fake SMS code, sign in, and add an address
  and an in-stock item. Follow the cart to checkout and track the order under
  `/account/orders`. A new comment remains pending until approved. A rating
  requires a delivered order containing that product.
- **Administrator.** Set all four `SEED_ADMIN_MOBILE`, `SEED_ADMIN_USERNAME`,
  `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` values before running
  `npm run db:seed`. Use a fictional mobile number, a unique username, an
  `example.test` email, and a strong local password. Sign in at `/login` to
  open `/admin`. The catalog, categories, customers, orders, comments, and
  audit log have separate admin sections. To enable or update the seeded
  administrator later, set the four values and rerun the seed command.

## PostgreSQL and test isolation

Migrations in [`app/backend/migrations`](app/backend/migrations) and synthetic
fixtures in [`app/backend/seeds`](app/backend/seeds) use separate tracking
tables. Each command applies files in filename order, records checksums, and
commits each new file in its own transaction. Rerunning the commands skips
unchanged files. Add a new numbered migration for schema changes. The seed
command is disabled when `NODE_ENV=production`.

Both commands use `DATABASE_URL` in the backend workspace. Seed accounts start
with sign-in disabled. If a password is configured for the local administrator,
the seed command also provisions that account on reruns. Keep environment files,
database dumps, and [managed uploads](docs/api.md#products-and-images) private.
Uploaded media and the database need to be backed up together if you want to
preserve local product uploads.

Integration and browser tests use only `TEST_DATABASE_URL`. Its database name
must end in `_test` and be reserved for disposable test data. Database
integration cases skip when the variable is missing. Playwright requires it
and seeds that database automatically. Run the integration and browser
suites sequentially when they share the same test database.

## Verification and builds

Run the following checks from the root:

```sh
npm run format:check
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run build
```

Playwright uses an existing Google Chrome installation. It launches a test API
on port 4316 and a production storefront build on port 3316, with a fresh API
for each browser project. To run one browser profile, use
`npm run test:e2e -- --project=desktop` or `--project=mobile`. Browser tests
cover guest browsing, account verification, checkout, feedback, and
administrator workflows. Run the production build and Playwright sequentially
because both write to the frontend's Next.js build directory.

For a manual UI review, open the home page, catalog, product detail, and
dashboard at phone, tablet, and desktop widths. At 320 px, verify the page
has no horizontal scroll. Use the keyboard to open and dismiss the mobile
menu, expand the FAQ, and follow a link from an invalid registration form's
error summary to its field. Repeat with reduced motion enabled.

The production build uses Turbopack with an automatic Webpack fallback when a
local worker port is denied. To select Webpack explicitly, run
`npm run build --workspace @petshop/frontend -- --webpack`. To start the built
apps, run these in separate terminals:

```sh
npm run start --workspace @petshop/backend
npm run start --workspace @petshop/frontend
```

For a local build smoke test, retain the development environment values,
including the fake SMS provider. A deployed backend with
`NODE_ENV=production` requires HTTPS origins, explicit independent secrets,
and a configured Kavenegar adapter.

## Troubleshooting

| Symptom                                              | Check or recovery                                                                                                                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API startup or migrations fail                       | Confirm PostgreSQL is running. Connect with `psql -h localhost -U postgres -d pet_shop -c 'SELECT current_database();'` using your local role and port, then check `DATABASE_URL`.                                  |
| The storefront opens but products are missing        | Check the catalog API directly. Apply migrations, then seed the intended development database before restarting the app.                                                                                            |
| Sign-in fails or returns to the login page           | Use `http://localhost:3000` with the API on `localhost`. Confirm that `WEB_ORIGIN` exactly matches the storefront origin. For demo admin sign-in, confirm the seed command ran with all four `SEED_ADMIN_*` values. |
| Local verification or reset never receives a message | With the fake provider, type the six digits configured in `FAKE_SMS_CODE`. Use the countdown on screen to decide when you can resend.                                                                               |
| Database cases skip or Playwright cannot launch      | Check the disposable `TEST_DATABASE_URL`, Chrome installation, and whether ports 3316 and 4316 are already serving another run.                                                                                     |
| Next.js development cannot bind its worker port      | Start the frontend with `npm run dev --workspace @petshop/frontend -- --webpack`, and start the backend in another terminal.                                                                                        |

## API and implementation

- [REST API reference](docs/api.md) covers paths, permissions, payloads, and
  error handling.
- [Architecture decisions](docs/adr/) cover workspaces, database access, and
  token storage.
- [Shared contracts](packages/contracts/src/index.ts) define API shapes.
  Persian storefront text is centralized in
  [`app/frontend/src/content/fa.ts`](app/frontend/src/content/fa.ts).
- `context/Tasks.md` tracks local project phases and verification.

For portfolio screenshots, use the running storefront with synthetic demo
data and fake SMS. Use the design reference for layout. Its illustrative
contact block does not appear in the running storefront.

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
