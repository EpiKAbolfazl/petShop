import type { Request, Response } from 'express';
import { sendPage } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { CatalogService } from './catalog.service.ts';
import type { CategoryQuery, ProductQuery } from './catalog.validation.ts';

export class CatalogController {
  private readonly service: CatalogService;

  constructor(service: CatalogService) {
    this.service = service;
  }

  listCategories = async (_request: Request, response: Response) => {
    const query = response.locals.validated.query as CategoryQuery;
    sendPage(response, query, await this.service.listCategories(query));
  };

  getCategory = async (_request: Request, response: Response) => {
    const { slug } = response.locals.validated.params as { slug: string };
    sendSuccess(response, await this.service.getCategory(slug));
  };

  listCategoryProducts = async (_request: Request, response: Response) => {
    const { slug } = response.locals.validated.params as { slug: string };
    const query = response.locals.validated.query as Omit<
      ProductQuery,
      'category'
    >;
    sendPage(
      response,
      query,
      await this.service.listCategoryProducts(slug, query),
    );
  };

  listProducts = async (_request: Request, response: Response) => {
    const query = response.locals.validated.query as ProductQuery;
    sendPage(response, query, await this.service.listProducts(query));
  };

  getProduct = async (_request: Request, response: Response) => {
    const { slug } = response.locals.validated.params as { slug: string };
    sendSuccess(response, await this.service.getProduct(slug));
  };

  listProductComments = async (_request: Request, response: Response) => {
    const { slug } = response.locals.validated.params as { slug: string };
    const query = response.locals.validated.query as CategoryQuery;
    sendPage(
      response,
      query,
      await this.service.listProductComments(slug, query),
    );
  };

  listRelatedProducts = async (_request: Request, response: Response) => {
    const { slug } = response.locals.validated.params as { slug: string };
    const query = response.locals.validated.query as CategoryQuery;
    sendPage(
      response,
      query,
      await this.service.listRelatedProducts(slug, query),
    );
  };
}
