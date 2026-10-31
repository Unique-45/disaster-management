import type { UserRole } from '@prisma/client';

export interface AuthUser {
  id: string;
  role: UserRole;
  displayName?: string | null;
}

export interface JwtTokenPayload {
  userId: string;
  role: UserRole;
  displayName?: string | null;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
