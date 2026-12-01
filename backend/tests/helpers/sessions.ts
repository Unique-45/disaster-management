import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { Express } from 'express';
import { createApp, type AppOptions } from '../../src/app.js';
import type { AuthUser } from '../../src/types/auth.types.js';
import { generateToken } from '../../src/utils/token.js';

const sessions = new Map<string, AuthUser>();
process.env.RESQ_LOCAL_DEMO = 'true';

export function sessionToken(user: AuthUser, expiresIn?: string | number) {
  const id = randomUUID();
  sessions.set(id, user);
  return generateToken(user, expiresIn, id);
}

export function attachSessionFixture(app: Express) {
  app.locals.prismaClient = {
    authSession: { async findFirst({ where }: { where: { id: string; userId: string; role: string } }) {
      const user = sessions.get(where.id);
      if (user?.id !== where.userId || user.role !== where.role) return null;
      return {
        id: where.id, role: user.role,
        user: {
          ...user, isActive: true, accountLifecycleState: null,
          credential: { emailVerifiedAt: new Date(0) },
          rescueTeam: user.rescueTeamId ? { isActive: true } : null
        }
      };
    } }
  } as Pick<PrismaClient, 'authSession'>;
  return app;
}

export function createTestApp(options?: AppOptions) {
  return attachSessionFixture(createApp(options));
}

export const reportFixture = sessionToken({
  id: '00000000-0000-4000-8000-000000000004', role: 'CITIZEN', displayName: 'Synthetic report owner'
});
