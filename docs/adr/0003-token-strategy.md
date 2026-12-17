# ADR 0003: Access and rotating refresh tokens

Status: Accepted

## Decision

Use short-lived JWT access tokens kept in client memory and rotated refresh
tokens in HttpOnly cookies. Hash refresh tokens in PostgreSQL and revoke token
families on reuse or password reset. Require Secure cookies outside local HTTP
development. Never persist authentication tokens in localStorage.

## Consequences

Phase 1 prepares signed cookie parsing and requires an allow-listed Origin on
unsafe HTTP methods. Browser cross-site mutations are rejected. Missing Origin
is also rejected for unsafe methods, including command-line clients; they must
send a configured Origin. CORS is not treated as the sole CSRF control.
Authentication routes, cookie issuance, expiry, SameSite policy, rotation,
throttling, and revocation are implemented and tested in Phase 3. Refresh
tokens are opaque random values with keyed hashes in PostgreSQL; confirmed reuse
revokes the entire token family. Access tokens use HS256 through `jose` and are
revalidated against the current server-side user status on protected requests.
