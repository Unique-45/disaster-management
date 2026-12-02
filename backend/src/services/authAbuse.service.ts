import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import type { Prisma, PrismaClient } from '@prisma/client';

type Scope = 'REGISTRATION_SOURCE' | 'VERIFICATION_MAILBOX';
const policies = {
  REGISTRATION_SOURCE: { max: 10, windowMs: 900_000, cooldownMs: 0 },
  VERIFICATION_MAILBOX: { max: 3, windowMs: 3_600_000, cooldownMs: 60_000 }
};

export function canonicalSource(address: string | undefined): string | undefined {
  if (!address || address.includes('%')) return;
  const family = isIP(address);
  if (family === 4) return address;
  if (family !== 6) return;
  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

export function evaluateAbuseWindow(scope: Scope, events: number[], now: number) {
  const { max, windowMs, cooldownMs } = policies[scope];
  if (!Number.isSafeInteger(now) || events.length > max || events.some((event, index) =>
    !Number.isSafeInteger(event) || event > now || (index > 0 && event < events[index - 1]))) {
    throw new Error('Invalid authentication abuse bucket state');
  }
  const recent = events.filter(event => event > now - windowMs);
  const previous = recent.at(-1);
  const allowed = recent.length < max && (previous === undefined || now - previous >= cooldownMs);
  return { allowed, events: [...recent, now].slice(-max), expiresAt: new Date(now + windowMs) };
}

export class AuthAbuseService {
  constructor(private readonly key: Buffer) {}

  async countRegistration(prisma: Pick<PrismaClient, '$transaction'>, source: string): Promise<boolean> {
    return prisma.$transaction(tx => this.record(tx, 'REGISTRATION_SOURCE', source));
  }

  async reserveChallenge(tx: Prisma.TransactionClient, mailbox: Uint8Array): Promise<Date | null> {
    return this.record(tx, 'VERIFICATION_MAILBOX', mailbox);
  }

  async cleanup(prisma: Pick<PrismaClient, '$executeRaw'>): Promise<void> {
    // The predicate is evaluated again under the delete lock if another transaction refreshed the row.
    await prisma.$executeRaw`
      DELETE FROM "auth_abuse_buckets"
      WHERE ctid IN (
        SELECT ctid FROM "auth_abuse_buckets"
        WHERE "expiresAt" <= NOW()
        ORDER BY "expiresAt"
        LIMIT 32
      )
    `;
  }

  private record(tx: Prisma.TransactionClient, scope: 'REGISTRATION_SOURCE', identity: string): Promise<boolean>;
  private record(tx: Prisma.TransactionClient, scope: 'VERIFICATION_MAILBOX', identity: Uint8Array): Promise<Date | null>;
  private async record(tx: Prisma.TransactionClient, scope: Scope, identity: string | Uint8Array): Promise<boolean | Date | null> {
    const digest = createHmac('sha256', this.key).update(scope).update('\0').update(identity).digest();
    // The unique-key upsert serializes first use as well as subsequent updates.
    await tx.$executeRaw`
      INSERT INTO "auth_abuse_buckets" ("scope", "keyDigest", "events", "expiresAt")
      VALUES (${scope}::"AuthAbuseScope", ${digest}, '[]'::jsonb, NOW())
      ON CONFLICT ("scope", "keyDigest") DO NOTHING
    `;
    const [bucket] = await tx.$queryRaw<{ events: unknown; nowMs: bigint }[]>`
      SELECT "events", FLOOR(EXTRACT(EPOCH FROM NOW()) * 1000)::bigint AS "nowMs"
      FROM "auth_abuse_buckets" WHERE "scope" = ${scope}::"AuthAbuseScope" AND "keyDigest" = ${digest} FOR UPDATE
    `;
    if (!bucket || !Array.isArray(bucket.events)) throw new Error('Missing authentication abuse bucket state');
    const nowMs = Number(bucket.nowMs);
    const decision = evaluateAbuseWindow(scope, bucket.events, nowMs);
    if (scope === 'VERIFICATION_MAILBOX' && !decision.allowed) return null;
    await tx.$executeRaw`
      UPDATE "auth_abuse_buckets" SET "events" = ${JSON.stringify(decision.events)}::jsonb, "expiresAt" = ${decision.expiresAt}
      WHERE "scope" = ${scope}::"AuthAbuseScope" AND "keyDigest" = ${digest}
    `;
    return scope === 'REGISTRATION_SOURCE' ? decision.allowed : new Date(nowMs);
  }
}
