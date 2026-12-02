/**
 * Secure one-time local staff credential and scope provisioning CLI.
 *
 * Usage (read-only audit):
 *   node --import tsx scripts/provision-staff.ts --audit
 *
 * Usage (interactive, hidden password prompt — recommended):
 *   node --import tsx scripts/provision-staff.ts
 *
 * Usage (spec file for automated local setup; delete file after running):
 *   RESQ_PROVISION_SPEC_FILE=/path/to/private-spec.json node --import tsx scripts/provision-staff.ts
 *
 * Spec JSON schema:
 * {
 *   "staff": [
 *     {
 *       "userId": "<existing users.id>",
 *       "role": "ADMIN" | "OPERATOR" | "RESPONDER",
 *       "email": "staff@domain.example",
 *       "password": "<15+ char secret>",
 *       "rescueTeamId": "<required active rescue_teams.id for RESPONDER>",
 *       "grants": [
 *         {
 *           "jurisdictionKey": "<explicit key>",
 *           "permissions": ["READ", "LOCATION", "REVIEW", "ASSIGN", "NOTIFY"],
 *           "expiresInDays": 30
 *         }
 *       ]
 *     }
 *   ],
 *   "scope": {
 *     "jurisdictionKey": "<optional explicit key>",
 *     "assignNullIncidents": false,
 *     "rescueTeamIds": []
 *   }
 * }
 */
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { JurisdictionPermission, JurisdictionStaffRole, PrismaClient, UserRole } from '@prisma/client';
import { z } from 'zod';
import { hashPassword } from '../src/utils/password.js';
import { citizenRegistrationSchema } from '../src/validators/auth.validator.js';

const staffRoleEnum = z.enum(['ADMIN', 'OPERATOR', 'RESPONDER']);
const permissionEnum = z.enum(['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY']);
const jurisdictionKeySchema = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9._:-]+$/);

export const grantSpecSchema = z.object({
  jurisdictionKey: jurisdictionKeySchema,
  permissions: z.array(permissionEnum).min(1),
  expiresInDays: z.number().int().min(1).max(365).default(30)
}).strict();

export const staffEntrySchema = z.object({
  userId: z.string().uuid(),
  role: staffRoleEnum,
  email: citizenRegistrationSchema.shape.email,
  password: citizenRegistrationSchema.shape.password,
  rescueTeamId: z.string().uuid().optional(),
  grants: z.array(grantSpecSchema).optional()
}).strict().superRefine((value, ctx) => {
  if (value.role === 'RESPONDER' && !value.rescueTeamId) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rescueTeamId'], message: 'RESPONDER requires an active rescueTeamId.' });
  }
  if (value.role === 'RESPONDER' && value.grants?.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['grants'], message: 'Only ADMIN and OPERATOR accept staff_jurisdiction_grants.' });
  }
});

export const responderTeamLinkSchema = z.object({
  userId: z.string().uuid(),
  rescueTeamId: z.string().uuid()
}).strict();

export const staffGrantAssignmentSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(['ADMIN', 'OPERATOR']),
  jurisdictionKey: jurisdictionKeySchema,
  permissions: z.array(permissionEnum).min(1),
  expiresInDays: z.number().int().min(1).max(365).default(365)
}).strict();

export const provisionSpecSchema = z.object({
  staff: z.array(staffEntrySchema).default([]),
  responderTeamLinks: z.array(responderTeamLinkSchema).optional(),
  grantAssignments: z.array(staffGrantAssignmentSchema).optional(),
  scope: z.object({
    jurisdictionKey: jurisdictionKeySchema,
    assignNullIncidents: z.boolean().default(false),
    rescueTeamIds: z.array(z.string().uuid()).default([])
  }).strict().optional()
}).strict().refine(
  value => Boolean(value.staff.length || value.responderTeamLinks?.length || value.grantAssignments?.length || value.scope),
  { message: 'Provisioning specification must include at least one staff entry, team link, grant, or scope update.' }
);

export type ProvisionSpec = z.infer<typeof provisionSpecSchema>;

async function askLine(promptText: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(promptText);
  } finally {
    rl.close();
  }
}

