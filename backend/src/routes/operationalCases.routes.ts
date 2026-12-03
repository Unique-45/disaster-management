import { randomUUID } from 'node:crypto';
import { Prisma, type OperationalCase, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import type { AuthUser } from '../types/auth.types.js';
import { AppError, ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { decodeCasePdf, extractCasePdf } from '../integrations/casePdf.js';
import { queueNotice } from '../services/communication.service.js';
import { activeGrant, jurisdictionScope, lockStaffGrant, staffRole } from '../services/jurisdiction.service.js';
import { actionInput, evidenceInput, id, intake, parseCase, sanitizedPhoto, sightingInput } from '../services/operationalCaseInputs.js';
import { locateCase, operationalCasePolicy, caseDigest, schemeDocumentCategory, validateSchemeFields } from '../services/operationalCasePolicy.js';
import { assignedResponder, availableActions, caseAudit, caseSelect, caseTransition, evidenceSelect,
  openCase, sealCase, type CaseTx } from '../services/operationalCaseWorkflow.js';

const queryInput = z.object({
  kind: z.enum(['MISSING_PERSON', 'COMPENSATION']).optional(),
  status: z.string().regex(/^[A-Z_]{3,32}$/).optional(),
  q: z.string().trim().regex(/^[A-Z0-9-]{3,40}$/i).optional(),
  cursor: id.optional(),
  limit: z.string().regex(/^(?:[1-9]|[1-4][0-9]|50)$/).transform(Number).optional()
}).strict();
const activeMissingStates = ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'];
const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
const exportInput = z.object({
  jurisdiction: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  status: z.string().regex(/^[A-Z_]{3,32}$/).optional(),
  cursor: id.optional()
}).strict();

async function lockCase(tx: CaseTx, caseId: string) {
  await tx.$queryRaw`SELECT id FROM operational_cases WHERE id = ${caseId} FOR UPDATE`;
  const item = await tx.operationalCase.findUnique({ where: { id: caseId } });
  if (!item) throw new NotFoundError();
  return item;
}

async function access(tx: CaseTx, item: OperationalCase, user: AuthUser) {
  if (user.role === 'CITIZEN' && user.id === item.ownerId) return 'OWNER';
  if (activeMissingStates.includes(item.status) && await assignedResponder(tx, item, user)) return 'RESPONDER';
  if (!staffRole(user)) throw new NotFoundError();
  await lockStaffGrant(tx, user, item.jurisdictionKey, 'READ', false);
  if (item.reviewerId === user.id) {
    await lockStaffGrant(tx, user, item.jurisdictionKey, 'REVIEW', false);
    await lockStaffGrant(tx, user, item.jurisdictionKey, 'LOCATION', false);
    return 'REVIEWER';
  }
  if (item.kind === 'COMPENSATION' && item.verificationId && ['UNDER_REVIEW', 'APPEAL_PENDING'].includes(item.status) &&
    await tx.staffJurisdictionGrant.count({ where: { userId: user.id, role: staffRole(user), permission: 'CASE_DECIDE',
      jurisdictionKey: item.jurisdictionKey, revokedAt: null, validFrom: { lte: new Date() }, expiresAt: { gt: new Date() } } })) {
    await lockStaffGrant(tx, user, item.jurisdictionKey, 'CASE_DECIDE', false);
    await lockStaffGrant(tx, user, item.jurisdictionKey, 'LOCATION', false);
    return 'AUTHORITY';
  }
  return 'QUEUE';
}

export async function privateCaseNoticeDestination(db: PrismaClient, caseId: string, user: AuthUser) {
  operationalCasePolicy();
  return db.$transaction(async tx => {
    const item = await lockCase(tx, caseId);
    await access(tx, item, user);
    if (item.purgedAt) throw new NotFoundError();
    return { kind: 'CASE' as const, id: caseId, caseKind: item.kind };
  });
}

async function addEvidence(tx: CaseTx, args: {
  id?: string; caseId: string; uploaderId: string; content: string; sightingId?: string; category: string; digest?: string;
}) {
  const documentId = args.id ?? randomUUID();
  const previous = await tx.caseDocument.findFirst({ where: { operationalCaseId: args.caseId, category: args.category },
    orderBy: { version: 'desc' }, select: { version: true } });
  return tx.caseDocument.create({ data: {
    id: documentId, operationalCaseId: args.caseId, uploaderId: args.uploaderId, category: args.category,
    sightingId: args.sightingId, version: (previous?.version ?? 0) + 1, digest: args.digest ?? caseDigest(args.content),
    envelope: sealCase(args.content, `${args.caseId}/file/${documentId}`)
  }, select: evidenceSelect });
}

export function operationalCasesRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  router.use(optionalAuthenticate, requireAuth, authorize('CITIZEN', 'ADMIN', 'OPERATOR', 'RESPONDER'), (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  router.get('/policy', (_req, res) => {
    const { version, currency, categories, areas, appealDays, scheme } = operationalCasePolicy();
    res.json({ success: true, data: { version, currency, categories, areas, appealDays, scheme } });
  });
  router.get('/', async (req, res) => {
    operationalCasePolicy();
    const input = parseCase(queryInput, req.query);
    const user = req.user!;
    const scope: Prisma.OperationalCaseWhereInput = staffRole(user)
      ? await jurisdictionScope(db(), user, 'READ', false)
      : user.role === 'CITIZEN' ? { ownerId: user.id }
        : { teamId: user.rescueTeamId ?? '', kind: 'MISSING_PERSON',
          status: { in: activeMissingStates }, team: { isActive: true } };
    const where: Prisma.OperationalCaseWhereInput = { AND: [scope, {
      kind: input.kind, status: input.status, reference: input.q && { startsWith: input.q.toUpperCase() }
    }] };
    if (input.cursor && !await db().operationalCase.count({ where: { AND: [where, { id: input.cursor }] } })) {
      throw new NotFoundError();
    }
    const limit = input.limit ?? 50;
    const rows = await db().operationalCase.findMany({
      where, select: caseSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: limit + 1,
      ...(input.cursor && { cursor: { id: input.cursor }, skip: 1 })
    });
    const items = rows.slice(0, limit);
    const nextCursor = rows.length > limit ? items[items.length - 1].id : null;
    res.json({ success: true, data: { items, nextCursor } });
  });

  router.post('/', authorize('CITIZEN'), async (req, res) => {
    const policy = operationalCasePolicy();
    const user = req.user!;
    const input = parseCase(intake, req.body);
    const digest = caseDigest([input.kind, input.details, input.photo]);
    const jpeg = input.photo ? await sanitizedPhoto(input.photo) : undefined;
    const result = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const existing = await tx.operationalCase.findUnique({
        where: { ownerId_requestId: { ownerId: user.id, requestId: input.requestId } },
        select: { ...caseSelect, requestDigest: true }
      });
      if (existing) {
        const { requestDigest, ...record } = existing;
        if (requestDigest !== digest) throw new ConflictError('Request ID has different case details.');
        return { record, duplicate: true };
      }
      const dayAgo = new Date(Date.now() - 86_400_000);
      if (await tx.operationalCase.count({ where: { ownerId: user.id, createdAt: { gte: dayAgo } } }) >= 10) {
        throw new AppError(429, 'PRIVATE_CASE_LIMIT', 'Case submission limit reached. Try again later.');
      }
      const area = locateCase(policy, input.details.location.latitude, input.details.location.longitude);
      const duplicateKey = caseDigest(input.kind === 'MISSING_PERSON'
        ? [area, normalize(input.details.name), input.details.lastSeenAt.slice(0, 10)]
        : [area, normalize(input.details.incidentReference), normalize(input.details.propertyReference), input.details.category]);
      if (input.kind === 'MISSING_PERSON') {
        const repeated = await tx.operationalCase.findFirst({
          where: { ownerId: user.id, kind: input.kind, jurisdictionKey: area, duplicateKey, requestDigest: digest, purgedAt: null },
          select: caseSelect
        });
        if (repeated) return { record: repeated, duplicate: true };
      }
      if (input.kind === 'COMPENSATION') {
        validateSchemeFields(policy, input.details.schemeFields);
        const approvedCategory = policy.categories.includes(input.details.category);
        if (!approvedCategory) throw new ValidationError('Select an enabled damage category.');
        if (await tx.operationalCase.count({ where: { ownerId: user.id, kind: input.kind, duplicateKey, purgedAt: null } })) {
          throw new ConflictError('A matching application already exists. Use the existing application.');
        }
      }
      const caseId = randomUUID();
      const record = await tx.operationalCase.create({ data: {
        id: caseId, reference: (input.kind === 'COMPENSATION' ? 'COMP-' : 'MP-') + caseId.replace(/-/g, '').toUpperCase(),
        requestId: input.requestId, requestDigest: digest, ownerId: user.id, jurisdictionKey: area,
        kind: input.kind, status: 'SUBMITTED', duplicateKey,
        category: input.kind === 'COMPENSATION' ? input.details.category : undefined,
        details: sealCase(input.details, `${caseId}/details`), policyVersion: policy.version, currency: policy.currency,
        changes: { create: { revision: 1, requestId: input.requestId, digest, actorId: user.id,
          action: 'SUBMIT', status: 'SUBMITTED', policyVersion: policy.version } }
      }, select: caseSelect });
      if (jpeg) await addEvidence(tx, { caseId, uploaderId: user.id, content: jpeg, category: 'CASE_PHOTO' });
      const destination = { kind: 'CASE' as const, id: caseId };
      await queueNotice(tx, caseId, 'PRIVATE_CASE_SUBMITTED', { owner: user.id, destination });
      const handlers = await tx.staffJurisdictionGrant.findMany({
        where: { jurisdictionKey: area, permission: 'NOTIFY', ...activeGrant(new Date()), user: { isActive: true } },
        select: { userId: true }, take: 100
      });
      for (const handler of handlers) {
        await queueNotice(tx, caseId, 'PRIVATE_CASE_SUBMITTED', { owner: handler.userId, destination });
      }
      return { record, duplicate: false };
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, data: { ...result, clientRequestId: input.requestId } });
  });

  router.get('/sightings', async (req, res) => {
    operationalCasePolicy();
    const user = req.user!;
    const role = staffRole(user);
    const purging = role ? (await jurisdictionScope(db(), user, 'CASE_RETAIN', false)).jurisdictionKey?.in ?? [] : [];
    const reviewing = role ? (await jurisdictionScope(db(), user, 'REVIEW', false)).jurisdictionKey?.in ?? [] : [];
    const where = role ? { caseId: null, status: 'UNVERIFIED', jurisdictionKey: { in: [...reviewing, ...purging] } }
      : { authorId: user.id };
    const items = await db().operationalSighting.findMany({
      where, select: { id: true, status: true, caseId: true, jurisdictionKey: true, createdAt: true },
      orderBy: { createdAt: 'desc' }, take: 50
    });
    res.json({ success: true, data: { items: items.map(item => ({ ...item,
      canRead: reviewing.includes(item.jurisdictionKey), canPurge: purging.includes(item.jurisdictionKey)
    })) } });
  });

  router.get('/sightings/:sightingId', authorize('ADMIN', 'OPERATOR'), async (req, res) => {
    operationalCasePolicy();
    const sightingId = parseCase(id, req.params.sightingId);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM operational_sightings WHERE id = ${sightingId} FOR UPDATE`;
      const item = await tx.operationalSighting.findFirst({ where: { id: sightingId, caseId: null, details: { not: null } } });
      if (!item?.details) throw new NotFoundError();
      await lockStaffGrant(tx, user, item.jurisdictionKey, 'REVIEW', false);
      await lockStaffGrant(tx, user, item.jurisdictionKey, 'LOCATION', false);
      await tx.caseCustodyEvent.create({ data: { actorId: user.id, operationalSightingId: sightingId, action: 'READ_UNLINKED_SIGHTING' } });
      return { details: openCase(item.details, `sighting/${sightingId}`),
        photo: item.pendingPhoto && openCase(item.pendingPhoto, `sighting/${sightingId}/photo`) };
    });
    res.json({ success: true, data });
  });

  router.patch('/sightings/:sightingId', authorize('ADMIN', 'OPERATOR'), async (req, res) => {
    const policy = operationalCasePolicy();
    const sightingId = parseCase(id, req.params.sightingId);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM operational_sightings WHERE id = ${sightingId} FOR UPDATE`;
      const item = await tx.operationalSighting.findFirst({ where: { id: sightingId, caseId: null } });
      if (!item) throw new NotFoundError();
      await lockStaffGrant(tx, user, item.jurisdictionKey, 'CASE_RETAIN', false);
      if (item.status === 'EXPIRED') return { id: sightingId, status: item.status };
      if (item.createdAt.getTime() > Date.now() - policy.retentionDays * 86_400_000) {
        throw new ConflictError('The retention window has not elapsed.');
      }
      await tx.caseCustodyEvent.create({ data: { actorId: user.id, operationalSightingId: sightingId, action: 'PURGE_UNLINKED_SIGHTING' } });
      return tx.operationalSighting.update({ where: { id: sightingId },
        data: { details: null, pendingPhoto: null, digest: null, status: 'EXPIRED' }, select: { id: true, status: true } });
    });
    res.json({ success: true, data });
  });

  router.get('/compensation-export', authorize('ADMIN', 'OPERATOR'), async (req, res) => {
    operationalCasePolicy();
    const { jurisdiction, status, cursor } = parseCase(exportInput, req.query);
    const user = req.user!;
    const result = await db().$transaction(async tx => {
      await lockStaffGrant(tx, user, jurisdiction, 'READ', false);
      await lockStaffGrant(tx, user, jurisdiction, 'CASE_DECIDE', false);
      const where: Prisma.OperationalCaseWhereInput = { kind: 'COMPENSATION', jurisdictionKey: jurisdiction,
        status, purgedAt: null };
      if (cursor && !await tx.operationalCase.count({ where: { ...where, id: cursor } })) throw new NotFoundError();
      const rows = await tx.operationalCase.findMany({ where, take: 101, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(cursor && { cursor: { id: cursor }, skip: 1 }), select: {
          id: true, reference: true, status: true, category: true, policyVersion: true,
          currency: true, approvedMinor: true, createdAt: true
        } });
      const page = rows.slice(0, 100);
      const exportId = randomUUID();
      if (page.length) await tx.caseCustodyEvent.createMany({ data: page.map(row => ({
        operationalCaseId: row.id, actorId: user.id, action: 'EXPORT_CASE_METADATA', resourceId: exportId
      })) });
      return { exportId, jurisdiction, items: page.map(({ id: _id, ...item }) => item),
        nextCursor: rows.length > 100 ? page[page.length - 1].id : null };
    });
    res.json({ success: true, data: result });
  });

  router.get('/:id', async (req, res) => {
    const policy = operationalCasePolicy();
    const caseId = parseCase(id, req.params.id);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const item = await lockCase(tx, caseId);
      const role = await access(tx, item, user);
      const scoped = role === 'QUEUE';
      const reviewer = role === 'REVIEWER' || role === 'AUTHORITY';
      const owner = role === 'OWNER';
      const responder = role === 'RESPONDER';
      let details = !scoped && item.details ? openCase(item.details, `${item.id}/details`) : undefined;
      if (details && responder) {
        const { name, age, physicalDescription, clothing, distinguishingMarks, location, lastSeenAt } = details;
        details = { name, age, physicalDescription, clothing, distinguishingMarks, location, lastSeenAt };
      }
      if (details && role === 'AUTHORITY') {
        const { schemeFields: _restricted, ...permitted } = details;
        details = permitted;
      }
      const changes = await tx.operationalCaseChange.findMany({
        where: { caseId, ...(responder && { action: { in: ['ASSIGN_SEARCH', 'SEARCH_UPDATE', 'PROPOSE_MATCH'] } }) },
        orderBy: { revision: 'desc' }, take: 100
      });
      const sightingWhere = { caseId, ...(reviewer ? {} : { authorId: user.id }) };
      const sightings = scoped || item.purgedAt ? [] : await tx.operationalSighting.findMany({
        where: sightingWhere, orderBy: { createdAt: 'desc' }, take: 50
      });
      const evidenceWhere = await evidenceScope(tx, item, user, role);
      const files = evidenceWhere ? await tx.caseDocument.findMany({
        where: evidenceWhere, select: evidenceSelect, orderBy: { createdAt: 'desc' }, take: 50
      }) : [];
      const related = reviewer && item.duplicateKey ? await tx.operationalCase.findMany({
        where: { id: { not: caseId }, kind: item.kind, jurisdictionKey: item.jurisdictionKey, duplicateKey: item.duplicateKey },
        select: { id: true, reference: true, status: true }, take: 20
      }) : [];
      const record = await tx.operationalCase.findUniqueOrThrow({ where: { id: caseId }, select: caseSelect });
      await caseAudit(tx, item, user, scoped ? 'READ_CASE_QUEUE' : 'READ_PRIVATE_CASE');
      const citizenActions = ['REQUEST_INFORMATION', 'APPROVE', 'REJECT', 'REJECT_CASE', 'START_DISBURSEMENT', 'CLOSE', 'REOPEN'];
      const grants = staffRole(user) && await tx.staffJurisdictionGrant.findMany({
        where: { userId: user.id, role: staffRole(user), jurisdictionKey: item.jurisdictionKey, ...activeGrant(new Date()) },
        select: { permission: true }
      });
      let settlement;
      if (!item.purgedAt && item.disbursementKey && ['PAID', 'CLOSED'].includes(item.status) &&
          (owner || reviewer || (grants && grants.some(grant => grant.permission === 'CASE_PAYMENT')))) {
        if (scoped) await lockStaffGrant(tx, user, item.jurisdictionKey, 'CASE_PAYMENT', false);
        settlement = await tx.operationalCaseSettlement.findUnique({ where: { caseId }, select: {
          source: true, reference: true, amountMinor: true, currency: true, settledAt: true, receivedAt: true
        } });
        if (settlement) await caseAudit(tx, item, user, 'READ_CASE_SETTLEMENT');
      }
      const actions = availableActions(item).filter(a => {
        if (owner) return a.actor === 'OWNER';
        if (responder) return a.actor === 'RESPONDER';
        if (a.actor === 'REVIEW' && role !== 'REVIEWER') return false;
        if (a.actor === 'CASE_DECIDE' && (role !== 'AUTHORITY' || user.id === item.verificationId)) return false;
        return Boolean(grants && grants.some(grant => grant.permission === a.actor));
      });
      const reviewers = grants && grants.some(grant => grant.permission === 'ASSIGN') ? await tx.user.findMany({
        where: { id: { notIn: [item.ownerId, ...(item.authorityId ? [item.authorityId] : [])] }, isActive: true,
          OR: (['ADMIN', 'OPERATOR'] as const).map(role => ({ role, AND: (['READ', 'LOCATION', 'REVIEW'] as const).map(permission =>
            ({ jurisdictionGrants: { some: { role, permission, jurisdictionKey: item.jurisdictionKey, ...activeGrant(new Date()) } } })) })) },
        select: { id: true, displayName: true }, take: 100
      }) : [];
      return { ...record, details, files, related, reviewers, settlement, reviewerId: staffRole(user) ? item.reviewerId : undefined, actions,
        schemeDocuments: item.kind === 'COMPENSATION' && item.policyVersion === policy.version && (role === 'REVIEWER' || owner)
          ? policy.scheme?.documents : undefined,
        sightings: sightings.map(s => ({ id: s.id, status: s.status, createdAt: s.createdAt,
          details: s.details && (reviewer || s.authorId === user.id) ? openCase(s.details, `sighting/${s.id}`) : undefined })),
        changes: changes.map(c => {
          const allowed = reviewer || (owner && (c.actorId === user.id || citizenActions.includes(c.action)));
          const payload = c.payload && allowed ? openCase(c.payload, `${caseId}/change/${c.revision}`) : undefined;
          return { revision: c.revision, action: c.action, status: c.status, policyVersion: c.policyVersion, createdAt: c.createdAt,
            actorId: reviewer ? c.actorId : undefined, review: reviewer ? payload : undefined,
            reason: owner && citizenActions.includes(c.action) ? payload?.reason : undefined,
            requestedDocumentKeys: owner && c.action === 'REQUEST_INFORMATION' ? payload?.documentKeys : undefined };
        }) };
    });
    res.json({ success: true, data });
  });

  router.patch('/:id', async (req, res) => {
    const policy = operationalCasePolicy();
    const caseId = parseCase(id, req.params.id);
    const input = parseCase(actionInput, req.body);
    const user = req.user!;
    const digest = caseDigest(input);
    const data = await db().$transaction(async tx => {
      const item = await lockCase(tx, caseId);
      const previous = await tx.operationalCaseChange.findUnique({ where: { caseId_requestId: { caseId, requestId: input.requestId } } });
      if (previous && previous.actorId !== user.id) throw new NotFoundError();
      if (previous) {
        await access(tx, item, user);
        if (previous.digest !== digest) throw new ConflictError('Request ID has different action details.');
        return { id: item.id, reference: item.reference, status: previous.status, revision: previous.revision };
      }
      if (item.revision !== input.revision) {
        await access(tx, item, user);
        throw new ConflictError('The case changed. Refresh before retrying.');
      }
      const update = await caseTransition(tx, item, user, input, policy);
      if (input.action === 'LINK_SIGHTING') {
        const sightingId = input.subjectId;
        if (!sightingId) throw new ValidationError('Choose an unlinked sighting.');
        await tx.$queryRaw`SELECT id FROM operational_sightings WHERE id = ${sightingId} FOR UPDATE`;
        const sighting = await tx.operationalSighting.findFirst({ where: { id: sightingId, caseId: null,
          jurisdictionKey: item.jurisdictionKey, status: 'UNVERIFIED', authorId: { not: user.id } } });
        if (!sighting) throw new NotFoundError();
        if (sighting.pendingPhoto) {
          const content = openCase(sighting.pendingPhoto, `sighting/${sightingId}/photo`);
          await addEvidence(tx, { caseId, uploaderId: sighting.authorId, content, sightingId, category: 'SIGHTING_PHOTO' });
        }
        await tx.operationalSighting.update({ where: { id: sightingId }, data: { caseId, pendingPhoto: null } });
      }
      const revision = item.revision + 1;
      const { requestId, action, ...fields } = input;
      await tx.operationalCaseChange.create({ data: { caseId, revision, requestId, digest, actorId: user.id, action,
        policyVersion: item.policyVersion, status: String(update.status),
        payload: action === 'PURGE' ? null : sealCase(fields, `${caseId}/change/${revision}`) } });
      try {
        return await tx.operationalCase.update({ where: { id: caseId }, data: update, select: caseSelect });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictError('A matching authorization or disbursement reference already exists.');
        }
        throw error;
      }
    });
    res.json({ success: true, data });
  });

  router.post('/sightings', authorize('CITIZEN', 'RESPONDER'), async (req, res) => {
    const policy = operationalCasePolicy();
    const { reference, ...fields } = req.body ?? {};
    const ref = parseCase(z.string().regex(/^MP-[A-F0-9]{32}$/).optional(), reference);
    const input = parseCase(sightingInput, fields);
    const { requestId, photo, ...details } = input;
    const jpeg = photo ? await sanitizedPhoto(photo) : undefined;
    const digest = caseDigest({ ...details, photo });
    const area = locateCase(policy, details.location.latitude, details.location.longitude);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const match = ref && await tx.operationalCase.findUnique({ where: { reference: ref }, select: { id: true } });
      if ((ref && !match) || (!ref && user.role === 'RESPONDER')) throw new NotFoundError();
      const item = match ? await lockCase(tx, match.id) : null;
      const old = await tx.operationalSighting.findFirst({ where: { OR: [{ id: requestId },
        { authorId: user.id, jurisdictionKey: area, digest }] } });
      if (old) {
        if (old.authorId !== user.id) throw new NotFoundError();
        if (old.digest !== digest || (ref && old.caseId && old.caseId !== item?.id)) {
          throw new ConflictError('A matching or conflicting sighting already exists.');
        }
        return { id: old.id, status: old.status };
      }
      if (item && (!activeMissingStates.includes(item.status) ||
          (user.role === 'RESPONDER' && !await assignedResponder(tx, item, user)))) throw new NotFoundError();
      if (item && area !== item.jurisdictionKey) throw new ValidationError('Sighting is outside the case jurisdiction.');
      if (await tx.operationalSighting.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } }) >= 15) {
        throw new AppError(429, 'SIGHTING_LIMIT', 'Sighting limit reached. Try again later.');
      }
      const sighting = await tx.operationalSighting.create({ data: {
        id: requestId, caseId: item?.id, authorId: user.id, status: 'UNVERIFIED', digest, jurisdictionKey: area,
        details: sealCase(details, `sighting/${requestId}`),
        pendingPhoto: jpeg && !item ? sealCase(jpeg, `sighting/${requestId}/photo`) : undefined
      }, select: { id: true, status: true } });
      if (jpeg && item) await addEvidence(tx, { caseId: item.id, uploaderId: user.id, content: jpeg, sightingId: requestId, category: 'SIGHTING_PHOTO' });
      if (item) await caseAudit(tx, item, user, 'SUBMIT_SIGHTING', requestId);
      else await tx.caseCustodyEvent.create({ data: { actorId: user.id, operationalSightingId: requestId, action: 'SUBMIT_UNLINKED_SIGHTING' } });
      await queueNotice(tx, requestId, 'PRIVATE_CASE_SIGHTING_SUBMITTED', { owner: user.id });
      const grantWhere = { jurisdictionKey: area, ...activeGrant(new Date()) };
      const handlers = item?.reviewerId ? await tx.staffJurisdictionGrant.findMany({
        where: { ...grantWhere, userId: item.reviewerId, permission: 'REVIEW' }, select: { userId: true }
      }) : await tx.staffJurisdictionGrant.findMany({
        where: { ...grantWhere, permission: 'NOTIFY', user: { isActive: true } }, select: { userId: true }, take: 100
      });
      for (const handler of handlers) {
        await queueNotice(tx, requestId, 'PRIVATE_CASE_SIGHTING_SUBMITTED', { owner: handler.userId });
      }
      return sighting;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
    res.json({ success: true, data: { ...data, clientRequestId: requestId } });
  });

  router.post('/:id/evidence', async (req, res) => {
    const policy = operationalCasePolicy();
    const caseId = parseCase(id, req.params.id);
    const input = parseCase(evidenceInput, req.body);
    const user = req.user!;
    const pdf = input.mediaType === 'application/pdf';
    const image = input.mediaType === 'image/jpeg';
    const digest = image ? undefined : caseDigest(input.content);
    async function reviewUpload(tx: CaseTx, prepared?: string, evidenceDigest = digest) {
      const item = await lockCase(tx, caseId);
      const role = await access(tx, item, user);
      if (role === 'QUEUE' || role === 'AUTHORITY' || item.purgedAt || ['CLOSED', 'PAYMENT_PROCESSING', 'PAID', 'REUNITED'].includes(item.status)) throw new NotFoundError();
      let category = role === 'RESPONDER' || role === 'REVIEWER' ? (input.mediaType === 'image/jpeg' ? 'FIELD_PHOTO' : 'FIELD_TEXT')
        : (input.mediaType === 'image/jpeg' ? 'CASE_PHOTO' : 'CASE_TEXT');
      if (input.documentKey) {
        const document = policy.scheme?.documents.find(document => document.key === input.documentKey);
        const format = pdf ? 'PDF' : input.mediaType === 'image/jpeg' ? 'IMAGE' : 'TEXT';
        if (role !== 'OWNER' || item.kind !== 'COMPENSATION' || item.policyVersion !== policy.version || !document ||
            document.format !== format) {
          throw new ValidationError('Choose a configured document type and use its required format.');
        }
        category = schemeDocumentCategory(document);
      }
      const old = await tx.caseDocument.findUnique({ where: { id: input.requestId } });
      if (old) {
        if (old.operationalCaseId !== caseId || old.uploaderId !== user.id) throw new NotFoundError();
        if (old.category !== category) throw new ConflictError('Request ID has different evidence.');
        if (evidenceDigest === undefined) return null;
        if (old.digest !== evidenceDigest) throw new ConflictError('Request ID has different evidence.');
        return { id: old.id, category: old.category, version: old.version, createdAt: old.createdAt };
      }
      if (pdf && item.verificationId && item.status !== 'INFORMATION_REQUIRED') {
        throw new ConflictError('The reviewer must reopen evidence collection before a PDF can be replaced.');
      }
      if (await tx.caseDocument.count({ where: { operationalCaseId: caseId, sightingId: null } }) >= 25) {
        throw new ConflictError('Case evidence limit reached.');
      }
      if (prepared === undefined || evidenceDigest === undefined) return null;
      const record = await addEvidence(tx, { id: input.requestId, caseId, uploaderId: user.id, content: prepared, category, digest: evidenceDigest });
      await caseAudit(tx, item, user, 'ADD_CASE_EVIDENCE', record.id);
      return record;
    }
    // Validate case custody before expensive parsing and recheck under the commit lock.
    let data = await db().$transaction(tx => reviewUpload(tx, pdf || image ? undefined : input.content));
    if (!data && (pdf || image)) {
      const prepared = image ? await sanitizedPhoto(input.content)
        : JSON.stringify(await extractCasePdf(decodeCasePdf(input.content)));
      data = await db().$transaction(tx => reviewUpload(tx, prepared, image ? caseDigest(prepared) : digest));
    }
    res.json({ success: true, data });
  });

  router.get('/:id/evidence/:documentId', async (req, res) => {
    operationalCasePolicy();
    const caseId = parseCase(id, req.params.id);
    const documentId = parseCase(id, req.params.documentId);
    const user = req.user!;
    const data = await db().$transaction(async tx => {
      const item = await lockCase(tx, caseId);
      const role = await access(tx, item, user);
      const where = await evidenceScope(tx, item, user, role);
      const doc = where && await tx.caseDocument.findFirst({ where: { AND: [where, { id: documentId }] } });
      if (!doc) throw new NotFoundError();
      const content = openCase(doc.envelope, `${caseId}/file/${documentId}`);
      await caseAudit(tx, item, user, 'READ_CASE_EVIDENCE', doc.id);
      if (doc.category.endsWith('_PDF')) {
        return { mediaType: 'application/vnd.resq.pdf-extraction+json', extraction: JSON.parse(content), reviewRequired: true };
      }
      return { content, mediaType: doc.category.endsWith('PHOTO') ? 'image/jpeg' : 'text/plain' };
    });
    res.json({ success: true, data });
  });
  return router;
}

async function evidenceScope(tx: CaseTx, item: OperationalCase, user: AuthUser, role: string): Promise<Prisma.CaseDocumentWhereInput | null> {
  if (role === 'QUEUE' || item.purgedAt) return null;
  if (role === 'RESPONDER') {
    const details = item.details && openCase(item.details, `${item.id}/details`);
    const allowedPhoto = details && details.age >= 18 && !details.vulnerable && item.guardianVerified;
    return { operationalCaseId: item.id, OR: [{ uploaderId: user.id }, ...(allowedPhoto ? [{ category: 'CASE_PHOTO' }] : [])] };
  }
  if (role === 'OWNER') return { operationalCaseId: item.id, uploaderId: user.id };
  await lockStaffGrant(tx, user, item.jurisdictionKey, 'LOCATION', false);
  if (role === 'AUTHORITY') return { operationalCaseId: item.id, category: { not: { startsWith: 'P_' } } };
  return { operationalCaseId: item.id };
}
