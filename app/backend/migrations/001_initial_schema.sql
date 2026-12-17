CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('customer', 'admin');
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE otp_purpose AS ENUM ('mobile_verification', 'password_recovery');
CREATE TYPE cart_status AS ENUM ('active', 'converted', 'abandoned');
CREATE TYPE order_status AS ENUM (
  'pending_confirmation',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'return_requested',
  'returned'
);
CREATE TYPE comment_status AS ENUM ('pending', 'approved', 'rejected', 'hidden');

CREATE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(64),
  email varchar(320),
  mobile varchar(16) NOT NULL,
  password_hash text NOT NULL,
  role user_role NOT NULL DEFAULT 'customer',
  mobile_verified_at timestamptz,
  status user_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT users_username_not_blank CHECK (
    username IS NULL OR btrim(username) <> ''
  ),
  CONSTRAINT users_email_not_blank CHECK (
    email IS NULL OR btrim(email) <> ''
  ),
  CONSTRAINT users_mobile_not_blank CHECK (btrim(mobile) <> ''),
  CONSTRAINT users_password_hash_not_blank CHECK (btrim(password_hash) <> ''),
  CONSTRAINT users_deleted_state CHECK (
    (status = 'deleted') = (deleted_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX users_username_normalized_key
  ON users (lower(username)) WHERE username IS NOT NULL;
CREATE UNIQUE INDEX users_email_normalized_key
  ON users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX users_mobile_key ON users (mobile);
CREATE INDEX users_role_status_idx ON users (role, status);
CREATE INDEX users_created_at_idx ON users (created_at DESC);

CREATE TABLE otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose otp_purpose NOT NULL,
  code_hash text NOT NULL,
  attempt_count smallint NOT NULL DEFAULT 0,
  max_attempts smallint NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT otp_codes_hash_not_blank CHECK (btrim(code_hash) <> ''),
  CONSTRAINT otp_codes_attempts_valid CHECK (
    max_attempts > 0
    AND attempt_count >= 0
    AND attempt_count <= max_attempts
  ),
  CONSTRAINT otp_codes_expiry_valid CHECK (expires_at > created_at),
  CONSTRAINT otp_codes_consumed_valid CHECK (
    consumed_at IS NULL OR consumed_at >= created_at
  )
);

CREATE UNIQUE INDEX otp_codes_one_open_challenge_idx
  ON otp_codes (user_id, purpose) WHERE consumed_at IS NULL;
CREATE INDEX otp_codes_user_id_idx ON otp_codes (user_id, created_at DESC);
CREATE INDEX otp_codes_expires_at_idx ON otp_codes (expires_at);

CREATE TABLE refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  replaced_by_token_id uuid REFERENCES refresh_tokens(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refresh_tokens_hash_not_blank CHECK (btrim(token_hash) <> ''),
  CONSTRAINT refresh_tokens_expiry_valid CHECK (expires_at > created_at),
  CONSTRAINT refresh_tokens_revoked_valid CHECK (
    revoked_at IS NULL OR revoked_at >= created_at
  ),
  CONSTRAINT refresh_tokens_last_used_valid CHECK (
    last_used_at IS NULL OR last_used_at >= created_at
  )
);

CREATE INDEX refresh_tokens_user_id_idx ON refresh_tokens (user_id);
CREATE INDEX refresh_tokens_family_id_idx ON refresh_tokens (family_id);
CREATE INDEX refresh_tokens_replaced_by_token_id_idx
  ON refresh_tokens (replaced_by_token_id);
CREATE INDEX refresh_tokens_expires_at_idx ON refresh_tokens (expires_at);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action varchar(100) NOT NULL,
  resource_type varchar(100) NOT NULL,
  resource_id uuid,
  request_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_logs_action_not_blank CHECK (btrim(action) <> ''),
  CONSTRAINT audit_logs_resource_type_not_blank CHECK (
    btrim(resource_type) <> ''
  ),
  CONSTRAINT audit_logs_metadata_object CHECK (
    jsonb_typeof(metadata) = 'object'
  )
);

CREATE INDEX audit_logs_actor_user_id_idx ON audit_logs (actor_user_id);
CREATE INDEX audit_logs_resource_idx
  ON audit_logs (resource_type, resource_id, created_at DESC);
CREATE INDEX audit_logs_action_created_at_idx
  ON audit_logs (action, created_at DESC);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  slug varchar(140) NOT NULL,
  description text,
  parent_id uuid REFERENCES categories(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT categories_name_not_blank CHECK (btrim(name) <> ''),
  CONSTRAINT categories_slug_not_blank CHECK (btrim(slug) <> ''),
  CONSTRAINT categories_sort_order_valid CHECK (sort_order >= 0),
  CONSTRAINT categories_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id),
  CONSTRAINT categories_deleted_state CHECK (
    deleted_at IS NULL OR is_active = false
  )
);

CREATE UNIQUE INDEX categories_active_slug_key
  ON categories (lower(slug))
  WHERE is_active = true AND deleted_at IS NULL;
