import type { AdminProductImage } from '@petshop/contracts';
import {
  queryDatabase,
  type DatabaseClient,
} from '../../../shared/database/database.ts';

export class AdminProductImageRepository {
  private readonly client: DatabaseClient;

  constructor(client: DatabaseClient) {
    this.client = client;
  }

  async list(productId: string) {
    const { rows } = await queryDatabase<AdminProductImage>(
      this.client,
      `SELECT id, storage_key AS "storageKey", alt_text AS "altText", sort_order AS "sortOrder", is_primary AS "isPrimary"
      FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, sort_order`,
      [productId],
    );
    return rows;
  }

  async isReferenced(storageKey: string) {
    const { rows } = await queryDatabase(
      this.client,
      'SELECT 1 FROM product_images WHERE storage_key = $1 LIMIT 1',
      [storageKey],
    );
    return rows.length > 0;
  }

  async insert(
    productId: string,
    storageKey: string,
    altText: string,
    sortOrder: number,
  ) {
    await queryDatabase(
      this.client,
      `INSERT INTO product_images (product_id, storage_key, alt_text, sort_order, is_primary) VALUES ($1, $2, $3, $4, $5)`,
      [productId, storageKey, altText, sortOrder, sortOrder === 0],
    );
  }

  async remove(productId: string, imageId: string) {
    await queryDatabase(
      this.client,
      'DELETE FROM product_images WHERE product_id = $1 AND id = $2',
      [productId, imageId],
    );
  }

  async order(productId: string, current: AdminProductImage[], ids: string[]) {
    // Move to free temporary positions to satisfy both immediate unique constraints.
    const occupied = new Set(current.map((image) => image.sortOrder));
    let position = ids.length;
    for (const id of ids) {
      while (occupied.has(position)) position++;
      await queryDatabase(
        this.client,
        `UPDATE product_images SET sort_order = $3, is_primary = false WHERE product_id = $1 AND id = $2`,
        [productId, id, position++],
      );
    }
    for (const [index, id] of ids.entries()) {
      await queryDatabase(
        this.client,
        `UPDATE product_images SET sort_order = $3, is_primary = $4 WHERE product_id = $1 AND id = $2`,
        [productId, id, index, index === 0],
      );
    }
  }
}
