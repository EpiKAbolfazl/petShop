import { randomUUID } from 'node:crypto';
import type {
  CustomerAddress,
  OrderDetails,
  OrderStatus,
  OrderSummary,
} from '@petshop/contracts';
import type { Pool } from 'pg';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import { pageOffset, type PageQuery } from '../../shared/http/pagination.ts';

type StoredOrderDetails = Omit<OrderDetails, 'canCancel'>;

const summaryFields = `
  id, order_number AS "orderNumber", status,
  created_at AS "createdAt", total_amount::text AS "totalToman"`;

export class OrderRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  async list(userId: string, page: PageQuery) {
    const [orders, count] = await Promise.all([
      queryDatabase<OrderSummary>(
        this.pool,
        `SELECT ${summaryFields} FROM orders WHERE customer_id = $1
         ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
        [userId, page.pageSize, pageOffset(page)],
      ),
      queryDatabase<{ total: string }>(
        this.pool,
        'SELECT count(*)::text AS total FROM orders WHERE customer_id = $1',
        [userId],
      ),
    ]);
    return { items: orders.rows, totalItems: Number(count.rows[0]!.total) };
  }

  async getDetails(
    userId: string,
    orderId: string,
    client: DatabaseClient = this.pool,
  ) {
    const { rows } = await queryDatabase<StoredOrderDetails>(
      client,
      `SELECT ${summaryFields},
         subtotal_amount::text AS "subtotalToman",
         delivery_amount::text AS "deliveryToman",
         discount_amount::text AS "discountToman",
         jsonb_build_object(
           'recipientName', delivery_recipient_name, 'mobile', delivery_mobile,
           'province', delivery_province, 'city', delivery_city,
           'postalAddress', delivery_postal_address, 'postalCode', delivery_postal_code,
           'label', delivery_label
         ) AS address,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'productId', product_id, 'title', product_title, 'slug', product_slug,
             'quantity', quantity, 'unitPriceToman', unit_price_amount::text,
             'lineTotalToman', line_total_amount::text
           ) ORDER BY created_at, product_id) FROM order_items WHERE order_id = orders.id
         ), '[]'::jsonb) AS items,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
             'id', id, 'previousStatus', previous_status, 'status', next_status, 'createdAt', created_at
           ) ORDER BY created_at, id) FROM order_status_history WHERE order_id = orders.id
         ), '[]'::jsonb) AS history
       FROM orders WHERE customer_id = $1 AND id = $2`,
      [userId, orderId],
    );
    return rows[0];
  }

  async findCheckout(client: DatabaseClient, userId: string, key: string) {
    const { rows } = await queryDatabase<{
      id: string;
      addressId: string;
      cartVersion: string | null;
    }>(
      client,
      `SELECT id, source_address_id AS "addressId", checkout_cart_version AS "cartVersion"
       FROM orders WHERE customer_id = $1 AND idempotency_key = $2`,
      [userId, key],
    );
    return rows[0];
  }

  async lockAddress(client: DatabaseClient, userId: string, addressId: string) {
    const { rows } = await queryDatabase<CustomerAddress>(
      client,
      `SELECT id, recipient_name AS "recipientName", mobile, province, city,
         postal_address AS "postalAddress", postal_code AS "postalCode", label, is_default AS "isDefault"
       FROM addresses WHERE user_id = $1 AND id = $2 AND deleted_at IS NULL
       FOR SHARE`,
      [userId, addressId],
    );
    return rows[0];
  }

  async createOrder(
    client: DatabaseClient,
    userId: string,
    address: CustomerAddress,
    key: string,
    cartVersion: string,
    subtotal: string,
  ) {
    const id = randomUUID();
    await queryDatabase(
      client,
      `INSERT INTO orders (
         id, order_number, customer_id, source_address_id, idempotency_key, checkout_cart_version,
         subtotal_amount, total_amount, delivery_recipient_name, delivery_mobile, delivery_province,
         delivery_city, delivery_postal_address, delivery_postal_code, delivery_label
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        id,
        'PS-' + id.replaceAll('-', '').toUpperCase(),
        userId,
        address.id,
        key,
        cartVersion,
        subtotal,
        address.recipientName,
        address.mobile,
        address.province,
        address.city,
        address.postalAddress,
        address.postalCode,
        address.label,
      ],
    );
    return id;
  }

  async snapshotItems(client: DatabaseClient, userId: string, orderId: string) {
    await queryDatabase(
      client,
      `INSERT INTO order_items (
         order_id, product_id, product_title, product_slug, product_image_key,
         unit_price_amount, quantity, line_total_amount
       )
       SELECT $2, product.id, product.title, product.slug, image.storage_key,
         product.price_amount, item.quantity, product.price_amount * item.quantity
       FROM carts cart
       JOIN cart_items item ON item.cart_id = cart.id
       JOIN products product ON product.id = item.product_id
       LEFT JOIN LATERAL (
         SELECT storage_key FROM product_images WHERE product_id = product.id
         ORDER BY is_primary DESC, sort_order, id LIMIT 1
       ) image ON true
       WHERE cart.user_id = $1 AND cart.status = 'active'`,
      [userId, orderId],
    );
  }

  async reduceStock(client: DatabaseClient, orderId: string) {
    const { rowCount } = await queryDatabase(
      client,
      `UPDATE products product SET stock_quantity = product.stock_quantity - item.quantity, updated_at = now()
       FROM order_items item WHERE item.order_id = $1 AND item.product_id = product.id
         AND product.stock_quantity >= item.quantity`,
      [orderId],
    );
    return rowCount;
  }

  async lockOwnedOrder(
    client: DatabaseClient,
    userId: string,
    orderId: string,
  ) {
    const { rows } = await queryDatabase<{ status: OrderStatus }>(
      client,
      'SELECT status FROM orders WHERE customer_id = $1 AND id = $2 FOR NO KEY UPDATE',
      [userId, orderId],
    );
    return rows[0];
  }

  async orderedProductIds(client: DatabaseClient, orderId: string) {
    const { rows } = await queryDatabase<{ productId: string }>(
      client,
      'SELECT product_id AS "productId" FROM order_items WHERE order_id = $1',
      [orderId],
    );
    return rows.map(({ productId }) => productId);
  }

  async restoreStock(client: DatabaseClient, orderId: string) {
    const { rowCount } = await queryDatabase(
      client,
      `UPDATE products product SET stock_quantity = product.stock_quantity + item.quantity, updated_at = now()
       FROM order_items item WHERE item.order_id = $1 AND item.product_id = product.id
         AND product.stock_quantity <= 2147483647 - item.quantity`,
      [orderId],
    );
    return rowCount;
  }

  async cancel(client: DatabaseClient, orderId: string) {
    await queryDatabase(
      client,
      "UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1",
      [orderId],
    );
  }

  async recordStatus(
    client: DatabaseClient,
    orderId: string,
    userId: string,
    previous: OrderStatus | null,
    next: OrderStatus,
    reason: string | null = null,
  ) {
    await queryDatabase(
      client,
      `INSERT INTO order_status_history (order_id, actor_user_id, previous_status, next_status, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [orderId, userId, previous, next, reason],
    );
  }

  async audit(
    client: DatabaseClient,
    orderId: string,
    userId: string,
    requestId: string,
    action: 'order.created' | 'order.cancelled',
  ) {
    await queryDatabase(
      client,
      `INSERT INTO audit_logs (actor_user_id, action, resource_type, resource_id, request_id)
       VALUES ($1, $2, 'order', $3, $4)`,
      [userId, action, orderId, requestId],
    );
  }
}
