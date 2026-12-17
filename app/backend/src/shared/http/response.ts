import type { Response } from 'express';
import type { PaginationMeta, SuccessResponse } from '@petshop/contracts';

export function sendSuccess<T>(
  response: Response,
  data: T,
  status = 200,
  meta: PaginationMeta | null = null,
): void {
  const body: SuccessResponse<T> = { success: true, data, meta };
  response.status(status).json(body);
}
