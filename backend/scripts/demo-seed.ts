import { readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { PrismaClient, UserRole } from '@prisma/client';
import { hashPassword } from '../src/utils/password.js';

const passwordFile = process.env.RESQ_DEMO_PASSWORD_FILE;
const url = new URL(process.env.DATABASE_URL ?? 'invalid:');
const socket = url.searchParams.get('socket');
if (process.env.RESQ_LOCAL_DEMO !== 'true' || !passwordFile || url.protocol !== 'mysql:' ||
    url.hostname !== 'localhost' || url.pathname !== '/resq_faculty_demo' ||
    !socket || !isAbsolute(socket) || !/^\/(?:private\/)?tmp\/resq-faculty\.[A-Za-z0-9]+\/mysql\.sock$/.test(socket)) {
  throw new Error('The demo seeder requires the new private faculty-demo MySQL socket and password file.');
}
const prisma = new PrismaClient();
try {
  const [server] = await prisma.$queryRaw<Array<{ dataDir: string; databaseName: string; socketPath: string; skipNetworking: bigint }>>`
    SELECT @@datadir AS dataDir, DATABASE() AS databaseName, @@socket AS socketPath, @@skip_networking AS skipNetworking
  `;
  if (!server || server.databaseName !== 'resq_faculty_demo' || Number(server.skipNetworking) !== 1 ||
      server.dataDir.replace(/^\/private\/tmp/, '/tmp').replace(/\/$/, '') !== join(dirname(socket), 'data').replace(/^\/private\/tmp/, '/tmp')) {
    throw new Error('The target could not be confirmed as the disposable faculty-demo database.');
  }

  const passwords = JSON.parse(await readFile(passwordFile, 'utf8')) as Record<string, string>;
  const accounts = [
    { name: 'Exercise Citizen', key: 'citizen', role: UserRole.CITIZEN },
    { name: 'Exercise Community Helper', key: 'helper', role: UserRole.CITIZEN },
    { name: 'Exercise Administrator', key: 'admin', role: UserRole.ADMIN },
    { name: 'Exercise Review Administrator', key: 'reviewer', role: UserRole.ADMIN },
    { name: 'Exercise Operator', key: 'operator', role: UserRole.OPERATOR },
    { name: 'Exercise Rescue Lead', key: 'rescue', role: UserRole.RESPONDER },
    { name: 'Exercise Reserve Lead', key: 'reserve', role: UserRole.RESPONDER }
  ];
  const credentials = await Promise.all(accounts.map(async account => ({
    ...account, passwordHash: await hashPassword(passwords[account.key])
  })));
  await prisma.$transaction(async tx => {
    for (const account of credentials) {
      const email = `${account.key}@resq-demo.invalid`;
      const emailLookupKey = Buffer.from(email, 'ascii');
      if (await tx.userCredential.findUnique({ where: { emailLookupKey } })) {
        throw new Error('Demo accounts already exist. Use the existing password file or a fresh disposable database.');
      }
      const rescueTeam = account.role === UserRole.RESPONDER ? await tx.rescueTeam.create({
        data: { name: account.key === 'rescue' ? 'Exercise Flood Response' : 'Exercise Reserve Response', teamType: 'GENERAL_RELIEF' }
      }) : null;
      await tx.user.create({
        data: {
          demoGroundReviewer: ['admin', 'reviewer'].includes(account.key),
          displayName: account.name, role: account.role, rescueTeamId: rescueTeam?.id,
          credential: { create: { emailAddress: email, emailLookupKey, passwordHash: account.passwordHash, emailVerifiedAt: new Date() } }
        }
      });
    }
  });
  console.log('Created seven local demo accounts and two teams. Credentials are in the private password file.');
} finally {
  await prisma.$disconnect();
}
