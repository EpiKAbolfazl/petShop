import type {
  AdminCategoryInput,
  AdminCategoryUpdate,
  AdminCategory,
  AdminCustomerUpdate,
  AdminOrderUpdate,
  OrderStatus,
} from '@petshop/contracts';
import type { Pool } from 'pg';
import {
  withTransaction,
  type DatabaseClient,
} from '../../shared/database/database.ts';
import type { PageQuery } from '../../shared/http/pagination.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import { CartRepository } from '../carts/cart.repository.ts';
import { OrderRepository } from '../orders/order.repository.ts';
import {
  insertAdminAudit,
  type AdminAuditContext,
} from './admin-audit.repository.ts';
import {
  AdminOperationsRepository,
  lockCatalogAdministration,
} from './admin-operations.repository.ts';
import type {
  CategoryQuery,
  CustomerQuery,
  OrderQuery,
  AuditQuery,
} from './admin-operations.validation.ts';

export const adminOrderTransitions: Record<
  OrderStatus,
  readonly OrderStatus[]
> = {
  pending_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: ['return_requested'],
  return_requested: ['returned'],
  cancelled: [],
  returned: [],
};

const conflict = (code: string, message: string) =>
  new ApplicationError(409, code, message);
const missing = () =>
  new ApplicationError(404, 'RESOURCE_NOT_FOUND', 'Resource was not found.');
const exceptional = new Set<OrderStatus>([
  'cancelled',
  'return_requested',
  'returned',
]);

export class AdminOperationsService {
  private readonly repository: AdminOperationsRepository;
  private readonly ordersRepository: OrderRepository;
  private readonly carts: CartRepository;
  private readonly pool: Pool;
  constructor(pool: Pool) {
    this.pool = pool;
    this.repository = new AdminOperationsRepository(pool);
    this.ordersRepository = new OrderRepository(pool);
    this.carts = new CartRepository(pool);
  }
  categories(query: CategoryQuery) {
    return this.repository.categories(query);
  }
  async categoryProducts(id: string, query: PageQuery) {
    if (!(await this.repository.category(id))) throw missing();
    return this.repository.categoryProducts(id, query);
  }
  customers(query: CustomerQuery) {
    return this.repository.customers(query);
  }
  orders(query: OrderQuery) {
    return this.repository.orders(query);
  }
  auditLogs(query: AuditQuery) {
    return this.repository.auditLogs(query);
  }

