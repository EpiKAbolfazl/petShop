import { createHash } from 'node:crypto';
import type { Cart } from '@petshop/contracts';
import { MAX_CART_ITEM_QUANTITY } from '../../shared/commerce.ts';
import type { DatabaseClient } from '../../shared/database/database.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import type {
  CartProduct,
  CartRepository,
  StoredCartItem,
} from './cart.repository.ts';

export function summarizeCart(rows: StoredCartItem[]): Cart {
  let subtotal = 0n;
  let itemCount = 0;
  const items = rows.map((row) => {
    const lineTotal = BigInt(row.unitPriceToman) * BigInt(row.quantity);
    subtotal += lineTotal;
    itemCount += row.quantity;
    return { ...row, lineTotalToman: lineTotal.toString() };
  });

  // Include each line rather than only the subtotal so equal-total changes are detected.
  const snapshot = rows
    .map((row) => [row.productId, row.quantity, row.unitPriceToman].join(':'))
    .sort();
  const version = createHash('sha256').update(snapshot.join('|')).digest('hex');
  return {
    items,
    subtotalToman: subtotal.toString(),
    deliveryToman: '0',
    totalToman: subtotal.toString(),
    itemCount,
    maxItemQuantity: MAX_CART_ITEM_QUANTITY,
    version,
  };
}

export function requireAvailableQuantity(
  product: CartProduct,
  quantity: number,
) {
  if (!product.isAvailable) {
    throw new ApplicationError(
      409,
      'PRODUCT_UNAVAILABLE',
      'A product is no longer available.',
      {
        productId: [product.productId],
        availableQuantity: ['0'],
      },
    );
  }
  if (quantity > product.availableQuantity) {
    throw new ApplicationError(
      409,
      'INSUFFICIENT_STOCK',
      'The requested quantity is no longer available.',
      {
        productId: [product.productId],
        availableQuantity: [String(product.availableQuantity)],
      },
    );
  }
}

export async function lockVerifiedCustomer(
  repository: CartRepository,
  client: DatabaseClient,
  userId: string,
) {
  if (!(await repository.lockCustomer(client, userId))) {
    throw new ApplicationError(
      401,
      'AUTHENTICATION_REQUIRED',
      'Authentication is required.',
    );
  }
}

export class CartService {
  private readonly repository: CartRepository;

  constructor(repository: CartRepository) {
    this.repository = repository;
  }

  async get(userId: string) {
    return summarizeCart(await this.repository.listItems(userId));
  }

  changeQuantity(
    userId: string,
    productId: string,
    quantity: number,
    mode: 'add' | 'set',
  ) {
    return this.repository.transaction(async (client) => {
      await lockVerifiedCustomer(this.repository, client, userId);
      await this.repository.lockProducts(client, [productId]);
      const current = (await this.repository.listItems(userId, client)).find(
        (item) => item.productId === productId,
      );
      const product =
        current ??
        (mode === 'add'
          ? await this.repository.getProduct(client, productId)
          : undefined);
      if (!product)
        throw new ApplicationError(
          404,
          'CART_PRODUCT_NOT_FOUND',
          'The product was not found.',
        );
      const next =
        mode === 'add' ? (current?.quantity ?? 0) + quantity : quantity;
      if (next > MAX_CART_ITEM_QUANTITY) {
        throw new ApplicationError(
          409,
          'CART_QUANTITY_LIMIT',
          'The cart quantity limit was reached.',
          {
            maxQuantity: [String(MAX_CART_ITEM_QUANTITY)],
          },
        );
      }
      requireAvailableQuantity(product, next);
      const cartId = await this.repository.getOrCreateActiveCart(
        client,
        userId,
      );
      await this.repository.setQuantity(client, cartId, productId, next);
      return summarizeCart(await this.repository.listItems(userId, client));
    });
  }

  remove(userId: string, productId?: string) {
    return this.repository.transaction(async (client) => {
      await lockVerifiedCustomer(this.repository, client, userId);
      await this.repository.removeItems(client, userId, productId);
      return summarizeCart(await this.repository.listItems(userId, client));
    });
  }
}
