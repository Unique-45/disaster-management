import { createHash } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { loadConfig } from '../config/env.js';

let prismaInstance: PrismaClient | null = null;

export function classifyPrismaFailure(error: unknown): string | undefined {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return /^P[0-9]{4}$/.test(error.code) ? error.code : 'PRISMA_REQUEST_FAILED';
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return error.errorCode && /^P[0-9]{4}$/.test(error.errorCode)
      ? error.errorCode
      : 'PRISMA_INITIALIZATION_FAILED';
  }
  if (error instanceof Prisma.PrismaClientUnknownRequestError) {
    return 'PRISMA_UNKNOWN_REQUEST_FAILED';
  }
  if (error instanceof Prisma.PrismaClientValidationError) {
    return 'PRISMA_VALIDATION_FAILED';
  }
  if (error instanceof Prisma.PrismaClientRustPanicError) {
    return 'PRISMA_ENGINE_FAILED';
  }
}

export function logDatabaseFailure(
  operation: 'http_request' | 'readiness_probe' | 'connection_check',
  code: string,
  requestId?: string
): void {
  // Custom request IDs are caller-controlled and can carry sensitive text.
  let correlation: { requestId?: string; requestIdSha256?: string } = {};
  if (requestId !== undefined) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId);
    correlation = isUuid ? { requestId } : { requestIdSha256: createHash('sha256').update(requestId).digest('hex') };
  }
  console.error(JSON.stringify({
    event: 'database_failure',
    operation,
    code,
    context: operation === 'connection_check' ? 'background' : 'http',
    ...correlation
  }));
}

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    const config = loadConfig();
    prismaInstance = new PrismaClient({
      datasources: {
        db: {
          url: config.databaseUrl
        }
      }
    });
  }
  return prismaInstance;
}

export async function checkDatabaseConnection(prisma: Pick<PrismaClient, '$queryRaw'> = getPrismaClient()): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logDatabaseFailure('connection_check', classifyPrismaFailure(error) ?? 'DATABASE_CONNECTION_CHECK_FAILED');
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
