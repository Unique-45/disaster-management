import { Prisma, type PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { jurisdictionScope, lockStaffGrant } from '../services/jurisdiction.service.js';
import { ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const weekMs = 7 * 24 * 60 * 60 * 1000;
const dayMs = weekMs / 7;
const scopeKey = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const readQuery = z.object({
  jurisdiction: scopeKey,
  weeksAgo: z.enum(['1', '2', '3', '4']).default('1')
}).strict();
const activityQuery = z.object({
  jurisdiction: scopeKey,
  action: z.enum(['VIEW', 'EXPORT']).optional(),
  days: z.enum(['7', '30', '90']).default('30'),
  before: z.string().uuid().optional()
}).strict();
const sourceIds = ['reports', 'sos', 'ground', 'assignments', 'assistance', 'missingPerson',
  'compensation', 'wallet', 'accountActivity', 'privilegedAccountActivity'] as const;
const policySchema = z.object({
  version: z.string().regex(/^[A-Za-z0-9._-]{1,64}$/),
  jurisdictionCoverage: z.record(scopeKey, z.string().date()),
  sources: z.array(z.enum(sourceIds)).nonempty(),
  minimumSubjects: z.number().int().min(5).max(100).default(5),
  accessRetentionDays: z.number().int().min(30).max(3650).default(365)
}).strict();

function analyticsPolicy() {
  let value: unknown;
  try { value = JSON.parse(process.env.RESQ_ANALYTICS_POLICY ?? 'null'); } catch { /* invalid policy */ }
  const parsed = policySchema.safeParse(value);
  if (!parsed.success) throw new ServiceUnavailableError('Operational analytics policy is unavailable.');
  return parsed.data;
}

function reportingWindow(weeksAgo: number, now: Date) {
  const monday = new Date(now);
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const start = new Date(monday.getTime() - weeksAgo * weekMs);
  return { start, end: new Date(start.getTime() + weekMs) };
}

function sources(jurisdiction: string, start: Date, end: Date) {
  const during = (column: Prisma.Sql) => Prisma.sql`${column} >= ${start} AND ${column} < ${end}`;
  const incidentScope = Prisma.sql`i.jurisdictionKey = ${jurisdiction}`;
  const reports = Prisma.sql`FROM incident_reports i WHERE ${incidentScope}
    AND ${during(Prisma.sql`i.receivedAt`)}`;
  const cases = Prisma.sql`FROM operational_cases c WHERE c.jurisdictionKey = ${jurisdiction}
    AND c.purgedAt IS NULL AND ${during(Prisma.sql`c.createdAt`)}`;
  return {
    reports: { label: 'Standard incident reports', source: 'Incident intake and human verification',
      groups: ['Verified', 'Other'], query: Prisma.sql`
        SELECT IF(i.verificationStatus = 'VERIFIED', 'Verified', 'Other') AS label,
          COUNT(*) AS records, COUNT(DISTINCT i.reporterId) AS subjects ${reports}
        AND i.reportKind = 'STANDARD' GROUP BY label` },
    sos: { label: 'SOS requests', source: 'Incident intake and human verification',
      groups: ['Verified', 'Other'], query: Prisma.sql`
        SELECT IF(i.verificationStatus = 'VERIFIED', 'Verified', 'Other') AS label,
          COUNT(*) AS records, COUNT(DISTINCT i.reporterId) AS subjects ${reports}
        AND i.reportKind = 'QUICK_SOS' GROUP BY label` },
    ground: { label: 'Ground reports', source: 'Ground intake, human review and advisory assessment',
      groups: ['Verified', 'Other with advisory assessment', 'Other without advisory assessment'], query: Prisma.sql`
        SELECT CASE WHEN g.status = 'VERIFIED' THEN 'Verified'
          WHEN g.assessmentAt IS NOT NULL THEN 'Other with advisory assessment'
          ELSE 'Other without advisory assessment' END AS label,
          COUNT(*) AS records, COUNT(DISTINCT g.reporterId) AS subjects
        FROM ground_reports g LEFT JOIN incident_reports i ON i.id = g.incidentId
        WHERE (i.jurisdictionKey = ${jurisdiction} OR (g.incidentId IS NULL AND g.communityJurisdiction = ${jurisdiction}))
          AND ${during(Prisma.sql`g.createdAt`)} GROUP BY label` },
    assignments: { label: 'Rescue assignments', source: 'Assignment records linked to in-scope incidents',
      groups: ['Recorded'], query: Prisma.sql`
        SELECT 'Recorded' AS label, COUNT(*) AS records, COUNT(DISTINCT i.reporterId) AS subjects
        FROM rescue_assignments a JOIN incident_reports i ON i.id = a.incidentId
        WHERE ${incidentScope} AND ${during(Prisma.sql`a.assignedAt`)}` },
    assistance: { label: 'Emergency assistance offers', source: 'Offer records linked to in-scope incidents',
      groups: ['Recorded'], query: Prisma.sql`
        SELECT 'Recorded' AS label, COUNT(*) AS records, COUNT(DISTINCT i.reporterId) AS subjects
        FROM assistance_offers a JOIN incident_reports i ON i.id = a.incidentId
        WHERE ${incidentScope} AND ${during(Prisma.sql`a.createdAt`)}` },
    missingPerson: { label: 'Missing-person cases', source: 'Operational case intake',
      groups: ['Recorded'], query: Prisma.sql`
        SELECT 'Recorded' AS label, COUNT(*) AS records, COUNT(DISTINCT c.ownerId) AS subjects
        ${cases} AND c.kind = 'MISSING_PERSON'` },
    compensation: { label: 'Compensation cases', source: 'Operational case intake',
      groups: ['Recorded'], query: Prisma.sql`
        SELECT 'Recorded' AS label, COUNT(*) AS records, COUNT(DISTINCT c.ownerId) AS subjects
        ${cases} AND c.kind = 'COMPENSATION'` },
    wallet: { label: 'Wallet review outcomes', source: 'Scoped wallet ledger entries',
      groups: ['Credit', 'Penalty or correction'], query: Prisma.sql`
        SELECT IF(w.kind IN ('CREDIT','GROUND_CREDIT'), 'Credit', 'Penalty or correction') AS label,
          COUNT(*) AS records, COUNT(DISTINCT w.userId) AS subjects
        FROM community_rewards w
        LEFT JOIN ground_reports g ON g.id = w.groundReportId
        LEFT JOIN community_matches m ON m.id = w.matchId
        LEFT JOIN community_listings r ON r.id = m.requestId
        LEFT JOIN community_listings o ON o.id = m.offerId
        WHERE ${during(Prisma.sql`w.createdAt`)} AND
          (g.communityJurisdiction = ${jurisdiction} OR
           (r.communityJurisdiction = ${jurisdiction} AND o.communityJurisdiction = ${jurisdiction})) GROUP BY label` },
    accountActivity: { label: 'Staff incident actions', source: 'Incident history attributed to staff accounts',
      groups: ['Recorded'], query: Prisma.sql`
        SELECT 'Recorded' AS label, COUNT(*) AS records, COUNT(DISTINCT h.changedByUserId) AS subjects
        FROM incident_status_history h JOIN incident_reports i ON i.id = h.incidentId
        JOIN users u ON u.id = h.changedByUserId
        WHERE ${incidentScope} AND u.role IN ('ADMIN','OPERATOR','RESPONDER')
          AND ${during(Prisma.sql`h.createdAt`)}` },
    privilegedAccountActivity: { label: 'Managed staff account activity', source: 'Scoped privileged access audit',
      groups: ['MFA sign-in', 'Rejected MFA', 'Account lifecycle'], query: Prisma.sql`
        SELECT CASE WHEN p.action = 'MFA_SIGN_IN' THEN 'MFA sign-in'
          WHEN p.action = 'MFA_REJECTED' THEN 'Rejected MFA' ELSE 'Account lifecycle' END AS label,
          COUNT(*) AS records, COUNT(DISTINCT p.userId) AS subjects
        FROM privileged_access_events p WHERE p.jurisdictionKey = ${jurisdiction}
          AND p.action <> 'HISTORY_VIEWED' AND ${during(Prisma.sql`p.occurredAt`)} GROUP BY label` }
  };
}

export function analyticsRouter(prisma?: PrismaClient) {
  const router = Router();
  const access = [optionalAuthenticate, requireAuth, authorize('ADMIN')];
  const db = () => prisma ?? getPrismaClient();
  router.get('/scopes', ...access, async (req, res) => {
    const policy = analyticsPolicy();
    const scope = await jurisdictionScope(db(), req.user, 'ANALYTICS', false);
    const items = [...new Set(scope.jurisdictionKey?.in)]
      .filter(key => Object.hasOwn(policy.jurisdictionCoverage, key)).sort();
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });
  router.get('/activity', ...access, async (req, res) => {
    const parsed = activityQuery.safeParse(req.query);
    if (!parsed.success) throw new ValidationError('Select a valid analytics jurisdiction, time range, action and cursor.');
    const policy = analyticsPolicy();
    const { jurisdiction, action, days, before } = parsed.data;
    const data = await db().$transaction(async tx => {
      await lockStaffGrant(tx, req.user!, jurisdiction, 'ANALYTICS', false);
      if (!Object.hasOwn(policy.jurisdictionCoverage, jurisdiction)) {
        throw new ServiceUnavailableError('Analytics coverage is unavailable for this jurisdiction.');
      }
      const now = new Date();
      const where: Prisma.AnalyticsAccessWhereInput = {
        actorId: req.user!.id, jurisdictionKey: jurisdiction, action,
        accessedAt: { gte: new Date(now.getTime() - Number(days) * dayMs), lte: now },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }]
      };
      const cursor = before ? await tx.analyticsAccess.findFirst({
        where: { ...where, id: before }, select: { id: true, accessedAt: true }
      }) : null;
      if (before && !cursor) throw new ValidationError('This activity page has expired. Reload from the first page.');
      const rows = await tx.analyticsAccess.findMany({
        where: cursor ? { AND: [where, { OR: [
          { accessedAt: { lt: cursor.accessedAt } },
          { accessedAt: cursor.accessedAt, id: { lt: cursor.id } }
        ] }] } : where,
        orderBy: [{ accessedAt: 'desc' }, { id: 'desc' }], take: 26,
        select: { id: true, action: true, policyVersion: true, periodStart: true, accessedAt: true, expiresAt: true }
      });
      const items = rows.slice(0, 25);
      return { items, nextCursor: rows.length > 25 ? items.at(-1)?.id : null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  router.get(['/', '/export'], ...access, async (req, res) => {
    const parsed = readQuery.safeParse(req.query);
    if (!parsed.success) throw new ValidationError('Select one jurisdiction and one of the four previous UTC weeks.');
    const policy = analyticsPolicy();
    const { jurisdiction, weeksAgo } = parsed.data;
    const action = req.path === '/' ? 'VIEW' : 'EXPORT';
    const generatedAt = new Date();
    const { start, end } = reportingWindow(Number(weeksAgo), generatedAt);
    const data = await db().$transaction(async tx => {
      await lockStaffGrant(tx, req.user!, jurisdiction, 'ANALYTICS', false);
      const coverage = Object.hasOwn(policy.jurisdictionCoverage, jurisdiction) ? policy.jurisdictionCoverage[jurisdiction] : undefined;
      if (!coverage) throw new ServiceUnavailableError('Analytics coverage is unavailable for this jurisdiction.');
      const catalog = sources(jurisdiction, start, end);
      const metrics = [];
      for (const id of sourceIds) {
        const { label, source, groups, query } = catalog[id];
        const available = policy.sources.includes(id) && start >= new Date(coverage);
        const rows = available ? await tx.$queryRaw<{ label: string; records: bigint; subjects: bigint }[]>(query) : [];
        const cells = groups.map(group => {
          const row = rows.find(item => item.label === group);
          const floor = row && Number(row.subjects) >= policy.minimumSubjects
            ? Math.floor(Number(row.records) / 5) * 5 : null;
          return { label: group, countBand: floor === null ? null : [floor, floor + 4] };
        });
        metrics.push({ id, label, source, availability: available ? 'AVAILABLE' : 'UNAVAILABLE', cells });
      }
      await tx.analyticsAccess.create({ data: {
        actorId: req.user!.id, jurisdictionKey: jurisdiction, action, periodStart: start,
        policyVersion: policy.version, accessedAt: generatedAt,
        expiresAt: new Date(generatedAt.getTime() + policy.accessRetentionDays * dayMs)
      } });
      return { jurisdiction, policyVersion: policy.version, periodStart: start, periodEnd: end, generatedAt, metrics };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    res.json({ success: true, data, requestId: res.locals.requestId });
  });
  return router;
}
