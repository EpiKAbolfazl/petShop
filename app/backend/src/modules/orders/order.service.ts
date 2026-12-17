import type { CheckoutRequest, OrderStatus } from '@petshop/contracts';
import type { DatabaseClient } from '../../shared/database/database.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import type { PageQuery } from '../../shared/http/pagination.ts';
import type { CartRepository } from '../carts/cart.repository.ts';
import {
  lockVerifiedCustomer,
  requireAvailableQuantity,
  summarizeCart,
} from '../carts/cart.service.ts';
import type { OrderRepository } from './order.repository.ts';

const cancellable = new Set<OrderStatus>([
  'pending_confirmation',
  'confirmed',
  'processing',
]);
const maxOrderAmount = 9_223_372_036_854_775_807n;

function orderMissing() {
  return new ApplicationError(
    404,
    'ORDER_NOT_FOUND',
    'The order was not found.',
  );
}

export class OrderService {
  private readonly repository: OrderRepository;
  private readonly carts: CartRepository;

  constructor(repository: OrderRepository, carts: CartRepository) {
    this.repository = repository;
    this.carts = carts;
  }

  list(userId: string, page: PageQuery) {
    return this.repository.list(userId, page);
  }

  async details(userId: string, orderId: string, client?: DatabaseClient) {
    const order = await this.repository.getDetails(userId, orderId, client);
    if (!order) throw orderMissing();
    return { ...order, canCancel: cancellable.has(order.status) };
  }

  checkout(
    userId: string,
    key: string,
    input: CheckoutRequest,
    requestId: string,
  ) {
    return this.carts.transaction(async (client) => {
      await lockVerifiedCustomer(this.carts, client, userId);
      const prior = await this.repository.findCheckout(client, userId, key);
      if (prior) {
        if (
          prior.addressId !== input.addressId ||
          prior.cartVersion !== input.cartVersion
        ) {
          throw new ApplicationError(
            409,
            'IDEMPOTENCY_CONFLICT',
            'This idempotency key is already associated with a different checkout.',
          );
        }
        return {
          order: await this.details(userId, prior.id, client),
          isNew: false,
        };
      }

      const address = await this.repository.lockAddress(
        client,
        userId,
        input.addressId,
      );
      if (!address)
        throw new ApplicationError(
          404,
          'ADDRESS_NOT_FOUND',
          'Address was not found.',
        );
      const currentItems = await this.carts.listItems(userId, client);
      if (currentItems.length === 0)
        throw new ApplicationError(409, 'CART_EMPTY', 'The cart is empty.');
      await this.carts.lockProducts(
        client,
        currentItems.map(({ productId }) => productId),
      );
      const items = await this.carts.listItems(userId, client);
      for (const item of items) requireAvailableQuantity(item, item.quantity);
      const cart = summarizeCart(items);
      if (cart.version !== input.cartVersion) {
        throw new ApplicationError(
          409,
          'CART_CHANGED',
          'The cart or its prices changed before checkout.',
        );
      }
      if (BigInt(cart.subtotalToman) > maxOrderAmount) {
        throw new ApplicationError(
          409,
          'ORDER_TOTAL_TOO_LARGE',
          'The total exceeds the supported order limit.',
        );
      }

      const orderId = await this.repository.createOrder(
        client,
        userId,
        address,
        key,
        cart.version,
        cart.subtotalToman,
      );
      await this.repository.snapshotItems(client, userId, orderId);
      if (
        (await this.repository.reduceStock(client, orderId)) !== items.length
      ) {
        throw new ApplicationError(
          409,
          'CART_CHANGED',
          'Inventory changed before checkout.',
        );
      }
      await this.repository.recordStatus(
        client,
        orderId,
        userId,
        null,
        'pending_confirmation',
      );
      await this.repository.audit(
        client,
        orderId,
        userId,
        requestId,
        'order.created',
      );
      await this.carts.convert(client, userId);
      return {
        order: await this.details(userId, orderId, client),
        isNew: true,
      };
    });
  }

  cancel(userId: string, orderId: string, requestId: string) {
    return this.carts.transaction(async (client) => {
      await lockVerifiedCustomer(this.carts, client, userId);
      const row = await this.repository.lockOwnedOrder(client, userId, orderId);
      if (!row) throw orderMissing();
      if (!cancellable.has(row.status)) {
        throw new ApplicationError(
          409,
          'ORDER_CANCELLATION_UNAVAILABLE',
          'The order cannot be cancelled in its current state.',
        );
      }
      const productIds = await this.repository.orderedProductIds(
        client,
        orderId,
      );
      await this.carts.lockProducts(client, productIds);
      if (
        (await this.repository.restoreStock(client, orderId)) !==
        productIds.length
      ) {
        throw new ApplicationError(
          409,
          'INVENTORY_LIMIT',
          'Inventory cannot be restored for this order.',
        );
      }
      await this.repository.cancel(client, orderId);
      await this.repository.recordStatus(
        client,
        orderId,
        userId,
        row.status,
        'cancelled',
        'Cancelled by customer.',
      );
      await this.repository.audit(
        client,
        orderId,
        userId,
        requestId,
        'order.cancelled',
      );
      return this.details(userId, orderId, client);
    });
  }
}
