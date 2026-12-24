import type { CommentModerationInput } from '@petshop/contracts';
import type { Request, Response } from 'express';
import { sendPage } from '../../shared/http/pagination.ts';
import { sendSuccess } from '../../shared/http/response.ts';
import type { AdminService } from './admin.service.ts';
import type { AdminCommentsQuery } from './admin.validation.ts';

export class AdminController {
  private readonly service: AdminService;

  constructor(service: AdminService) {
    this.service = service;
  }

  overview = async (_request: Request, response: Response) => {
    sendSuccess(response, await this.service.overview());
  };

  listComments = async (_request: Request, response: Response) => {
    const query = response.locals.validated.query as AdminCommentsQuery;
    sendPage(response, query, await this.service.listComments(query));
  };

  moderateComment = async (request: Request, response: Response) => {
    const { commentId } = response.locals.validated.params as {
      commentId: string;
    };
    const body = response.locals.validated.body as CommentModerationInput;
    sendSuccess(
      response,
      await this.service.moderateComment(
        commentId,
        request.authenticatedUser!.id,
        response.locals.requestId as string,
        body,
      ),
    );
  };
}