CREATE INDEX categories_parent_id_idx ON categories (parent_id);
CREATE INDEX categories_public_order_idx
  ON categories (sort_order, name) WHERE is_active = true AND deleted_at IS NULL;

CREATE FUNCTION prevent_category_cycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  creates_cycle boolean;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  WITH RECURSIVE ancestors AS (
    SELECT id, parent_id
    FROM categories
    WHERE id = NEW.parent_id
    UNION ALL
    SELECT category.id, category.parent_id
    FROM categories AS category
    JOIN ancestors ON category.id = ancestors.parent_id
  )
  SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = NEW.id)
  INTO creates_cycle;

  IF creates_cycle THEN
    RAISE EXCEPTION 'Category hierarchy cannot contain a cycle.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER categories_prevent_cycle
BEFORE INSERT OR UPDATE OF parent_id ON categories
FOR EACH ROW EXECUTE FUNCTION prevent_category_cycle();

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  title varchar(240) NOT NULL,
  slug varchar(260) NOT NULL,
  description text NOT NULL DEFAULT '',
  price_amount bigint NOT NULL,
  stock_quantity integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT products_title_not_blank CHECK (btrim(title) <> ''),
  CONSTRAINT products_slug_not_blank CHECK (btrim(slug) <> ''),
  CONSTRAINT products_price_valid CHECK (price_amount >= 0),
  CONSTRAINT products_stock_valid CHECK (stock_quantity >= 0),
  CONSTRAINT products_deleted_state CHECK (
    deleted_at IS NULL OR is_active = false
  )
);

COMMENT ON COLUMN products.price_amount IS
  'Integer Iranian toman; floating-point money is not permitted.';

CREATE UNIQUE INDEX products_active_slug_key
  ON products (lower(slug))
  WHERE is_active = true AND deleted_at IS NULL;
CREATE INDEX products_category_id_idx ON products (category_id);
CREATE INDEX products_public_created_at_idx
  ON products (created_at DESC) WHERE is_active = true AND deleted_at IS NULL;
CREATE INDEX products_public_price_idx
  ON products (price_amount) WHERE is_active = true AND deleted_at IS NULL;
CREATE INDEX products_featured_idx
  ON products (is_featured, created_at DESC)
  WHERE is_active = true AND deleted_at IS NULL;

CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  storage_key text NOT NULL,
  alt_text varchar(300) NOT NULL DEFAULT '',
  sort_order smallint NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_images_storage_key_not_blank CHECK (
    btrim(storage_key) <> ''
  ),
  CONSTRAINT product_images_sort_order_valid CHECK (sort_order >= 0),
  CONSTRAINT product_images_product_position_key UNIQUE (product_id, sort_order),
  CONSTRAINT product_images_product_storage_key UNIQUE (product_id, storage_key)
);

CREATE UNIQUE INDEX product_images_one_primary_idx
  ON product_images (product_id) WHERE is_primary = true;
CREATE INDEX product_images_product_id_idx
  ON product_images (product_id, sort_order);

CREATE TABLE addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_name varchar(160) NOT NULL,
  mobile varchar(16) NOT NULL,
  province varchar(100) NOT NULL,
  city varchar(100) NOT NULL,
  postal_address text NOT NULL,
  postal_code varchar(20) NOT NULL,
  label varchar(80),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT addresses_recipient_not_blank CHECK (btrim(recipient_name) <> ''),
  CONSTRAINT addresses_mobile_not_blank CHECK (btrim(mobile) <> ''),
  CONSTRAINT addresses_province_not_blank CHECK (btrim(province) <> ''),
  CONSTRAINT addresses_city_not_blank CHECK (btrim(city) <> ''),
  CONSTRAINT addresses_postal_address_not_blank CHECK (btrim(postal_address) <> ''),
  CONSTRAINT addresses_postal_code_not_blank CHECK (btrim(postal_code) <> ''),
  CONSTRAINT addresses_deleted_not_default CHECK (
    deleted_at IS NULL OR is_default = false
  )
);

CREATE UNIQUE INDEX addresses_one_default_idx
  ON addresses (user_id) WHERE is_default = true AND deleted_at IS NULL;
CREATE INDEX addresses_user_id_idx ON addresses (user_id, created_at DESC);

