# ADR 0002: PostgreSQL through pg repositories

Status: Accepted

## Decision

Use PostgreSQL with the `pg` driver. Keep parameterized SQL in domain
repositories. Services own transactions and business invariants. Apply every
schema change through ordered migrations.

## Consequences

No ORM is introduced. Pooling, migrations, schema, and seed data belong to
Phase 2. Phase 1 health checks report HTTP process liveness only and do not
claim database readiness.
