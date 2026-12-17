import { z } from 'zod';

import { MAX_CART_ITEM_QUANTITY } from '../../shared/commerce.ts';

const quantity = z.number().int().min(1).max(MAX_CART_ITEM_QUANTITY);

export const cartItemParams = z.strictObject({ productId: z.uuid() });
export const cartAddSchema = z.strictObject({ productId: z.uuid(), quantity });
export const cartQuantitySchema = z.strictObject({ quantity });
