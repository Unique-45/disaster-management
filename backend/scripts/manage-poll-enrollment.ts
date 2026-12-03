import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { z } from 'zod';
import { disconnectDatabase, getPrismaClient } from '../src/db/client.js';

const fields = {
  jurisdictionKey: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  citizenId: z.string().uuid()
};
const manifest = z.discriminatedUnion('action', [
  z.object({ ...fields, action: z.literal('ENROLL'), consentedAt: z.string().datetime(), expiresAt: z.string().datetime() }).strict(),
  z.object({ ...fields, action: z.literal('REVOKE') }).strict()
]);

try {
  if (!process.env.DATABASE_URL || process.argv.length !== 3) throw new Error('Missing explicit target or manifest.');
  const file = await open(process.argv[2], constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let input: z.infer<typeof manifest>;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 4096 || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) {
      throw new Error('Use an owner-only private manifest.');
    }
    input = manifest.parse(JSON.parse(await file.readFile('utf8')));
  } finally { await file.close(); }
  const { action, citizenId, jurisdictionKey } = input;
  const db = getPrismaClient();
  const now = new Date();
  const identity = { citizenId, jurisdictionKey };
  if (action === 'REVOKE') {
    await db.communityPollEnrollment.updateMany({ where: { ...identity, revokedAt: null }, data: { revokedAt: now } });
  } else {
    const consentedAt = new Date(input.consentedAt);
    const expiresAt = new Date(input.expiresAt);
    if (consentedAt > now || expiresAt <= now || expiresAt.getTime() - consentedAt.getTime() > 366 * 86400000) {
      throw new Error('Invalid consent or enrollment limit.');
    }
    await db.$transaction(async tx => {
      const eligible = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users
        WHERE id = ${citizenId} AND isActive = 1 AND role = 'CITIZEN' FOR SHARE`;
      if (!eligible.length) throw new Error('Active citizen required.');
      const current = await tx.$queryRaw<{ consentedAt: Date; revokedAt: Date | null }[]>`
        SELECT consentedAt, revokedAt FROM community_poll_enrollments
        WHERE citizenId = ${citizenId} AND jurisdictionKey = ${jurisdictionKey} FOR UPDATE`;
      if (current[0] && (consentedAt < current[0].consentedAt || (current[0].revokedAt && consentedAt <= current[0].revokedAt))) {
        throw new Error('New consent must follow revocation.');
      }
      await tx.communityPollEnrollment.upsert({ where: { jurisdictionKey_citizenId: identity },
        create: { ...identity, consentedAt, expiresAt }, update: { consentedAt, expiresAt, revokedAt: null } });
    });
  }
  console.log('Poll enrollment operation recorded.');
} catch {
  console.error('Poll enrollment operation failed. Check the explicit database, private manifest and consent record.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
