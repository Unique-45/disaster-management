import { PrismaClient } from '@prisma/client';
import { loadConfig } from '../config/env.js';

let prismaInstance: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    const config = loadConfig();
    prismaInstance = new PrismaClient({
      datasources: {
        db: {
          url: config.databaseUrl
        }
      },
      log: config.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error']
    });
  }
  return prismaInstance;
}

export async function checkDatabaseConnection(): Promise<boolean> {
  const prisma = getPrismaClient();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    console.error('Database connection check failed:', error);
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
