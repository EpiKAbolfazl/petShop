ALTER TABLE orders
  ADD COLUMN checkout_cart_version varchar(64),
  ADD CONSTRAINT orders_checkout_cart_version_valid
    CHECK (checkout_cart_version ~ '^[0-9a-f]{64}$');
