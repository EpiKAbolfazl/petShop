import type {
  AdminProductDelete,
  AdminProductInput,
  AdminProductUpdate,
  AdminProductVisibility,
} from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendPage } from '../../../shared/http/pagination.ts';
import { sendSuccess } from '../../../shared/http/response.ts';
import type { AdminProductService } from './admin-product.service.ts';
import type { AdminProductsQuery } from './admin-product.validation.ts';

function productId(response: Response) {
  return (response.locals.validated.params as { productId: string }).productId;
}

function auditContext(request: Request, response: Response) {
  return {
    actorUserId: request.authenticatedUser!.id,
    requestId: response.locals.requestId as string,
  };
}

export class AdminProductController {
  private readonly service: AdminProductService;

  constructor(service: AdminProductService) {
    this.service = service;
  }

  list = async (_request: Request, response: Response) => {
    const query = response.locals.validated.query as AdminProductsQuery;
    sendPage(response, query, await this.service.list(query));
  };

  get = async (_request: Request, response: Response) => {
    sendSuccess(response, await this.service.get(productId(response)));
  };

  create = async (request: Request, response: Response) => {
    const input = response.locals.validated.body as AdminProductInput;
    sendSuccess(
      response,
      await this.service.create(input, auditContext(request, response)),
      201,
    );
  };

  update = async (request: Request, response: Response) => {
    const input = response.locals.validated.body as AdminProductUpdate;
    sendSuccess(
      response,
      await this.service.update(
        productId(response),
        input,
        auditContext(request, response),
      ),
    );
  };

  setVisibility = async (request: Request, response: Response) => {
    const input = response.locals.validated.body as AdminProductVisibility;
    sendSuccess(
      response,
      await this.service.setVisibility(
        productId(response),
        input,
        auditContext(request, response),
      ),
    );
  };

  softDelete = async (request: Request, response: Response) => {
    const input = response.locals.validated.body as AdminProductDelete;
    sendSuccess(
      response,
      await this.service.softDelete(
        productId(response),
        input,
        auditContext(request, response),
      ),
    );
  };
}
