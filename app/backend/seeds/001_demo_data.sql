INSERT INTO users (
  id,
  username,
  email,
  mobile,
  password_hash,
  role,
  mobile_verified_at,
  status,
  created_at,
  updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    'seed_admin',
    'admin@seed.example.invalid',
    '+989999990001',
    'seed-auth-disabled-until-phase-3',
    'admin',
    '2026-01-01T08:00:00Z',
    'active',
    '2026-01-01T08:00:00Z',
    '2026-01-01T08:00:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'seed_customer',
    'customer@seed.example.invalid',
    '+989999990002',
    'seed-auth-disabled-until-phase-3',
    'customer',
    '2026-01-02T08:00:00Z',
    'active',
    '2026-01-02T08:00:00Z',
    '2026-01-02T08:00:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    'seed_unverified',
    NULL,
    '+989999990003',
    'seed-auth-disabled-until-phase-3',
    'customer',
    NULL,
    'active',
    '2026-01-03T08:00:00Z',
    '2026-01-03T08:00:00Z'
  ),
  (
    '00000000-0000-4000-8000-000000000004',
    'seed_suspended',
    NULL,
    '+989999990004',
    'seed-auth-disabled-until-phase-3',
    'customer',
    '2026-01-04T08:00:00Z',
    'suspended',
    '2026-01-04T08:00:00Z',
    '2026-01-04T08:00:00Z'
  );

INSERT INTO otp_codes (
  id,
  user_id,
  purpose,
  code_hash,
  attempt_count,
  max_attempts,
  expires_at,
  consumed_at,
  created_at
)
VALUES (
  '01000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003',
  'mobile_verification',
  'deterministic-expired-seed-otp-hash',
  1,
  5,
  '2026-01-03T08:05:00Z',
  '2026-01-03T08:05:00Z',
  '2026-01-03T08:00:00Z'
);

INSERT INTO refresh_tokens (
  id,
  user_id,
  family_id,
  token_hash,
  expires_at,
  revoked_at,
  created_at
)
VALUES (
  '02000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '02000000-0000-4000-8000-000000000002',
  'deterministic-revoked-seed-refresh-token-hash',
  '2026-02-02T08:00:00Z',
  '2026-01-10T08:00:00Z',
  '2026-01-02T08:00:00Z'
);

INSERT INTO categories (
  id,
  name,
  slug,
  description,
  parent_id,
  sort_order,
  created_at,
  updated_at
)
VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'سگ',
    'dogs',
    'محصولات مورد نیاز سگ‌ها',
    NULL,
    1,
    '2026-01-05T08:00:00Z',
    '2026-01-05T08:00:00Z'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'گربه',
    'cats',
    'محصولات مورد نیاز گربه‌ها',
    NULL,
    2,
    '2026-01-05T08:00:00Z',
    '2026-01-05T08:00:00Z'
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'پرنده',
    'birds',
    'محصولات مورد نیاز پرندگان',
    NULL,
    3,
    '2026-01-05T08:00:00Z',
    '2026-01-05T08:00:00Z'
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'غذای گربه',
    'cat-food',
    'غذای خشک و تر گربه',
    '10000000-0000-4000-8000-000000000002',
    1,
    '2026-01-05T08:00:00Z',
    '2026-01-05T08:00:00Z'
  );

INSERT INTO products (
  id,
  category_id,
  title,
  slug,
  description,
  price_amount,
  stock_quantity,
  is_active,
  is_featured,
  created_at,
  updated_at
)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'غذای خشک گربه بالغ',
    'adult-cat-dry-food',
    'غذای کامل روزانه برای گربه بالغ',
    485000,
    24,
    true,
    true,
    '2026-01-06T08:00:00Z',
    '2026-01-06T08:00:00Z'
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000001',
    'توپ بازی سگ',
    'dog-play-ball',
    'توپ مقاوم و سبک برای بازی روزانه',
    165000,
    12,
    true,
    true,
    '2026-01-07T08:00:00Z',
    '2026-01-07T08:00:00Z'
  ),
  (
    '20000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000003',
    'دانخوری پرنده',
    'bird-feeder',
    'دانخوری قابل شست‌وشو برای قفس',
    98000,
    0,
    true,
    false,
    '2026-01-08T08:00:00Z',
    '2026-01-08T08:00:00Z'
  );

INSERT INTO product_images (
  id,
  product_id,
  storage_key,
  alt_text,
  sort_order,
  is_primary,
  created_at
)
VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'seed/products/adult-cat-dry-food.webp',
    'بسته غذای خشک گربه بالغ',
    0,
    true,
    '2026-01-06T08:00:00Z'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'seed/products/dog-play-ball.webp',
    'توپ بازی سگ',
    0,
    true,
    '2026-01-07T08:00:00Z'
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000003',
    'seed/products/bird-feeder.webp',
    'دانخوری پرنده',
    0,
    true,
    '2026-01-08T08:00:00Z'
  );

