import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { activateCommunityPolicy } from '../src/services/communityPolicyActivation.js';

const path = process.argv[2];
if (!path || !process.env.DATABASE_URL) throw new Error('Supply an activation manifest and an explicitly configured database.');
const db = new PrismaClient();
try {
  const result = await activateCommunityPolicy(db, JSON.parse(await readFile(path, 'utf8')));
  console.log(JSON.stringify(result));
} finally {
  await db.$disconnect();
}
