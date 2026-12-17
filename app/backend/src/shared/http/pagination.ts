import type { Response } from 'express';
import { z } from 'zod';
import { sendSuccess } from './response.ts';

const positiveInteger = (max: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(max));

export const paginationFields = {
  page: positiveInteger(Number.MAX_SAFE_INTEGER).default(1),
  pageSize: positiveInteger(100).default(20),
};

export const paginationSchema = z.strictObject(paginationFields);
export type PageQuery = z.output<typeof paginationSchema>;

export interface PageResult<T> {
  items: T[];
  totalItems: number;
}

export function pageOffset({ page, pageSize }: PageQuery) {
  return (BigInt(page - 1) * BigInt(pageSize)).toString();
}

export function sendPage<T>(
  response: Response,
  { page, pageSize }: PageQuery,
  { items, totalItems }: PageResult<T>,
) {
  sendSuccess(response, items, 200, {
    page,
    pageSize,
    totalItems,
    totalPages: Math.ceil(totalItems / pageSize),
  });
}
