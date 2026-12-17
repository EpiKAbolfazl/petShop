CREATE TABLE auth_rate_limits (
  scope varchar(80) NOT NULL,
  key_hash text NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, key_hash),
  CONSTRAINT auth_rate_limits_scope_not_blank CHECK (btrim(scope) <> ''),
  CONSTRAINT auth_rate_limits_key_hash_not_blank CHECK (btrim(key_hash) <> ''),
  CONSTRAINT auth_rate_limits_attempt_count_valid CHECK (attempt_count >= 0),
  CONSTRAINT auth_rate_limits_blocked_until_valid CHECK (
    blocked_until IS NULL OR blocked_until >= window_started_at
  )
);

CREATE INDEX auth_rate_limits_updated_at_idx
  ON auth_rate_limits (updated_at);
