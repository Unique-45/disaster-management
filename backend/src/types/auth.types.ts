import type { UserRole } from '@prisma/client';

export interface AuthUser {
  id: string;
  role: UserRole;
  displayName?: string | null;
  sessionId?: string;
  rescueTeamId?: string | null;
}

export interface JwtTokenPayload {
  userId: string;
  role: UserRole;
  displayName?: string | null;
  sessionId?: string;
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
