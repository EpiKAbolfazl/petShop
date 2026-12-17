import type { RequestHandler } from 'express';
import type { HealthData } from '@petshop/contracts';
import { sendSuccess } from '../../shared/http/response.ts';

export const getHealth: RequestHandler = (_request, response) => {
  sendSuccess<HealthData>(response, { status: 'ok' });
};
