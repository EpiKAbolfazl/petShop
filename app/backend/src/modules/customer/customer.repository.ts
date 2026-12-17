import type {
  AuthUser,
  CustomerAddress,
  CustomerAddressInput,
  CustomerProfileUpdate,
  FavoriteState,
} from '@petshop/contracts';
import type { Pool } from 'pg';
import {
  queryDatabase,
  withTransaction,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import {
  pageOffset,
  type PageQuery,
  type PageResult,
} from '../../shared/http/pagination.ts';
import { publicCategories } from '../catalog/catalog.repository.ts';

const profileFields =
  'id, username, email, mobile, role, mobile_verified_at IS NOT NULL AS "isMobileVerified"';
const activeCustomer =
  "status = 'active' AND role = 'customer' AND mobile_verified_at IS NOT NULL";
const ownedAddress = 'user_id = $1 AND deleted_at IS NULL';
const addressFields = `
  id, recipient_name AS "recipientName", mobile, province, city,
  postal_address AS "postalAddress", postal_code AS "postalCode", label,
  is_default AS "isDefault"
`;
const addressOrder = 'is_default DESC, created_at DESC, id';
const addressValues = (input: CustomerAddressInput) => [
  input.recipientName,
  input.mobile,
  input.province,
  input.city,
  input.postalAddress,
  input.postalCode,
  input.label ?? null,
];

export class CustomerRepository {
  private readonly pool: Pool;

  constructor(pool: Pool) {
    this.pool = pool;
  }

  transaction<T>(operation: (client: DatabaseClient) => Promise<T>) {
    return withTransaction(this.pool, operation);
  }

  async getProfile(userId: string) {
    const { rows } = await queryDatabase<AuthUser>(
      this.pool,
      `SELECT ${profileFields} FROM users WHERE id = $1 AND ${activeCustomer}`,
      [userId],
    );
    return rows[0] ?? null;
  }

  async updateProfile(userId: string, input: CustomerProfileUpdate) {
    const { rows } = await queryDatabase<AuthUser>(
      this.pool,
      `UPDATE users SET username = CASE WHEN $2 THEN $3 ELSE username END,
                        email = CASE WHEN $4 THEN $5 ELSE email END
       WHERE id = $1 AND ${activeCustomer}
       RETURNING ${profileFields}`,
      [
        userId,
        input.username !== undefined,
        input.username ?? null,
        input.email !== undefined,
        input.email ?? null,
      ],
    );
    return rows[0] ?? null;
  }

  async lockCustomer(client: DatabaseClient, userId: string) {
    const { rows } = await queryDatabase(
      client,
      `SELECT id FROM users WHERE id = $1 AND ${activeCustomer} FOR UPDATE`,
      [userId],
    );
    return rows.length > 0;
  }

  async listAddresses(userId: string, query: PageQuery) {
    const { rows } = await queryDatabase<PageResult<CustomerAddress>>(
      this.pool,
      `WITH owned AS (
         SELECT ${addressFields}, is_default, created_at FROM addresses WHERE ${ownedAddress}
       ), page AS (
         SELECT * FROM owned ORDER BY ${addressOrder} LIMIT $2 OFFSET $3
       )
       SELECT (SELECT count(*)::float8 FROM owned) AS "totalItems",
              COALESCE(jsonb_agg(to_jsonb(page) - ARRAY['created_at', 'is_default'] ORDER BY ${addressOrder}), '[]') AS items
       FROM page`,
      [userId, query.pageSize, pageOffset(query)],
    );
    return rows[0]!;
  }

  async getAddress(
    userId: string,
    addressId: string,
    client: DatabaseClient = this.pool,
  ) {
    const { rows } = await queryDatabase<CustomerAddress>(
      client,
      `SELECT ${addressFields} FROM addresses WHERE ${ownedAddress} AND id = $2`,
      [userId, addressId],
    );
    return rows[0] ?? null;
  }

  async hasDefaultAddress(client: DatabaseClient, userId: string) {
    const { rows } = await queryDatabase(
      client,
      `SELECT id FROM addresses WHERE ${ownedAddress} AND is_default`,
      [userId],
    );
    return rows.length > 0;
  }

  async clearDefaultAddress(client: DatabaseClient, userId: string) {
    await queryDatabase(
      client,
      `UPDATE addresses SET is_default = false WHERE ${ownedAddress} AND is_default`,
      [userId],
    );
  }

  async createAddress(
    client: DatabaseClient,
    userId: string,
    input: CustomerAddressInput,
    isDefault: boolean,
  ) {
    const { rows } = await queryDatabase<CustomerAddress>(
      client,
      `INSERT INTO addresses (user_id, recipient_name, mobile, province, city, postal_address, postal_code, label, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${addressFields}`,
      [userId, ...addressValues(input), isDefault],
    );
    return rows[0]!;
  }

  async updateAddress(
    client: DatabaseClient,
    userId: string,
    addressId: string,
    input: CustomerAddressInput,
    isDefault: boolean,
  ) {
    const { rows } = await queryDatabase<CustomerAddress>(
      client,
      `UPDATE addresses SET recipient_name = $3, mobile = $4, province = $5, city = $6,
                            postal_address = $7, postal_code = $8, label = $9, is_default = $10
       WHERE ${ownedAddress} AND id = $2 RETURNING ${addressFields}`,
      [userId, addressId, ...addressValues(input), isDefault],
    );
    return rows[0]!;
  }

  async markDefaultAddress(
    client: DatabaseClient,
    userId: string,
    addressId: string,
  ) {
    const { rows } = await queryDatabase<CustomerAddress>(
      client,
      `UPDATE addresses SET is_default = true WHERE ${ownedAddress} AND id = $2 RETURNING ${addressFields}`,
      [userId, addressId],
    );
    return rows[0]!;
  }

  async deleteAddress(
    client: DatabaseClient,
    userId: string,
    addressId: string,
  ) {
    await queryDatabase(
      client,
      `UPDATE addresses SET deleted_at = now(), is_default = false WHERE ${ownedAddress} AND id = $2`,
      [userId, addressId],
    );
  }

  async promoteRemainingAddress(client: DatabaseClient, userId: string) {
    await queryDatabase(
      client,
      `UPDATE addresses SET is_default = true WHERE id = (
         SELECT id FROM addresses WHERE ${ownedAddress} ORDER BY created_at DESC, id LIMIT 1
       )`,
      [userId],
    );
  }

  async getFavorite(userId: string, productId: string) {
    const { rows } = await queryDatabase<FavoriteState>(
      this.pool,
      'SELECT EXISTS (SELECT 1 FROM favorites WHERE user_id = $1 AND product_id = $2) AS "isFavorite"',
      [userId, productId],
    );
    return rows[0]!;
  }

  async addFavorite(userId: string, productId: string) {
    const { rows } = await queryDatabase<{ found: boolean }>(
      this.pool,
      `${publicCategories}, eligible AS (
         SELECT product.id FROM products product JOIN public_categories category ON category.id = product.category_id
         WHERE product.id = $2 AND product.is_active AND product.deleted_at IS NULL
       ), saved AS (
         INSERT INTO favorites (user_id, product_id) SELECT $1, id FROM eligible
         ON CONFLICT (user_id, product_id) DO NOTHING
       )
       SELECT EXISTS (SELECT 1 FROM eligible) AS found`,
      [userId, productId],
    );
    return rows[0]!.found;
  }

  async removeFavorite(userId: string, productId: string) {
    await queryDatabase(
      this.pool,
      'DELETE FROM favorites WHERE user_id = $1 AND product_id = $2',
      [userId, productId],
    );
  }
}
