import type {
  CommentInput,
  CreateCommentInput,
  RatingInput,
} from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendPage, type PageQuery } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { FeedbackService } from './feedback.service.ts';

function userId(request: Request) {
  return request.authenticatedUser!.id;
}

function param(response: Response, key: 'commentId' | 'productId') {
  return (response.locals.validated.params as Record<typeof key, string>)[key];
}

export class FeedbackController {
  private readonly service: FeedbackService;

  constructor(service: FeedbackService) {
    this.service = service;
  }

  productState = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.getProductState(
        userId(request),
        param(response, 'productId'),
      ),
    );
  };

  listComments = async (request: Request, response: Response) => {
    const query = response.locals.validated.query as PageQuery;
    sendPage(
      response,
      query,
      await this.service.listComments(userId(request), query),
    );
  };

  listRatings = async (request: Request, response: Response) => {
    const query = response.locals.validated.query as PageQuery;
    sendPage(
      response,
      query,
      await this.service.listRatings(userId(request), query),
    );
  };

  createComment = async (request: Request, response: Response) => {
    const body = response.locals.validated.body as CreateCommentInput;
    sendSuccess(
      response,
      await this.service.createComment(userId(request), body),
      201,
    );
  };

  updateComment = async (request: Request, response: Response) => {
    const { content } = response.locals.validated.body as CommentInput;
    sendSuccess(
      response,
      await this.service.updateComment(
        userId(request),
        param(response, 'commentId'),
        content,
      ),
    );
  };

  deleteComment = async (request: Request, response: Response) => {
    sendSuccess(
      response,
      await this.service.deleteComment(
        userId(request),
        param(response, 'commentId'),
      ),
    );
  };

  saveRating = async (request: Request, response: Response) => {
    const { score } = response.locals.validated.body as RatingInput;
    sendSuccess(
      response,
      await this.service.saveRating(
        userId(request),
        param(response, 'productId'),
        score,
      ),
    );
  };
}
