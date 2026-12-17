# ADR 0001: npm workspaces and application paths

Status: Accepted

## Decision

Use npm workspaces with separately runnable applications at `app/backend` and
`app/frontend`, and shared packages in `packages/`. These application paths
were explicitly requested by the user, replacing `apps/api` and `apps/web`.

## Consequences

Install from the repository root and commit the root lockfile. Keep backend
runtime code in the backend workspace and frontend routes in the frontend
workspace. Shared API contracts contain types only. Node.js 26 LTS is the
runtime baseline, pinned in `.nvmrc`.
