import type { AdminProductImageOrder } from '@petshop/contracts';
import type { Request, Response } from 'express';
import { ApplicationError } from '../../../shared/errors/application.error.ts';
import { sendSuccess } from '../../../shared/http/response.ts';
import { imageContentType } from '../../../shared/storage/product-media.ts';
import type { AdminProductImageService } from './admin-product-image.service.ts';
import type { UploadInput } from './admin-product-image.validation.ts';

function auditContext(request: Request, response: Response) {
  return {
    actorUserId: request.authenticatedUser!.id,
    requestId: response.locals.requestId as string,
  };
}

function productId(response: Response) {
  return (response.locals.validated.params as { productId: string }).productId;
}

export class AdminProductImageController {
  private readonly service: AdminProductImageService;

  constructor(service: AdminProductImageService) {
    this.service = service;
  }

  get = async (_request: Request, response: Response) => {
    sendSuccess(response, await this.service.get(productId(response)));
  };

  upload = async (request: Request, response: Response) => {
    const { revision, image, altText } = response.locals.validated
      .body as UploadInput;
    sendSuccess(
      response,
      await this.service.upload(
        productId(response),
        revision,
        image,
        altText,
        auditContext(request, response),
      ),
      201,
    );
  };

  reorder = async (request: Request, response: Response) => {
    const { revision, ids } = response.locals.validated
      .body as AdminProductImageOrder;
    sendSuccess(
      response,
      await this.service.reorder(
        productId(response),
        revision,
        ids,
        auditContext(request, response),
      ),
    );
  };

  remove = async (request: Request, response: Response) => {
    const { productId, imageId } = response.locals.validated.params as {
      productId: string;
      imageId: string;
    };
    const { revision } = response.locals.validated.body as { revision: string };
    sendSuccess(
      response,
      await this.service.remove(
        productId,
        revision,
        imageId,
        auditContext(request, response),
      ),
    );
  };

  read = async (request: Request<{ filename: string }>, response: Response) => {
    const filename = request.params.filename;
    const type = imageContentType(filename);
    const bytes = type && (await this.service.read(`uploads/${filename}`));
    if (!bytes || !type)
      throw new ApplicationError(
        404,
        'IMAGE_NOT_FOUND',
        'Product image was not found.',
      );
    response.set('Cache-Control', 'public, max-age=60');
    response.type(type).send(bytes);
  };
}