async function readSecret(promptText: string, label: string): Promise<string> {
  while (true) {
    const stdin = process.stdin;
    const isTTY = Boolean(stdin.isTTY);
    if (isTTY && stdin.setRawMode) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    process.stdout.write(promptText);

    const answer = await new Promise<string>((resolve, reject) => {
      let value = '';
      function cleanup() {
        stdin.off('data', onData);
        stdin.pause();
        if (isTTY && stdin.setRawMode) stdin.setRawMode(false);
      }
      function onData(chunk: string) {
        for (const ch of chunk) {
          if (ch === '\r' || ch === '\n') {
            cleanup();
            if (isTTY) process.stdout.write('\n');
            resolve(value);
            return;
          }
          if (ch === '\u0003') {
            cleanup();
            if (isTTY) process.stdout.write('\n');
            reject(new Error('Provisioning cancelled by user.'));
            return;
          }
          if (ch === '\u007f' || ch === '\b') {
            value = value.slice(0, -1);
          } else if (ch >= ' ' || ch === '\t') {
            value += ch;
          }
        }
      }
      stdin.on('data', onData);
    });

    const check = citizenRegistrationSchema.shape.password.safeParse(answer);
    if (check.success) return check.data;
    console.error(`Invalid ${label} password: ${check.error.issues.map(i => i.message).join('; ')}`);
    if (!isTTY) {
      throw new Error(`Invalid ${label} password from non-interactive input.`);
    }
  }
}

function parseCliFlags(argv: string[]) {
  const flags = new Map<string, string>();
  const boolFlags = new Set<string>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eq = token.indexOf('=');
    if (eq !== -1) {
      flags.set(token.slice(2, eq), token.slice(eq + 1));
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      flags.set(token.slice(2), argv[++i]);
    } else {
      boolFlags.add(token.slice(2));
    }
  }
  return { flags, boolFlags };
}

export async function auditStaffAuthState(prisma: PrismaClient) {
  const [users, teams, grantsCount, sessionsCount, nullIncidentJur, totalIncidents] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        displayName: true,
        role: true,
        isActive: true,
        accountLifecycleState: true,
        rescueTeamId: true,
        rescueTeam: { select: { id: true, name: true, isActive: true, jurisdictionKey: true } },
        credential: { select: { userId: true, emailVerifiedAt: true, passwordHash: true } },
        jurisdictionGrants: { select: { role: true, jurisdictionKey: true, permission: true, expiresAt: true, revokedAt: true } }
      },
      orderBy: { createdAt: 'asc' }
    }),
    prisma.rescueTeam.findMany({
      select: { id: true, name: true, teamType: true, isActive: true, jurisdictionKey: true, _count: { select: { assignments: true } } },
      orderBy: { name: 'asc' }
    }),
    prisma.staffJurisdictionGrant.count(),
    prisma.authSession.count(),
    prisma.incidentReport.count({ where: { jurisdictionKey: null } }),
    prisma.incidentReport.count()
  ]);

  return {
    users: users.map(u => ({
      id: u.id,
      displayName: u.displayName,
      role: u.role,
      isActive: u.isActive,
      accountLifecycleState: u.accountLifecycleState,
      rescueTeamId: u.rescueTeamId,
      rescueTeamActive: u.rescueTeam?.isActive ?? null,
      hasCredential: Boolean(u.credential?.passwordHash),
      emailVerified: Boolean(u.credential?.emailVerifiedAt),
      grants: u.jurisdictionGrants
    })),
    rescueTeams: teams,
    counts: {
      staffJurisdictionGrants: grantsCount,
      authSessions: sessionsCount,
      incidentsTotal: totalIncidents,
      incidentsWithoutJurisdictionKey: nullIncidentJur
    }
  };
}

