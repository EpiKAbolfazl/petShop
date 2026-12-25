import type {
  AdminProduct,
  AdminProductDelete,
  AdminProductInput,
  AdminProductUpdate,
  AdminProductVisibility,
} from '@petshop/contracts';
import type { Pool } from 'pg';
import { withTransaction } from '../../../shared/database/database.ts';
import { ApplicationError } from '../../../shared/errors/application.error.ts';
import {
  insertAdminAudit,
  type AdminAuditContext,
} from '../admin-audit.repository.ts';
import { lockCatalogAdministration } from '../admin-operations.repository.ts';
import { AdminProductRepository } from './admin-product.repository.ts';
import type { AdminProductsQuery } from './admin-product.validation.ts';

function auditValues(product: AdminProduct) {
  return {
    priceToman: product.priceToman,
    stockQuantity: product.stockQuantity,
    categoryId: product.category.id,
    status: product.status,
  };
}

async function requireProduct(
  repository: AdminProductRepository,
  id: string,
  revision?: string,
) {
  const product = await repository.find(id, revision !== undefined);
  if (!product) {
    throw new ApplicationError(
      404,
      'PRODUCT_NOT_FOUND',
      'Product was not found.',
    );
  }
  if (revision !== undefined && product.revision !== revision) {
    throw new ApplicationError(
      409,
      'PRODUCT_CHANGED',
      'The product changed after it was loaded.',
    );
  }
  return product;
}

async function requireCategory(repository: AdminProductRepository, id: string) {
  if (!(await repository.isCategoryAvailable(id))) {
    throw new ApplicationError(
      409,
      'PRODUCT_CATEGORY_UNAVAILABLE',
      'Select a publicly available category.',
    );
  }
}

export class AdminProductService {
  private readonly pool: Pool;
  private readonly repository: AdminProductRepository;

  constructor(pool: Pool) {
    this.pool = pool;
    this.repository = new AdminProductRepository(pool);
  }

  list(query: AdminProductsQuery) {
    return this.repository.list(query);
  }

  get(id: string) {
    return requireProduct(this.repository, id);
  }

  create(input: AdminProductInput, context: AdminAuditContext) {
    return this.mutate('created', context, async (repository) => {
      await requireCategory(repository, input.categoryId);
      return { id: await repository.create(input), previous: null };
    });
  }

  update(id: string, input: AdminProductUpdate, context: AdminAuditContext) {
    return this.mutate('updated', context, async (repository) => {
      const previous = await requireProduct(repository, id, input.revision);
      if (previous.category.id !== input.categoryId)
        await requireCategory(repository, input.categoryId);
      return { id: await repository.update(id, input), previous };
    });
  }

  setVisibility(
    id: string,
    { isActive, revision }: AdminProductVisibility,
    context: AdminAuditContext,
  ) {
    return this.mutate(
      isActive ? 'restored' : 'deactivated',
      context,
      async (repository) => {
        const previous = await requireProduct(repository, id, revision);
        if ((previous.status === 'active') === isActive)
          return { id, previous, isUnchanged: true };
        if (isActive) await requireCategory(repository, previous.category.id);
        return { id: await repository.setVisibility(id, isActive), previous };
      },
    );
  }

  softDelete(
    id: string,
    { revision }: AdminProductDelete,
    context: AdminAuditContext,
  ) {
    return this.mutate('deleted', context, async (repository) => {
      const previous = await requireProduct(repository, id, revision);
      if (previous.status === 'deleted')
        return { id, previous, isUnchanged: true };
      return { id: await repository.softDelete(id), previous };
    });
  }

  private mutate(
    action: 'created' | 'updated' | 'restored' | 'deactivated' | 'deleted',
    context: AdminAuditContext,
    write: (repository: AdminProductRepository) => Promise<{
      id: string | null;
      previous: AdminProduct | null;
      isUnchanged?: boolean;
    }>,
  ) {
    return withTransaction(this.pool, async (client) => {
      await lockCatalogAdministration(client);
      const repository = new AdminProductRepository(client);
      const { id, previous, isUnchanged } = await write(repository);
      if (!id) {
        throw new ApplicationError(
          409,
          'PRODUCT_SLUG_CONFLICT',
          'An active product already uses this slug.',
        );
      }
      if (isUnchanged && previous) return previous;

      const product = await requireProduct(repository, id);
      await insertAdminAudit(client, context, {
        action: `product.${action}`,
        resourceType: 'product',
        resourceId: id,
        metadata: {
          from: previous ? auditValues(previous) : null,
          to: auditValues(product),
        },
      });
      return product;
    });
  }
}
