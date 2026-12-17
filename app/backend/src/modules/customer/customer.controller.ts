import type {
  CustomerAddressInput,
  CustomerProfileUpdate,
} from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendPage, type PageQuery } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { CustomerService } from './customer.service.ts';

function principal(request: Request) {
  return request.authenticatedUser!.id;
}

function addressId(response: Response) {
  return (response.locals.validated.params as { addressId: string }).addressId;
}

function productId(response: Response) {
  return (response.locals.validated.params as { productId: string }).productId;
}

export class CustomerController {
  private readonly service: CustomerService;

  constructor(service: CustomerService) {
    this.service = service;
  }

  getProfile = async (request: Request, response: Response) => {
    sendSuccess(response, await this.service.getProfile(principal(request)));
  };

  updateProfile = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.updateProfile(
        principal(request),
        response.locals.validated.body as CustomerProfileUpdate,
      ),
    );
  };

  listAddresses = async (request: Request, response: Response) => {
    const query = response.locals.validated.query as PageQuery;
    sendPage(
      response,
      query,
      await this.service.listAddresses(principal(request), query),
    );
  };

  getAddress = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.getAddress(principal(request), addressId(response)),
    );
  };

  createAddress = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.createAddress(
        principal(request),
        response.locals.validated.body as CustomerAddressInput,
      ),
      201,
    );
  };

  updateAddress = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.updateAddress(
        principal(request),
        addressId(response),
        response.locals.validated.body as CustomerAddressInput,
      ),
    );
  };

  makeDefaultAddress = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.makeDefaultAddress(
        principal(request),
        addressId(response),
      ),
    );
  };

  deleteAddress = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.deleteAddress(principal(request), addressId(response)),
    );
  };

  listFavorites = async (request: Request, response: Response) => {
    const query = response.locals.validated.query as PageQuery;
    sendPage(
      response,
      query,
      await this.service.listFavorites(principal(request), query),
    );
  };

  getFavorite = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.getFavorite(principal(request), productId(response)),
    );
  };

  addFavorite = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.addFavorite(principal(request), productId(response)),
    );
  };

  removeFavorite = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.removeFavorite(
        principal(request),
        productId(response),
      ),
    );
  };
}