CREATE TABLE carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status cart_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  converted_at timestamptz,
  CONSTRAINT carts_conversion_state CHECK (
    (status = 'converted') = (converted_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX carts_one_active_idx
  ON carts (user_id) WHERE status = 'active';
CREATE INDEX carts_user_id_idx ON carts (user_id, created_at DESC);

CREATE TABLE cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cart_items_quantity_valid CHECK (quantity > 0),
  CONSTRAINT cart_items_cart_product_key UNIQUE (cart_id, product_id)
);

CREATE INDEX cart_items_product_id_idx ON cart_items (product_id);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number varchar(40) NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  source_address_id uuid REFERENCES addresses(id) ON DELETE SET NULL,
  idempotency_key varchar(200) NOT NULL,
  status order_status NOT NULL DEFAULT 'pending_confirmation',
  subtotal_amount bigint NOT NULL,
  delivery_amount bigint NOT NULL DEFAULT 0,
  discount_amount bigint NOT NULL DEFAULT 0,
  total_amount bigint NOT NULL,
  delivery_recipient_name varchar(160) NOT NULL,
  delivery_mobile varchar(16) NOT NULL,
  delivery_province varchar(100) NOT NULL,
  delivery_city varchar(100) NOT NULL,
  delivery_postal_address text NOT NULL,
  delivery_postal_code varchar(20) NOT NULL,
  delivery_label varchar(80),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_idempotency_key_not_blank CHECK (
    btrim(idempotency_key) <> ''
  ),
  CONSTRAINT orders_amounts_valid CHECK (
    subtotal_amount >= 0
    AND delivery_amount >= 0
    AND discount_amount >= 0
    AND discount_amount <= subtotal_amount + delivery_amount
    AND total_amount = subtotal_amount + delivery_amount - discount_amount
  ),
  CONSTRAINT orders_delivery_snapshot_not_blank CHECK (
    btrim(delivery_recipient_name) <> ''
    AND btrim(delivery_mobile) <> ''
    AND btrim(delivery_province) <> ''
    AND btrim(delivery_city) <> ''
    AND btrim(delivery_postal_address) <> ''
    AND btrim(delivery_postal_code) <> ''
  ),
  CONSTRAINT orders_customer_idempotency_key UNIQUE (
    customer_id,
    idempotency_key
  )
);

COMMENT ON COLUMN orders.subtotal_amount IS
  'Integer Iranian toman captured at checkout.';
COMMENT ON COLUMN orders.total_amount IS
  'Integer Iranian toman captured at checkout.';

CREATE INDEX orders_customer_created_at_idx
  ON orders (customer_id, created_at DESC);
CREATE INDEX orders_source_address_id_idx ON orders (source_address_id);
CREATE INDEX orders_status_created_at_idx
  ON orders (status, created_at DESC);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_title varchar(240) NOT NULL,
  product_slug varchar(260) NOT NULL,
  product_image_key text,
  unit_price_amount bigint NOT NULL,
  quantity integer NOT NULL,
  line_total_amount bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_product_title_not_blank CHECK (
    btrim(product_title) <> ''
  ),
  CONSTRAINT order_items_product_slug_not_blank CHECK (
    btrim(product_slug) <> ''
  ),
  CONSTRAINT order_items_amounts_valid CHECK (
    unit_price_amount >= 0
    AND quantity > 0
    AND line_total_amount = unit_price_amount * quantity
  ),
  CONSTRAINT order_items_order_product_key UNIQUE (order_id, product_id)
);

CREATE INDEX order_items_product_id_idx ON order_items (product_id);

CREATE TABLE order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  previous_status order_status,
  next_status order_status NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_status_history_transition_valid CHECK (
    previous_status IS NULL OR previous_status <> next_status
  )
);

CREATE INDEX order_status_history_order_created_at_idx
  ON order_status_history (order_id, created_at);
CREATE INDEX order_status_history_actor_user_id_idx
  ON order_status_history (actor_user_id);

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  content text NOT NULL,
  status comment_status NOT NULL DEFAULT 'pending',
  is_verified_purchase boolean NOT NULL DEFAULT false,
  moderated_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  moderation_reason text,
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT comments_content_not_blank CHECK (btrim(content) <> ''),
  CONSTRAINT comments_moderation_state CHECK (
    (
      status = 'pending'
      AND moderated_at IS NULL
      AND moderated_by_user_id IS NULL
    )
    OR (
      status <> 'pending'
      AND moderated_at IS NOT NULL
      AND moderated_by_user_id IS NOT NULL
    )
  )
);

CREATE INDEX comments_user_created_at_idx
  ON comments (user_id, created_at DESC);
CREATE INDEX comments_public_product_idx
  ON comments (product_id, created_at DESC)
  WHERE status = 'approved' AND deleted_at IS NULL;
CREATE INDEX comments_moderation_queue_idx
  ON comments (status, created_at) WHERE deleted_at IS NULL;
CREATE INDEX comments_moderated_by_user_id_idx
  ON comments (moderated_by_user_id);

CREATE TABLE ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  score smallint NOT NULL,
  is_verified_purchase boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ratings_score_valid CHECK (score BETWEEN 1 AND 5),
  CONSTRAINT ratings_user_product_key UNIQUE (user_id, product_id)
);

CREATE INDEX ratings_product_id_idx ON ratings (product_id);

CREATE TABLE favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT favorites_user_product_key UNIQUE (user_id, product_id)
);

CREATE INDEX favorites_product_id_idx ON favorites (product_id);

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER categories_set_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER products_set_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER addresses_set_updated_at
BEFORE UPDATE ON addresses
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER carts_set_updated_at
BEFORE UPDATE ON carts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER cart_items_set_updated_at
BEFORE UPDATE ON cart_items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER orders_set_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER comments_set_updated_at
BEFORE UPDATE ON comments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER ratings_set_updated_at
BEFORE UPDATE ON ratings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
