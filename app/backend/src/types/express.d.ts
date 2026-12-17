import type { UserRole } from '@petshop/contracts';

declare global {
  namespace Express {
    interface Request {
      authenticatedUser?: {
        id: string;
        role: UserRole;
      };
    }
  }
}

export {};
