import type {
  AdminAuditLog,
  AdminCategory,
  AdminCategoryInput,
  AdminCategoryProduct,
  AdminCustomer,
  AdminOrderDetails,
  AdminOrderSummary,
  OrderStatus,
} from '@petshop/contracts';
import type { DatabaseClient } from '../../shared/database/database.ts';
import { queryDatabase } from '../../shared/database/database.ts';
import {
  pageOffset,
  type PageQuery,
  type PageResult,
} from '../../shared/http/pagination.ts';
import { publicCategories } from '../catalog/catalog.repository.ts';
import type {
  AuditQuery,
  CategoryQuery,
  CustomerQuery,
  OrderQuery,
} from './admin-operations.validation.ts';

const categoryStatus =
  "CASE WHEN c.deleted_at IS NOT NULL THEN 'deleted' WHEN c.is_active THEN 'active' ELSE 'inactive' END";
const categoryFields = `c.id,c.name,c.slug,COALESCE(c.description,'') AS description,c.parent_id AS "parentId",p.name AS "parentName",c.sort_order AS "sortOrder",${categoryStatus} AS status,extract(epoch FROM c.updated_at)::text AS revision,
 (SELECT count(*)::int FROM products WHERE is_active AND deleted_at IS NULL AND category_id IN (SELECT id FROM subtree WHERE root = c.id)) AS "activeProducts",
 (SELECT count(*)::int FROM categories WHERE is_active AND deleted_at IS NULL AND id IN (SELECT id FROM subtree WHERE root = c.id AND id <> c.id)) AS "activeChildren"`;
const categoryTree = `WITH RECURSIVE subtree(root,id) AS (SELECT id,id FROM categories UNION ALL SELECT s.root,c.id FROM subtree s JOIN categories c ON c.parent_id=s.id)`;
const customerFields = `u.id,u.username,u.mobile,u.email,u.status,(u.mobile_verified_at IS NOT NULL) AS "isVerified",u.created_at AS "createdAt",extract(epoch FROM u.updated_at)::text AS revision,(SELECT count(*)::int FROM orders WHERE customer_id=u.id) AS "orderCount"`;
const orderFields = `o.id,o.order_number AS "orderNumber",o.status,o.created_at AS "createdAt",o.total_amount::text AS "totalToman",o.customer_id AS "customerId",u.username AS "customerName"`;
const contains = (column: string, index: number) =>
  `strpos(lower(COALESCE(${column},'')),lower($${index})) > 0`;
const dateFilter = (column: string, from: number, to: number) =>
  `($${from}::date IS NULL OR ${column} >= ($${from}::date::timestamp AT TIME ZONE 'Asia/Tehran')) AND ($${to}::date IS NULL OR ${column} < (($${to}::date+1)::timestamp AT TIME ZONE 'Asia/Tehran'))`;

// Catalog administration uses the same transaction lock before checking hierarchy or publishing products.
export async function lockCatalogAdministration(client: DatabaseClient) {
  await queryDatabase(client, 'SELECT pg_advisory_xact_lock(117339, 11)');
}

