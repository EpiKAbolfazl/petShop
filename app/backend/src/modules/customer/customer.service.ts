import type {
  CustomerAddressInput,
  CustomerProfileUpdate,
} from '@petshop/contracts';
import type { DatabaseClient } from '../../shared/database/database.ts';
import { DatabaseError } from '../../shared/database/database.error.ts';
import { ApplicationError } from '../../shared/errors/application.error.ts';
import type { PageQuery } from '../../shared/http/pagination.ts';
import type { CatalogRepository } from '../catalog/catalog.repository.ts';
import type { CustomerRepository } from './customer.repository.ts';

function addressMissing() {
  return new ApplicationError(
    404,
    'ADDRESS_NOT_FOUND',
    'Address was not found.',
  );
}

export class CustomerService {
  private readonly repository: CustomerRepository;
  private readonly catalog: CatalogRepository;

  constructor(repository: CustomerRepository, catalog: CatalogRepository) {
    this.repository = repository;
    this.catalog = catalog;
  }

  async getProfile(userId: string) {
    return this.requireCustomer(await this.repository.getProfile(userId));
  }

  async updateProfile(userId: string, input: CustomerProfileUpdate) {
    try {
      return this.requireCustomer(
        await this.repository.updateProfile(userId, input),
      );
    } catch (error) {
      if (error instanceof DatabaseError && error.kind === 'constraint') {
        throw new ApplicationError(
          409,
          'IDENTIFIER_CONFLICT',
          'The username or email is already in use.',
        );
      }
      throw error;
    }
  }

  listAddresses(userId: string, query: PageQuery) {
    return this.repository.listAddresses(userId, query);
  }

  async getAddress(userId: string, addressId: string) {
    const address = await this.repository.getAddress(userId, addressId);
    if (!address) throw addressMissing();
    return address;
  }

  createAddress(userId: string, input: CustomerAddressInput) {
    return this.withAddressLock(userId, async (client) => {
      const hasDefault = await this.repository.hasDefaultAddress(
        client,
        userId,
      );
      if (input.isDefault && hasDefault)
        await this.repository.clearDefaultAddress(client, userId);
      return this.repository.createAddress(
        client,
        userId,
        input,
        input.isDefault === true || !hasDefault,
      );
    });
  }

  updateAddress(
    userId: string,
    addressId: string,
    input: CustomerAddressInput,
  ) {
    return this.withAddressLock(userId, async (client) => {
      const current = await this.repository.getAddress(
        userId,
        addressId,
        client,
      );
      if (!current) return null;
      if (input.isDefault && !current.isDefault)
        await this.repository.clearDefaultAddress(client, userId);
      const isDefault =
        input.isDefault === true ||
        current.isDefault ||
        !(await this.repository.hasDefaultAddress(client, userId));
      return this.repository.updateAddress(
        client,
        userId,
        addressId,
        input,
        isDefault,
      );
    });
  }

  makeDefaultAddress(userId: string, addressId: string) {
    return this.withAddressLock(userId, async (client) => {
      const address = await this.repository.getAddress(
        userId,
        addressId,
        client,
      );
      if (!address) return null;
      if (address.isDefault) return address;
      await this.repository.clearDefaultAddress(client, userId);
      return this.repository.markDefaultAddress(client, userId, addressId);
    });
  }

  deleteAddress(userId: string, addressId: string) {
    return this.withAddressLock(userId, async (client) => {
      const address = await this.repository.getAddress(
        userId,
        addressId,
        client,
      );
      if (!address) return null;
      await this.repository.deleteAddress(client, userId, addressId);
      if (
        address.isDefault ||
        !(await this.repository.hasDefaultAddress(client, userId))
      ) {
        await this.repository.promoteRemainingAddress(client, userId);
      }
      return { deleted: true as const };
    });
  }

  listFavorites(userId: string, query: PageQuery) {
    return this.catalog.listFavoriteProducts(userId, query);
  }

  getFavorite(userId: string, productId: string) {
    return this.repository.getFavorite(userId, productId);
  }

  async addFavorite(userId: string, productId: string) {
    if (!(await this.repository.addFavorite(userId, productId))) {
      throw new ApplicationError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found.',
      );
    }
    return { isFavorite: true };
  }

  async removeFavorite(userId: string, productId: string) {
    await this.repository.removeFavorite(userId, productId);
    return { isFavorite: false };
  }

  // Serializes default changes and first-address creation for the same customer.
  private async withAddressLock<T>(
    userId: string,
    change: (client: DatabaseClient) => Promise<T | null>,
  ) {
    const outcome = await this.repository.transaction(async (client) => {
      if (!(await this.repository.lockCustomer(client, userId))) return null;
      return { result: await change(client) };
    });
    const { result } = this.requireCustomer(outcome);
    if (result === null) throw addressMissing();
    return result;
  }

  private requireCustomer<T>(value: T | null): NonNullable<T> {
    if (!value) {
      throw new ApplicationError(
        401,
        'AUTHENTICATION_REQUIRED',
        'Authentication is required.',
      );
    }
    return value;
  }
}