export async function applyProvisionSpec(
  prisma: PrismaClient,
  rawSpec: unknown,
  options: { allowOverwriteCredential?: boolean } = {}
) {
  const parsed = provisionSpecSchema.safeParse(rawSpec);
  if (!parsed.success) {
    throw new Error(`Invalid provisioning specification: ${parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }

  const prepared = await Promise.all(parsed.data.staff.map(async entry => ({
    ...entry,
    emailLookupKey: Buffer.from(entry.email, 'ascii'),
    passwordHash: await hashPassword(entry.password)
  })));

  const now = new Date();

  return prisma.$transaction(async tx => {
    const provisionedUsers: Array<{ userId: string; role: UserRole; rescueTeamId: string | null; grantCount: number }> = [];

    for (const entry of prepared) {
      const user = await tx.user.findUnique({
        where: { id: entry.userId },
        include: { credential: { select: { userId: true } } }
      });
      if (!user) throw new Error(`Target user '${entry.userId}' does not exist.`);
      if (user.role !== entry.role) throw new Error(`Target user '${entry.userId}' has role '${user.role}', expected '${entry.role}'.`);
      if (!user.isActive || user.accountLifecycleState !== null) {
        throw new Error(`Target user '${entry.userId}' is not active or has lifecycle restrictions.`);
      }
      if (user.credential && !options.allowOverwriteCredential) {
        throw new Error(`Target user '${entry.userId}' already has credentials. Pass --replace-credential to update explicitly.`);
      }

      if (entry.role === 'RESPONDER') {
        const team = await tx.rescueTeam.findUnique({ where: { id: entry.rescueTeamId! } });
        if (!team || !team.isActive) {
          throw new Error(`Active rescue team '${entry.rescueTeamId}' not found.`);
        }
        await tx.user.update({
          where: { id: user.id },
          data: { rescueTeamId: team.id }
        });
      }

      const conflict = await tx.userCredential.findUnique({
        where: { emailLookupKey: entry.emailLookupKey },
        select: { userId: true }
      });
      if (conflict && conflict.userId !== user.id) {
        throw new Error(`Email is already assigned to another user ('${conflict.userId}').`);
      }

      await tx.userCredential.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          emailAddress: entry.email,
          emailLookupKey: entry.emailLookupKey,
          passwordHash: entry.passwordHash,
          emailVerifiedAt: now
        },
        update: {
          emailAddress: entry.email,
          emailLookupKey: entry.emailLookupKey,
          passwordHash: entry.passwordHash,
          emailVerifiedAt: now
        }
      });

      let grantCount = 0;
      if (entry.grants?.length && (entry.role === 'ADMIN' || entry.role === 'OPERATOR')) {
        for (const grant of entry.grants) {
          const expiresAt = new Date(now.getTime() + grant.expiresInDays * 24 * 60 * 60 * 1000);
          for (const permission of grant.permissions) {
            await tx.staffJurisdictionGrant.upsert({
              where: {
                userId_role_jurisdictionKey_permission: {
                  userId: user.id,
                  role: entry.role as JurisdictionStaffRole,
                  jurisdictionKey: grant.jurisdictionKey,
                  permission: permission as JurisdictionPermission
                }
              },
              create: {
                userId: user.id,
                role: entry.role as JurisdictionStaffRole,
                jurisdictionKey: grant.jurisdictionKey,
                permission: permission as JurisdictionPermission,
                validFrom: now,
                expiresAt,
                revokedAt: null
              },
              update: { validFrom: now, expiresAt, revokedAt: null }
            });
            grantCount++;
          }
        }
      }

      provisionedUsers.push({
        userId: user.id,
        role: user.role,
        rescueTeamId: entry.role === 'RESPONDER' ? entry.rescueTeamId! : user.rescueTeamId,
        grantCount
      });
    }

    const responderLinks: Array<{ userId: string; rescueTeamId: string }> = [];
    for (const link of parsed.data.responderTeamLinks ?? []) {
      const user = await tx.user.findUnique({ where: { id: link.userId } });
      if (!user || user.role !== UserRole.RESPONDER || !user.isActive || user.accountLifecycleState !== null) {
        throw new Error(`Active RESPONDER user '${link.userId}' not found.`);
      }
      const team = await tx.rescueTeam.findUnique({ where: { id: link.rescueTeamId } });
      if (!team || !team.isActive) {
        throw new Error(`Active rescue team '${link.rescueTeamId}' not found.`);
      }
      await tx.user.update({ where: { id: user.id }, data: { rescueTeamId: team.id } });
      responderLinks.push({ userId: user.id, rescueTeamId: team.id });
    }

    let directGrantCount = 0;
    for (const grant of parsed.data.grantAssignments ?? []) {
      const user = await tx.user.findUnique({ where: { id: grant.userId } });
      if (!user || user.role !== grant.role || !user.isActive || user.accountLifecycleState !== null) {
        throw new Error(`Active ${grant.role} user '${grant.userId}' not found.`);
      }
      const expiresAt = new Date(now.getTime() + grant.expiresInDays * 24 * 60 * 60 * 1000);
      for (const permission of grant.permissions) {
        await tx.staffJurisdictionGrant.upsert({
          where: {
            userId_role_jurisdictionKey_permission: {
              userId: user.id,
              role: grant.role as JurisdictionStaffRole,
              jurisdictionKey: grant.jurisdictionKey,
              permission: permission as JurisdictionPermission
            }
          },
          create: {
            userId: user.id,
            role: grant.role as JurisdictionStaffRole,
            jurisdictionKey: grant.jurisdictionKey,
            permission: permission as JurisdictionPermission,
            validFrom: now,
            expiresAt,
            revokedAt: null
          },
          update: { validFrom: now, expiresAt, revokedAt: null }
        });
        directGrantCount++;
      }
    }

    let scopedIncidents = 0;
    let scopedTeams = 0;
    if (parsed.data.scope) {
      const { jurisdictionKey, assignNullIncidents, rescueTeamIds } = parsed.data.scope;
      if (assignNullIncidents) {
        const res = await tx.incidentReport.updateMany({
          where: { jurisdictionKey: null },
          data: { jurisdictionKey }
        });
        scopedIncidents = res.count;
      }
      if (rescueTeamIds.length) {
        const res = await tx.rescueTeam.updateMany({
          where: { id: { in: rescueTeamIds } },
          data: { jurisdictionKey }
        });
        scopedTeams = res.count;
      }
    }

    return { provisionedUsers, responderLinks, directGrantCount, scopedIncidents, scopedTeams };
  }, { maxWait: 10_000, timeout: 30_000 });
}

async function promptInteractiveSpec(prisma: PrismaClient, argv: string[]): Promise<ProvisionSpec> {
  const audit = await auditStaffAuthState(prisma);
  const { flags } = parseCliFlags(argv);

  console.log('\nExisting staff accounts:');
  for (const u of audit.users.filter(user => user.role !== 'CITIZEN')) {
    console.log(`- ${u.role} | id=${u.id} | name=${u.displayName ?? '(none)'} | credential=${u.hasCredential} | rescueTeamId=${u.rescueTeamId ?? 'null'}`);
  }
  console.log('\nActive rescue teams:');
  for (const t of audit.rescueTeams.filter(team => team.isActive)) {
    console.log(`- ${t.id} | ${t.name} (${t.teamType}, assignments=${t._count.assignments})`);
  }

  const adminUser = audit.users.find(u => u.role === 'ADMIN' && u.isActive);
  const operatorUser = audit.users.find(u => u.role === 'OPERATOR' && u.isActive);
  const responderUser = audit.users.find(u => u.role === 'RESPONDER' && u.isActive);
  if (!adminUser || !operatorUser || !responderUser) {
    throw new Error('Expected active ADMIN, OPERATOR, and RESPONDER records in users table.');
  }

  const adminEmail = (flags.get('admin-email') ?? await askLine(`\nADMIN email (for ${adminUser.id}): `)).trim();
  const adminPassword = await readSecret(`ADMIN password for ${adminEmail} (min 15 chars, hidden): `, 'ADMIN');

  const operatorEmail = (flags.get('operator-email') ?? await askLine(`OPERATOR email (for ${operatorUser.id}): `)).trim();
  const operatorPassword = await readSecret(`OPERATOR password for ${operatorEmail} (min 15 chars, hidden): `, 'OPERATOR');

  const responderEmail = (flags.get('responder-email') ?? await askLine(`RESPONDER email (for ${responderUser.id}): `)).trim();
  const responderPassword = await readSecret(`RESPONDER password for ${responderEmail} (min 15 chars, hidden): `, 'RESPONDER');

  const defaultTeamId = flags.get('rescue-team-id') ?? responderUser.rescueTeamId ?? '';
  const rescueTeamId = flags.has('rescue-team-id')
    ? flags.get('rescue-team-id')!.trim()
    : ((await askLine(`Active rescueTeamId for RESPONDER [${defaultTeamId || 'required'}]: `)).trim() || defaultTeamId);

  const jurKey = flags.has('jurisdiction-key')
    ? flags.get('jurisdiction-key')!.trim()
    : (await askLine('Jurisdiction key (leave blank to preserve existing grants/scoping): ')).trim();

  let staffGrants: z.infer<typeof grantSpecSchema>[] | undefined;
  if (jurKey) {
    const daysRaw = flags.get('grant-days') ?? (await askLine('Grant validity in days [365]: ')).trim();
    const expiresInDays = daysRaw ? Number(daysRaw) : 365;
    staffGrants = [{
      jurisdictionKey: jurKey,
      permissions: ['READ', 'LOCATION', 'REVIEW', 'ASSIGN', 'NOTIFY'],
      expiresInDays
    }];
  }

  return {
    staff: [
      { userId: adminUser.id, role: 'ADMIN', email: adminEmail, password: adminPassword, grants: staffGrants },
      { userId: operatorUser.id, role: 'OPERATOR', email: operatorEmail, password: operatorPassword, grants: staffGrants },
      { userId: responderUser.id, role: 'RESPONDER', email: responderEmail, password: responderPassword, rescueTeamId }
    ]
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const { boolFlags } = parseCliFlags(argv);
  const prisma = new PrismaClient();
  try {
    if (boolFlags.has('audit')) {
      const state = await auditStaffAuthState(prisma);
      console.log(JSON.stringify(state, null, 2));
      return;
    }

    const specPath = process.env.RESQ_PROVISION_SPEC_FILE;
    const rawSpec = specPath
      ? JSON.parse(await readFile(specPath, 'utf8'))
      : await promptInteractiveSpec(prisma, argv);

    const result = await applyProvisionSpec(prisma, rawSpec, {
      allowOverwriteCredential: boolFlags.has('replace-credential')
    });
    console.log(JSON.stringify({ status: 'provisioned', ...result }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error('Provisioning failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  });
}
