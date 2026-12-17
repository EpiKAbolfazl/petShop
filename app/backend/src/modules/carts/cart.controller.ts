import type { CartAddRequest, CartQuantityRequest } from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendSuccess } from '../../shared/http/response.ts';
import type { CartService } from './cart.service.ts';

export class CartController {
  private readonly service: CartService;

  constructor(service: CartService) {
    this.service = service;
  }

  get = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.get(request.authenticatedUser!.id),
    );
  };

  add = async (request: Request, response: Response) => {
    const { productId, quantity } = response.locals.validated
      .body as CartAddRequest;
    sendSuccess(
      response,
      await this.service.changeQuantity(
        request.authenticatedUser!.id,
        productId,
        quantity,
        'add',
      ),
    );
  };

  update = async (request: Request, response: Response) => {
    const { productId } = response.locals.validated.params as {
      productId: string;
    };
    const { quantity } = response.locals.validated.body as CartQuantityRequest;
    sendSuccess(
      response,
      await this.service.changeQuantity(
        request.authenticatedUser!.id,
        productId,
        quantity,
        'set',
      ),
    );
  };

  remove = async (request: Request, response: Response) => {
    const { productId } = response.locals.validated.params as {
      productId: string;
    };
    sendSuccess(
      response,
      await this.service.remove(request.authenticatedUser!.id, productId),
    );
  };

  clear = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.remove(request.authenticatedUser!.id),
    );
  };
}
