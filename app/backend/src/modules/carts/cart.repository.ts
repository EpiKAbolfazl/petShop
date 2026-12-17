import type { CartItem } from '@petshop/contracts';
import type { Pool } from 'pg';
import {
  queryDatabase,
  withTransaction,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import { publicCategories } from '../catalog/catalog.repository.ts';

export interface CartProduct {
  productId: string;
  title: string;
  slug: string;
  unitPriceToman: string;
  availableQuantity: number;
  isAvailable: boolean;
}

export type StoredCartItem = Omit<CartItem, 'lineTotalToman'>;

const productFields = `
  product.id AS "productId", product.slug, product.title,
  product.price_amount::text AS "unitPriceToman",
  (product.is_active AND product.deleted_at IS NULL AND category.id IS NOT NULL)
    AS "isAvailable",
  CASE WHEN product.is_active AND product.deleted_at IS NULL AND category.id IS NOT NULL
    THEN product.stock_quantity ELSE 0 END AS "availableQuantity"`;

export class CartRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  transaction<T>(operation: (client: DatabaseClient) => Promise<T>) {
    return withTransaction(this.pool, operation);
  }

  // Serializes cart mutations and checkout for the same account, even before a cart exists.
  async lockCustomer(client: DatabaseClient, userId: string) {
    const { rows } = await queryDatabase(
      client,
      `SELECT id FROM users WHERE id = $1 AND role = 'customer' AND status = 'active'
       AND mobile_verified_at IS NOT NULL FOR NO KEY UPDATE`,
      [userId],
    );
    return rows.length > 0;
  }

  async listItems(userId: string, client: DatabaseClient = this.pool) {
    const { rows } = await queryDatabase<StoredCartItem>(
      client,
      `${publicCategories}
       SELECT ${productFields}, item.quantity
       FROM carts cart
       JOIN cart_items item ON item.cart_id = cart.id
       JOIN products product ON product.id = item.product_id
       LEFT JOIN public_categories category ON category.id = product.category_id
       WHERE cart.user_id = $1 AND cart.status = 'active'
       ORDER BY item.created_at, item.product_id`,
      [userId],
    );
    return rows;
  }

  async getProduct(client: DatabaseClient, productId: string) {
    const { rows } = await queryDatabase<CartProduct>(
      client,
      `${publicCategories}
       SELECT ${productFields}
       FROM products product
       LEFT JOIN public_categories category ON category.id = product.category_id
       WHERE product.id = $1`,
      [productId],
    );
    return rows[0];
  }

  async lockProducts(client: DatabaseClient, productIds: string[]) {
    await queryDatabase(
      client,
      'SELECT id FROM products WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE',
      [productIds],
    );
  }

  async getOrCreateActiveCart(client: DatabaseClient, userId: string) {
    const { rows } = await queryDatabase<{ id: string }>(
      client,
      `INSERT INTO carts (user_id) VALUES ($1)
       ON CONFLICT (user_id) WHERE status = 'active' DO UPDATE SET updated_at = now()
       RETURNING id`,
      [userId],
    );
    return rows[0]!.id;
  }

  async setQuantity(
    client: DatabaseClient,
    cartId: string,
    productId: string,
    quantity: number,
  ) {
    await queryDatabase(
      client,
      `INSERT INTO cart_items(cart_id, product_id, quantity) VALUES ($1, $2, $3)
       ON CONFLICT (cart_id, product_id)
       DO UPDATE SET quantity = excluded.quantity, updated_at = now()`,
      [cartId, productId, quantity],
    );
  }

  async removeItems(
    client: DatabaseClient,
    userId: string,
    productId?: string,
  ) {
    await queryDatabase(
      client,
      `DELETE FROM cart_items item USING carts cart
       WHERE item.cart_id = cart.id AND cart.user_id = $1 AND cart.status = 'active'
         AND ($2::uuid IS NULL OR item.product_id = $2)`,
      [userId, productId ?? null],
    );
  }

  async convert(client: DatabaseClient, userId: string) {
    await this.removeItems(client, userId);
    await queryDatabase(
      client,
      `UPDATE carts SET status = 'converted', converted_at = now(), updated_at = now()
       WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
  }
}
