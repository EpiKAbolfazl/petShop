import { Router } from 'express';
import { getHealth } from './health.controller.ts';
export function createHealthRouter(): Router {
  const router = Router();
  router.get('/health', getHealth);
  return router;
}
