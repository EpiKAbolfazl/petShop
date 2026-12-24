import { createHash } from 'node:crypto';
import type { AdminProductImage, AdminProductImages } from '@petshop/contracts';
import type { Pool } from 'pg';
import { withTransaction } from '../../../shared/database/database.ts';
import { ApplicationError } from '../../../shared/errors/application.error.ts';
import type { Logger } from '../../../shared/logging/logger.ts';
import {
  MAX_PRODUCT_IMAGES,
  type ProductMediaStorage,
  type ValidatedImage,
} from '../../../shared/storage/product-media.ts';
import {
  insertAdminAudit,
  type AdminAuditContext,
} from '../admin-audit.repository.ts';
import { AdminProductRepository } from './admin-product.repository.ts';
import { AdminProductImageRepository } from './admin-product-image.repository.ts';

function imageState(images: AdminProductImage[]): AdminProductImages {
  return {
    images,
    revision: createHash('sha256').update(JSON.stringify(images)).digest('hex'),
  };
}

export class AdminProductImageService {
  private readonly pool: Pool;
  private readonly storage: ProductMediaStorage;
  private readonly logger: Logger;

  constructor(pool: Pool, storage: ProductMediaStorage, logger: Logger) {
    this.pool = pool;
    this.storage = storage;
    this.logger = logger;
  }

  async get(id: string) {
    const product = await new AdminProductRepository(this.pool).find(id);
    if (!product)
      throw new ApplicationError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found.',
      );
    return imageState(
      await new AdminProductImageRepository(this.pool).list(id),
    );
  }

  async upload(
    id: string,
    revision: string,
    image: ValidatedImage,
    altText: string,
    context: AdminAuditContext,
  ) {
    let storageKey: string | undefined;
    try {
      return await this.mutate(
        id,
        revision,
        context,
        'uploaded',
        async (repository, images) => {
          if (images.length >= MAX_PRODUCT_IMAGES)
            throw new ApplicationError(
              409,
              'IMAGE_LIMIT_REACHED',
              'A product can have at most eight images.',
            );
          storageKey = await this.storage.save(image);
          await repository.order(
            id,
            images,
            images.map((item) => item.id),
          );
          await repository.insert(id, storageKey, altText, images.length);
        },
      );
    } catch (error) {
      if (storageKey) await this.cleanup(storageKey, context);
      throw error;
    }
  }

  reorder(
    id: string,
    revision: string,
    ids: string[],
    context: AdminAuditContext,
  ) {
    return this.mutate(
      id,
      revision,
      context,
      'reordered',
      async (repository, images) => {
        if (
          ids.length !== images.length ||
          new Set(ids).size !== ids.length ||
          images.some((image) => !ids.includes(image.id))
        ) {
          throw new ApplicationError(
            400,
            'INVALID_IMAGE_ORDER',
            'Image order must include every image of this product exactly once.',
          );
        }
        await repository.order(id, images, ids);
      },
    );
  }

  async remove(
    id: string,
    revision: string,
    imageId: string,
    context: AdminAuditContext,
  ) {
    let storageKey: string | undefined;
    const result = await this.mutate(
      id,
      revision,
      context,
      'removed',
      async (repository, images) => {
        const image = images.find((item) => item.id === imageId);
        if (!image)
          throw new ApplicationError(
            404,
            'IMAGE_NOT_FOUND',
            'Product image was not found.',
          );
        storageKey = image.storageKey;
        await repository.remove(id, imageId);
        const remaining = images.filter((item) => item.id !== imageId);
        await repository.order(
          id,
          remaining,
          remaining.map((item) => item.id),
        );
      },
    );
    if (storageKey) await this.cleanup(storageKey, context);
    return result;
  }

  async read(storageKey: string) {
    if (
      !(await new AdminProductImageRepository(this.pool).isReferenced(
        storageKey,
      ))
    )
      return null;
    return this.storage.read(storageKey);
  }

  private async cleanup(storageKey: string, context: AdminAuditContext) {
    try {
      // A failed COMMIT can be ambiguous; never delete a referenced file.
      if (
        !(await new AdminProductImageRepository(this.pool).isReferenced(
          storageKey,
        ))
      )
        await this.storage.remove(storageKey);
    } catch {
      this.logger.warn(
        { requestId: context.requestId },
        'Product media cleanup could not be completed.',
      );
    }
  }

  private mutate(
    id: string,
    revision: string,
    context: AdminAuditContext,
    action: 'uploaded' | 'reordered' | 'removed',
    write: (
      repository: AdminProductImageRepository,
      images: AdminProductImage[],
    ) => Promise<void>,
  ) {
    return withTransaction(this.pool, async (client) => {
      // The product row serializes all gallery changes, including the count check.
      if (!(await new AdminProductRepository(client).find(id, true)))
        throw new ApplicationError(
          404,
          'PRODUCT_NOT_FOUND',
          'Product was not found.',
        );
      const repository = new AdminProductImageRepository(client);
      const previous = imageState(await repository.list(id));
      if (previous.revision !== revision)
        throw new ApplicationError(
          409,
          'PRODUCT_IMAGES_CHANGED',
          'The product images changed after they were loaded.',
        );
      await write(repository, previous.images);
      const next = imageState(await repository.list(id));
      if (previous.revision !== next.revision)
        await insertAdminAudit(client, context, {
          action: `product.image.${action}`,
          resourceType: 'product',
          resourceId: id,
          metadata: {
            from: previous.images.map((image) => image.id),
            to: next.images.map((image) => image.id),
          },
        });
      return next;
    });
  }
}