INSERT INTO addresses (
  id,
  user_id,
  recipient_name,
  mobile,
  province,
  city,
  postal_address,
  postal_code,
  label,
  is_default,
  created_at,
  updated_at
)
VALUES (
  '40000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  'مشتری آزمایشی',
  '+989999990002',
  'تهران',
  'تهران',
  'نشانی ساختگی ویژه داده‌های نمایشی',
  '0000000000',
  'خانه',
  true,
  '2026-01-09T08:00:00Z',
  '2026-01-09T08:00:00Z'
);

INSERT INTO carts (id, user_id, status, created_at, updated_at)
VALUES (
  '41000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  'active',
  '2026-01-10T08:00:00Z',
  '2026-01-10T08:00:00Z'
);

INSERT INTO cart_items (
  id,
  cart_id,
  product_id,
  quantity,
  created_at,
  updated_at
)
VALUES (
  '42000000-0000-4000-8000-000000000001',
  '41000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  2,
  '2026-01-10T08:00:00Z',
  '2026-01-10T08:00:00Z'
);

INSERT INTO orders (
  id,
  order_number,
  customer_id,
  source_address_id,
  idempotency_key,
  status,
  subtotal_amount,
  delivery_amount,
  discount_amount,
  total_amount,
  delivery_recipient_name,
  delivery_mobile,
  delivery_province,
  delivery_city,
  delivery_postal_address,
  delivery_postal_code,
  delivery_label,
  created_at,
  updated_at
)
VALUES (
  '50000000-0000-4000-8000-000000000001',
  'SEED-1404-0001',
  '00000000-0000-4000-8000-000000000002',
  '40000000-0000-4000-8000-000000000001',
  'seed-order-idempotency-0001',
  'delivered',
  485000,
  45000,
  0,
  530000,
  'مشتری آزمایشی',
  '+989999990002',
  'تهران',
  'تهران',
  'نشانی ساختگی ویژه داده‌های نمایشی',
  '0000000000',
  'خانه',
  '2026-01-11T08:00:00Z',
  '2026-01-15T08:00:00Z'
);

INSERT INTO order_items (
  id,
  order_id,
  product_id,
  product_title,
  product_slug,
  product_image_key,
  unit_price_amount,
  quantity,
  line_total_amount,
  created_at
)
VALUES (
  '60000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'غذای خشک گربه بالغ',
  'adult-cat-dry-food',
  'seed/products/adult-cat-dry-food.webp',
  485000,
  1,
  485000,
  '2026-01-11T08:00:00Z'
);

INSERT INTO order_status_history (
  id,
  order_id,
  actor_user_id,
  previous_status,
  next_status,
  reason,
  created_at
)
VALUES
  (
    '70000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    NULL,
    'pending_confirmation',
    NULL,
    '2026-01-11T08:00:00Z'
  ),
  (
    '70000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'pending_confirmation',
    'confirmed',
    NULL,
    '2026-01-12T08:00:00Z'
  ),
  (
    '70000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'confirmed',
    'processing',
    NULL,
    '2026-01-13T08:00:00Z'
  ),
  (
    '70000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'processing',
    'shipped',
    NULL,
    '2026-01-14T08:00:00Z'
  ),
  (
    '70000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000001',
    'shipped',
    'delivered',
    NULL,
    '2026-01-15T08:00:00Z'
  );

INSERT INTO comments (
  id,
  user_id,
  product_id,
  content,
  status,
  is_verified_purchase,
  moderated_by_user_id,
  moderated_at,
  created_at,
  updated_at
)
VALUES
  (
    '80000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'برای گربه من مناسب بود و بسته‌بندی خوبی داشت.',
    'approved',
    true,
    '00000000-0000-4000-8000-000000000001',
    '2026-01-17T08:00:00Z',
    '2026-01-16T08:00:00Z',
    '2026-01-17T08:00:00Z'
  ),
  (
    '80000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'منتظر بررسی مدیر برای انتشار این دیدگاه هستم.',
    'pending',
    false,
    NULL,
    NULL,
    '2026-01-18T08:00:00Z',
    '2026-01-18T08:00:00Z'
  );

INSERT INTO ratings (
  id,
  user_id,
  product_id,
  score,
  is_verified_purchase,
  created_at,
  updated_at
)
VALUES (
  '81000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',
  5,
  true,
  '2026-01-16T08:00:00Z',
  '2026-01-16T08:00:00Z'
);

INSERT INTO favorites (id, user_id, product_id, created_at)
VALUES (
  '82000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000002',
  '2026-01-19T08:00:00Z'
);

INSERT INTO audit_logs (
  id,
  actor_user_id,
  action,
  resource_type,
  resource_id,
  metadata,
  created_at
)
VALUES (
  '90000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  'comment.approved',
  'comment',
  '80000000-0000-4000-8000-000000000001',
  '{"source":"deterministic_seed"}'::jsonb,
  '2026-01-17T08:00:00Z'
);
