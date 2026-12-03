import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { z } from 'zod';
import { disconnectDatabase, getPrismaClient } from '../src/db/client.js';
import { accessChangeInput, adoptPrivileged, adoptionInput, bootstrapInput,
  changePrivileged, provisionPrivileged } from '../src/services/privilegedAccess.service.js';
import { privilegedMfaRequired } from '../src/services/privilegedFactor.js';

const command = z.object({
  actor: z.string().regex(/^[A-Za-z0-9._:-]{1,96}$/),
  operation: z.enum(['BOOTSTRAP', 'ADOPT', 'CHANGE']),
  target: z.string().uuid().optional(),
  input: z.unknown()
}).strict();

try {
  const manifest = process.argv[2];
  if (!manifest || process.argv.length !== 3 || !process.env.DATABASE_URL || !privilegedMfaRequired()) {
    throw new Error('Configure the explicit database and privileged MFA first.');
  }
  const file = await open(manifest, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  let raw: unknown;
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > 4096 || (stat.mode & 0o077) !== 0 || stat.uid !== process.getuid?.()) {
      throw new Error('The manifest must be an owner-readable private file.');
    }
    raw = JSON.parse(await file.readFile('utf8'));
  } finally { await file.close(); }
  const input = command.parse(raw);
  const actor = 'control:' + input.actor;
  const db = getPrismaClient();
  let target = input.target;
  if (input.operation === 'BOOTSTRAP') {
    if (target) throw new Error('Bootstrap creates a new Admin.');
    target = (await provisionPrivileged(db, bootstrapInput.parse(input.input), actor)).id;
  } else if (input.operation === 'ADOPT') {
    if (target) throw new Error('Use the adoption input to identify the account.');
    const adoption = adoptionInput.parse(input.input);
    await adoptPrivileged(db, adoption, actor);
    target = adoption.userId;
  } else {
    await changePrivileged(db, z.string().uuid().parse(target), accessChangeInput.parse(input.input), actor);
  }
  console.log(JSON.stringify({ operation: input.operation, userId: target }));
} catch {
  console.error('Privileged account operation failed. Verify the private manifest, target, and deployment configuration.');
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