  private async validateParent(
    repo: AdminOperationsRepository,
    parent: string | null,
    id: string | null,
  ) {
    if (!parent) return;
    if (id && (await repo.parentIsDescendant(id, parent)))
      throw conflict(
        'CATEGORY_CYCLE',
        'The parent would create a category cycle.',
      );
    if (!(await repo.parentAvailable(parent)))
      throw conflict(
        'CATEGORY_PARENT_UNAVAILABLE',
        'Select an available parent category.',
      );
  }
  private async validateSlug(
    repo: AdminOperationsRepository,
    slug: string,
    id: string | null,
  ) {
    if (await repo.categorySlugTaken(slug, id))
      throw conflict(
        'CATEGORY_SLUG_CONFLICT',
        'An active category already uses this slug.',
      );
  }
  createCategory(input: AdminCategoryInput, context: AdminAuditContext) {
    return withTransaction(this.pool, async (client) => {
      await lockCatalogAdministration(client);
      const repo = new AdminOperationsRepository(client);
      await this.validateParent(repo, input.parentId, null);
      await this.validateSlug(repo, input.slug, null);
      const id = await repo.writeCategory(input);
      await insertAdminAudit(client, context, {
        action: 'category.created',
        resourceType: 'category',
        resourceId: id,
        metadata: { parentId: input.parentId, sortOrder: input.sortOrder },
      });
      return (await repo.category(id))!;
    });
  }
  updateCategory(
    id: string,
    input: AdminCategoryUpdate,
    context: AdminAuditContext,
  ) {
    return withTransaction(this.pool, async (client) => {
      await lockCatalogAdministration(client);
      const repo = new AdminOperationsRepository(client);
      const current = await repo.category(id);
      if (!current) throw missing();
      if (current.revision !== input.revision)
        throw conflict('CATEGORY_CHANGED', 'The category changed.');
      if (current.status === 'deleted')
        throw conflict(
          'CATEGORY_DELETED',
          'Restore the category before editing.',
        );
      if (current.parentId !== input.parentId)
        await this.validateParent(repo, input.parentId, id);
      if (current.status === 'active')
        await this.validateSlug(repo, input.slug, id);
      await repo.writeCategory(input, id);
      await insertAdminAudit(client, context, {
        action: 'category.updated',
        resourceType: 'category',
        resourceId: id,
        metadata: {
          from: {
            parentId: current.parentId,
            sortOrder: current.sortOrder,
            slug: current.slug,
          },
          to: {
            parentId: input.parentId,
            sortOrder: input.sortOrder,
            slug: input.slug,
          },
        },
      });
      return (await repo.category(id))!;
    });
  }
  categoryStatus(
    id: string,
    status: AdminCategory['status'],
    revision: string,
    context: AdminAuditContext,
  ) {
    return withTransaction(this.pool, async (client) => {
      await lockCatalogAdministration(client);
      const repo = new AdminOperationsRepository(client);
      const current = await repo.category(id);
      if (!current) throw missing();
      if (current.revision !== revision)
        throw conflict('CATEGORY_CHANGED', 'The category changed.');
      if (current.status === status) return current;
      if (
        status === 'deleted' &&
        (current.activeChildren || current.activeProducts)
      )
        throw conflict(
          'CATEGORY_IN_USE',
          'Reassign or deactivate active descendants and products before deletion.',
        );
      if (current.status === 'deleted' && status === 'inactive')
        throw conflict('CATEGORY_DELETED', 'Restore the category first.');
      if (status === 'active') {
        await this.validateParent(repo, current.parentId, id);
        await this.validateSlug(repo, current.slug, id);
      }
      await repo.setCategoryStatus(id, status);
      await insertAdminAudit(client, context, {
        action:
          'category.' +
          { active: 'restored', inactive: 'deactivated', deleted: 'deleted' }[
            status
          ],
        resourceType: 'category',
        resourceId: id,
        metadata: { from: current.status, to: status },
      });
      return (await repo.category(id))!;
    });
  }
  customerStatus(
    id: string,
    input: AdminCustomerUpdate,
    context: AdminAuditContext,
  ) {
    return withTransaction(this.pool, async (client) => {
      const repo = new AdminOperationsRepository(client);
      const user = await repo.customer(id, true);
      if (!user) throw missing();
      if (user.revision !== input.revision)
        throw conflict('CUSTOMER_CHANGED', 'The customer changed.');
      if (user.status === 'deleted')
        throw conflict(
          'CUSTOMER_DELETED',
          'Deleted accounts cannot be restored.',
        );
      if (user.status === input.status) return user;
      await repo.setCustomerStatus(id, input.status);
      await insertAdminAudit(client, context, {
        action:
          input.status === 'active' ? 'user.reactivated' : 'user.suspended',
        resourceType: 'user',
        resourceId: id,
        metadata: { from: user.status, to: input.status },
      });
      return (await repo.customer(id))!;
    });
  }
  async order(id: string, client?: DatabaseClient) {
    const repo = client
      ? new AdminOperationsRepository(client)
      : this.repository;
    const owner = await repo.orderOwner(id);
    if (!owner) throw missing();
    const details = await this.ordersRepository.getDetails(
      owner.customerId,
      id,
      client,
    );
    if (!details) throw missing();
    return {
      ...details,
      customerId: owner.customerId,
      history: await repo.orderHistory(id),
      canCancel: false,
      allowedTransitions: [...adminOrderTransitions[details.status]],
    };
  }
  orderStatus(id: string, input: AdminOrderUpdate, context: AdminAuditContext) {
    return withTransaction(this.pool, async (client) => {
      const repo = new AdminOperationsRepository(client);
      const order = await repo.orderOwner(id, true);
      if (!order) throw missing();
      if (
        order.status !== input.previousStatus ||
        !adminOrderTransitions[order.status].includes(input.status)
      )
        throw conflict(
          'INVALID_ORDER_TRANSITION',
          'The order status changed or the transition is unavailable.',
        );
      if (exceptional.has(input.status) && !input.reason.trim())
        throw new ApplicationError(
          400,
          'VALIDATION_ERROR',
          'A reason is required.',
          { reason: ['A reason is required.'] },
        );
      if (input.status === 'cancelled' || input.status === 'returned') {
        const ids = await this.ordersRepository.orderedProductIds(client, id);
        await this.carts.lockProducts(client, ids);
        if (
          (await this.ordersRepository.restoreStock(client, id)) !== ids.length
        )
          throw conflict('INVENTORY_LIMIT', 'Inventory cannot be restored.');
      }
      await repo.setOrderStatus(id, input.status);
      await this.ordersRepository.recordStatus(
        client,
        id,
        context.actorUserId,
        order.status,
        input.status,
        input.reason || null,
      );
      await insertAdminAudit(client, context, {
        action: 'order.status_changed',
        resourceType: 'order',
        resourceId: id,
        metadata: { from: order.status, to: input.status },
      });
      return this.order(id, client);
    });
  }
}
