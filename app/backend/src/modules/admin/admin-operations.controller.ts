import type { Request, Response } from 'express';
import type {
  AdminCategoryInput,
  AdminCategoryUpdate,
  AdminCategory,
  AdminCustomerUpdate,
  AdminOrderUpdate,
} from '@petshop/contracts';
import { sendPage, type PageQuery } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { AdminOperationsService } from './admin-operations.service.ts';
import type {
  CategoryQuery,
  CustomerQuery,
  OrderQuery,
  AuditQuery,
} from './admin-operations.validation.ts';

const context = (request: Request, response: Response) => ({
  actorUserId: request.authenticatedUser!.id,
  requestId: response.locals.requestId as string,
});
const id = (response: Response) =>
  (response.locals.validated.params as { id: string }).id;
export class AdminOperationsController {
  private readonly service: AdminOperationsService;
  constructor(service: AdminOperationsService) {
    this.service = service;
  }
  categories = async (_: Request, res: Response) => {
    const query = res.locals.validated.query as CategoryQuery;
    sendPage(res, query, await this.service.categories(query));
  };
  categoryProducts = async (_: Request, res: Response) => {
    const query = res.locals.validated.query as PageQuery;
    sendPage(res, query, await this.service.categoryProducts(id(res), query));
  };
  createCategory = async (req: Request, res: Response) => {
    sendSuccess(
      res,
      await this.service.createCategory(
        res.locals.validated.body as AdminCategoryInput,
        context(req, res),
      ),
      201,
    );
  };
  updateCategory = async (req: Request, res: Response) => {
    sendSuccess(
      res,
      await this.service.updateCategory(
        id(res),
        res.locals.validated.body as AdminCategoryUpdate,
        context(req, res),
      ),
    );
  };
  categoryStatus = async (req: Request, res: Response) => {
    const body = res.locals.validated.body as {
      status: AdminCategory['status'];
      revision: string;
    };
    sendSuccess(
      res,
      await this.service.categoryStatus(
        id(res),
        body.status,
        body.revision,
        context(req, res),
      ),
    );
  };
  customers = async (_: Request, res: Response) => {
    const query = res.locals.validated.query as CustomerQuery;
    sendPage(res, query, await this.service.customers(query));
  };
  customerStatus = async (req: Request, res: Response) => {
    sendSuccess(
      res,
      await this.service.customerStatus(
        id(res),
        res.locals.validated.body as AdminCustomerUpdate,
        context(req, res),
      ),
    );
  };
  orders = async (_: Request, res: Response) => {
    const query = res.locals.validated.query as OrderQuery;
    sendPage(res, query, await this.service.orders(query));
  };
  order = async (_: Request, res: Response) => {
    sendSuccess(res, await this.service.order(id(res)));
  };
  orderStatus = async (req: Request, res: Response) => {
    sendSuccess(
      res,
      await this.service.orderStatus(
        id(res),
        res.locals.validated.body as AdminOrderUpdate,
        context(req, res),
      ),
    );
  };
  auditLogs = async (_: Request, res: Response) => {
    const query = res.locals.validated.query as AuditQuery;
    sendPage(res, query, await this.service.auditLogs(query));
  };
}
