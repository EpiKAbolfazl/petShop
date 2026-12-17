import { z } from 'zod';

export const orderParams = z.strictObject({ orderId: z.uuid() });

export const checkoutSchema = z.strictObject({
  addressId: z.uuid(),
  cartVersion: z.string().regex(/^[0-9a-f]{64}$/),
});

export const checkoutKeySchema = z.string().regex(/^[A-Za-z0-9._~-]{1,200}$/);
