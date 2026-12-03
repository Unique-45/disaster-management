import type { PrismaClient } from '@prisma/client';

export async function purgeExpiredAnalyticsAccess(db: PrismaClient) {
  // The deletion and identity-free daily receipt commit together via the database trigger.
  return db.$executeRaw`
    DELETE FROM analytics_access WHERE expiresAt <= UTC_TIMESTAMP(3)
    ORDER BY expiresAt, id LIMIT 250
  `;
}
