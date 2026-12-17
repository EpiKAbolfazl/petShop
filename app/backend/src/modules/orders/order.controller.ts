import type { CheckoutRequest } from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendPage, type PageQuery } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { OrderService } from './order.service.ts';

export class OrderController {
  private readonly service: OrderService;

  constructor(service: OrderService) {
    this.service = service;
  }

  list = async (request: Request, response: Response) => {
    const query = response.locals.validated.query as PageQuery;
    sendPage(
      response,
      query,
      await this.service.list(request.authenticatedUser!.id, query),
    );
  };

  get = async (request: Request, response: Response) => {
    const { orderId } = response.locals.validated.params as { orderId: string };
    sendSuccess(
      response,
      await this.service.details(request.authenticatedUser!.id, orderId),
    );
  };

  checkout = async (request: Request, response: Response) => {
    const body = response.locals.validated.body as CheckoutRequest;
    const result = await this.service.checkout(
      request.authenticatedUser!.id,
      response.locals.checkoutKey,
      body,
      response.locals.requestId,
    );
    sendSuccess(response, result.order, result.isNew ? 201 : 200);
  };

  cancel = async (request: Request, response: Response) => {
    const { orderId } = response.locals.validated.params as { orderId: string };
    sendSuccess(
      response,
      await this.service.cancel(
        request.authenticatedUser!.id,
        orderId,
        response.locals.requestId,
      ),
    );
  };
}