export class AdminOperationsRepository {
  private readonly client: DatabaseClient;
  constructor(client: DatabaseClient) {
    this.client = client;
  }
  private async page<T>(
    source: string,
    values: readonly unknown[],
    query: PageQuery,
    order: string,
    prefix = 'WITH',
  ) {
    const { rows } = await queryDatabase<PageResult<T>>(
      this.client,
      `${prefix} matches AS (${source}), page AS (SELECT * FROM matches ORDER BY ${order} LIMIT $${values.length + 1} OFFSET $${values.length + 2})
       SELECT (SELECT count(*)::float8 FROM matches) AS "totalItems",COALESCE(jsonb_agg(to_jsonb(page) ORDER BY ${order}),'[]') AS items FROM page`,
      [...values, query.pageSize, pageOffset(query)],
    );
    return rows[0]!;
  }
  categories(query: CategoryQuery) {
    return this.page<AdminCategory>(
      `SELECT ${categoryFields} FROM categories c LEFT JOIN categories p ON p.id=c.parent_id WHERE ($1::text IS NULL OR ${categoryStatus}=$1) AND ($2::text IS NULL OR ${contains('c.name', 2)} OR ${contains('c.slug', 2)})`,
      [query.status ?? null, query.q || null],
      query,
      '"sortOrder",name,id',
      categoryTree + ',',
    );
  }
  categoryProducts(id: string, query: PageQuery) {
    return this.page<AdminCategoryProduct>(
      `SELECT p.id,p.title,p.slug FROM products p WHERE p.is_active AND p.deleted_at IS NULL AND p.category_id IN (SELECT id FROM subtree WHERE root = $1)`,
      [id],
      query,
      'title,id',
      categoryTree + ',',
    );
  }
  async category(id: string) {
    return (
      await queryDatabase<AdminCategory>(
        this.client,
        `${categoryTree} SELECT ${categoryFields} FROM categories c LEFT JOIN categories p ON p.id=c.parent_id WHERE c.id=$1`,
        [id],
      )
    ).rows[0];
  }
  async parentAvailable(parent: string) {
    return (
      (
        await queryDatabase(
          this.client,
          `${publicCategories} SELECT id FROM public_categories WHERE id=$1`,
          [parent],
        )
      ).rows.length > 0
    );
  }
  async parentIsDescendant(id: string, parent: string) {
    return (
      (
        await queryDatabase(
          this.client,
          `${categoryTree} SELECT id FROM subtree WHERE root=$1 AND id=$2`,
          [id, parent],
        )
      ).rows.length > 0
    );
  }
  async categorySlugTaken(slug: string, id: string | null) {
    return (
      (
        await queryDatabase(
          this.client,
          'SELECT id FROM categories WHERE lower(slug)=lower($1) AND is_active AND deleted_at IS NULL AND id IS DISTINCT FROM $2::uuid',
          [slug, id],
        )
      ).rows.length > 0
    );
  }
  async writeCategory(input: AdminCategoryInput, id?: string) {
    const values = [
      input.name,
      input.slug,
      input.description,
      input.parentId,
      input.sortOrder,
    ];
    const { rows } = await queryDatabase<{ id: string }>(
      this.client,
      id
        ? 'UPDATE categories SET name=$1,slug=$2,description=$3,parent_id=$4,sort_order=$5 WHERE id=$6 RETURNING id'
        : 'INSERT INTO categories(name,slug,description,parent_id,sort_order) VALUES($1,$2,$3,$4,$5) RETURNING id',
      id ? [...values, id] : values,
    );
    return rows[0]!.id;
  }
  async setCategoryStatus(id: string, status: AdminCategory['status']) {
    await queryDatabase(
      this.client,
      `UPDATE categories SET is_active=$2='active',deleted_at=CASE WHEN $2='deleted' THEN now() ELSE NULL END WHERE id=$1`,
      [id, status],
    );
  }
  customers(query: CustomerQuery) {
    return this.page<AdminCustomer>(
      `SELECT ${customerFields} FROM users u WHERE role='customer' AND ($1::text IS NULL OR u.status::text=$1) AND ($2::text IS NULL OR ${contains('u.username', 2)} OR ${contains('u.mobile', 2)} OR ${contains('u.email', 2)} OR u.id::text=$2)`,
      [query.status ?? null, query.q || null],
      query,
      '"createdAt" DESC,id',
    );
  }
  async customer(id: string, lock = false) {
    return (
      await queryDatabase<AdminCustomer>(
        this.client,
        `SELECT ${customerFields} FROM users u WHERE id=$1 AND role='customer' ${lock ? 'FOR UPDATE OF u' : ''}`,
        [id],
      )
    ).rows[0];
  }
  async setCustomerStatus(id: string, status: 'active' | 'suspended') {
    await queryDatabase(this.client, 'UPDATE users SET status=$2 WHERE id=$1', [
      id,
      status,
    ]);
    if (status === 'suspended')
      await queryDatabase(
        this.client,
        'UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',
        [id],
      );
  }
  orders(query: OrderQuery) {
    return this.page<AdminOrderSummary>(
      `SELECT ${orderFields} FROM orders o JOIN users u ON u.id=o.customer_id WHERE ($1::text IS NULL OR o.status::text=$1) AND ($2::text IS NULL OR ${contains('o.order_number', 2)}) AND ($3::text IS NULL OR ${contains('u.username', 3)} OR ${contains('u.mobile', 3)} OR ${contains('u.email', 3)} OR u.id::text=$3) AND ${dateFilter('o.created_at', 4, 5)}`,
      [
        query.status ?? null,
        query.q || null,
        query.customer || null,
        query.from ?? null,
        query.to ?? null,
      ],
      query,
      '"createdAt" DESC,id',
    );
  }
  async orderOwner(id: string, lock = false) {
    return (
      await queryDatabase<{ customerId: string; status: OrderStatus }>(
        this.client,
        `SELECT customer_id AS "customerId",status FROM orders WHERE id=$1 ${lock ? 'FOR NO KEY UPDATE' : ''}`,
        [id],
      )
    ).rows[0];
  }
  async orderHistory(id: string) {
    return (
      await queryDatabase<AdminOrderDetails['history'][number]>(
        this.client,
        `SELECT id,previous_status AS "previousStatus",next_status AS status,actor_user_id AS "actorId",reason,created_at AS "createdAt" FROM order_status_history WHERE order_id=$1 ORDER BY created_at,id`,
        [id],
      )
    ).rows;
  }
  async setOrderStatus(id: string, status: OrderStatus) {
    await queryDatabase(
      this.client,
      'UPDATE orders SET status=$2 WHERE id=$1',
      [id, status],
    );
  }
  auditLogs(query: AuditQuery) {
    return this.page<AdminAuditLog>(
      `SELECT id,actor_user_id AS "actorId",action,resource_type AS "resourceType",resource_id AS "resourceId",request_id AS "requestId",created_at AS "createdAt" FROM audit_logs WHERE ($1::text IS NULL OR action=$1) AND ($2::uuid IS NULL OR actor_user_id=$2) AND ($3::text IS NULL OR resource_type=$3) AND ($4::uuid IS NULL OR resource_id=$4) AND ${dateFilter('created_at', 5, 6)}`,
      [
        query.action || null,
        query.actor ?? null,
        query.resource || null,
        query.resourceId ?? null,
        query.from ?? null,
        query.to ?? null,
      ],
      query,
      '"createdAt" DESC,id',
    );
  }
}
