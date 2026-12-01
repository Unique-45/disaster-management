import { createHash } from 'node:crypto';
import { Router } from 'express';
import { IncidentType, type Prisma, type PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { assessmentState, groundAssessmentsEnabled } from '../services/groundAssessment.service.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const uuid = z.string().uuid();
const date = z.string().datetime({ offset: true }).transform(value => new Date(value));
const submission = z.object({
  clientSubmissionId: uuid,
  type: z.nativeEnum(IncidentType),
  description: z.string().trim().min(10).max(2000),
  observedAt: date,
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracyMeters: z.number().min(0).max(10000).nullable(),
    capturedAt: date
  }).strict().nullable(),
  imageBase64: z.string().max(800_000).regex(/^[A-Za-z0-9+/]+={0,2}$/).nullable()
}).strict();
const review = z.object({
  revision: z.number().int().positive(),
  status: z.enum(['VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNABLE_TO_VERIFY', 'CONFIRMED_FALSE']),
  citizenReason: z.string().trim().min(3).max(500).optional(),
  notes: z.string().trim().min(3).max(2000),
  incidentId: uuid.nullable(),
  relatedId: uuid.nullable()
}).strict();
const omit = { imageJpeg: true, submissionDigest: true } as const;
const citizenFields = {
  id: true, clientSubmissionId: true, type: true, description: true,
  observedAt: true, status: true, createdAt: true, updatedAt: true,
  reviews: { orderBy: { revision: 'desc' }, take: 1, select: { citizenReason: true, createdAt: true, status: true } },
  assessmentAt: true, assessmentFailedAt: true, assessmentLeaseUntil: true
} as const;
function publicGroundReport<T extends Parameters<typeof assessmentState>[0]>(row: T) {
  const { assessmentFailedAt, assessmentLeaseUntil, ...fields } = row;
  return { ...fields, assessmentState: assessmentState({ assessmentAt: row.assessmentAt, assessmentFailedAt, assessmentLeaseUntil }) };
}

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError('Check the ground report fields.', result.error.issues.map(issue => ({
      field: issue.path.join('.'), message: issue.message
    })));
  }
  return result.data;
}

async function cleanImage(imageBase64: string) {
  try {
    const input = Buffer.from(imageBase64, 'base64');
    if (input.length > 600_000 || input.toString('base64') !== imageBase64 ||
        !(input.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
          input.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))) {
      throw new Error('Unsupported image');
    }
    const decoder = sharp(input, { failOn: 'warning', limitInputPixels: 12_000_000 });
    const meta = await decoder.metadata();
    if (meta.format !== 'png' && meta.format !== 'jpeg') throw new Error('Unsupported image');
    return await decoder.autoOrient().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new ValidationError('Use a valid JPEG or PNG image no larger than 600 KB.');
  }
}

export function createGroundReportsRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const access = [optionalAuthenticate, requireAuth];
  const owner = [...access, authorize('CITIZEN')];
  const admin = [...access, authorize('ADMIN')];

  router.use(['/ground-reports', '/operations/ground-reports', '/rescue-ground-reports'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!groundAssessmentsEnabled()) {
      return next(new ServiceUnavailableError('Ground reporting is unavailable in this environment.'));
    }
    next();
  });

  router.post('/ground-reports', ...owner, async (req, res) => {
    const input = parse(submission, req.body);
    const { clientSubmissionId, type, description, observedAt, location, imageBase64 } = input;
    if (observedAt.getTime() > Date.now() + 120_000 ||
        (location && location.capturedAt.getTime() > Date.now() + 120_000)) {
      throw new ValidationError('The observation and location timestamps cannot be in the future.');
    }
    const reporterId = req.user!.id;
    const submissionDigest = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const key = { reporterId_clientSubmissionId: { reporterId, clientSubmissionId } };
    const prior = await db().groundReport.findUnique({ where: key, omit: { imageJpeg: true } });
    if (prior && prior.submissionDigest !== submissionDigest) {
      throw new ConflictError('This submission ID already belongs to different evidence.');
    }
    const imageJpeg = !prior && imageBase64 ? new Uint8Array(await cleanImage(imageBase64)) : null;
    const stored = prior ? { report: prior, duplicate: true } : await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${reporterId} FOR UPDATE`;
      const existing = await tx.groundReport.findUnique({ where: key, omit: { imageJpeg: true } });
      if (existing) {
        if (existing.submissionDigest !== submissionDigest) {
          throw new ConflictError('This submission ID already belongs to different evidence.');
        }
        return { report: existing, duplicate: true };
      }
      const recent = await tx.groundReport.count({ where: { reporterId, createdAt: { gte: new Date(Date.now() - 600_000) } } });
      if (recent >= 10) throw new AppError(429, 'GROUND_REPORT_LIMIT', 'Ground report limit reached. Try again later.');
      const report = await tx.groundReport.create({
        data: {
          reporterId, clientSubmissionId, submissionDigest, type, description, observedAt,
          latitude: location?.latitude, longitude: location?.longitude,
          locationAccuracyM: location?.accuracyMeters, locationCapturedAt: location?.capturedAt,
          imageJpeg
        },
        omit: { imageJpeg: true }
      });
      return { report, duplicate: false };
    });

    const saved = await db().groundReport.findUniqueOrThrow({
      where: { id: stored.report.id }, select: citizenFields
    });
    res.status(stored.duplicate ? 200 : 201).json({
      success: true, data: { ...publicGroundReport(saved), committed: true, duplicate: stored.duplicate }, requestId: res.locals.requestId
    });
  });

  router.get('/ground-reports', ...owner, async (req, res) => {
    const items = await db().groundReport.findMany({
      where: { reporterId: req.user!.id }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 50,
      select: citizenFields
    });
    res.json({ success: true, data: { items: items.map(publicGroundReport) }, requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports', ...admin, async (req, res) => {
    const status = req.query.status === undefined ? undefined : parse(z.enum(['RECEIVED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNABLE_TO_VERIFY', 'CONFIRMED_FALSE']), req.query.status);
    const items = await db().groundReport.findMany({
      where: { status }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 100, omit
    });
    res.json({ success: true, data: { items: items.map(publicGroundReport) }, requestId: res.locals.requestId });
  });

  router.post('/operations/ground-reports/:id/assess', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const report = await db().groundReport.findUnique({ where: { id }, omit });
    if (!report) throw new NotFoundError('Ground report was not found.');
    if (!report.assessmentAt) {
      const now = new Date();
      await db().groundReport.updateMany({
        where: { id, assessmentAt: null, OR: [{ assessmentLeaseUntil: null }, { assessmentLeaseUntil: { lte: now } }] },
        data: { assessmentAttempts: 0, assessmentFailedAt: null, assessmentLeaseUntil: null, assessmentRetryAt: null }
      });
    }
    const saved = await db().groundReport.findUniqueOrThrow({ where: { id }, omit });
    res.status(saved.assessmentAt ? 200 : 202).json({
      success: true, data: publicGroundReport(saved), requestId: res.locals.requestId
    });
  });

  router.get('/operations/ground-reports/:id/image', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const row = await db().groundReport.findUnique({ where: { id }, select: { imageJpeg: true } });
    if (!row?.imageJpeg) throw new NotFoundError('No image is available for this ground report.');
    console.info(JSON.stringify({ event: 'ground_report_image_read', actorId: req.user!.id, requestId: res.locals.requestId }));
    res.json({
      success: true, data: { jpegBase64: Buffer.from(row.imageJpeg).toString('base64') }, requestId: res.locals.requestId
    });
  });

  router.get('/operations/ground-reports/:id/history', ...admin, async (req, res) => {
    const reportId = parse(uuid, req.params.id);
    const items = await db().groundReportReview.findMany({ where: { reportId }, orderBy: { revision: 'desc' }, take: 50 });
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });

  router.patch('/operations/ground-reports/:id/review', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const input = parse(review, req.body);
    if (input.status === 'CONFIRMED_FALSE' && !input.citizenReason) {
      throw new ValidationError('Explain the false finding to the contributor and document the supporting evidence in the review notes.');
    }
    if (input.relatedId === id) throw new ValidationError('Choose a different report as related evidence.');
    if (input.status !== 'VERIFIED' && input.incidentId) {
      throw new ValidationError('Only verified evidence can be linked to an incident.');
    }
    const saved = await db().$transaction(async tx => {
      const source = await tx.groundReport.findUnique({ where: { id }, select: { reporterId: true } });
      if (!source) throw new NotFoundError('Ground report was not found.');
      if (source.reporterId === req.user!.id) {
        console.warn(JSON.stringify({ event: 'ground_report_self_review_denied', actorId: req.user!.id, reportId: id }));
        throw new ForbiddenError('An independent reviewer is required.');
      }
      if (input.incidentId) {
        const incident = await tx.incidentReport.findFirst({
          where: { id: input.incidentId, verificationStatus: 'VERIFIED' }, select: { id: true }
        });
        if (!incident) throw new ValidationError('Choose a verified incident.');
      }
      if (input.relatedId) {
        const linked = await tx.groundReport.findUnique({ where: { id: input.relatedId }, select: { id: true } });
        if (!linked) throw new ValidationError('The related report does not exist.');
      }
      const result = await tx.groundReport.updateMany({
        where: { id, revision: input.revision },
        data: { status: input.status, incidentId: input.incidentId, relatedId: input.relatedId, revision: { increment: 1 } }
      });
      if (result.count !== 1) throw new ConflictError('The report was updated or is unavailable. Refresh and try again.');
      await tx.groundReportReview.create({
        data: {
          reportId: id, revision: input.revision + 1, actorId: req.user!.id, status: input.status,
          notes: input.notes, citizenReason: input.citizenReason, incidentId: input.incidentId, relatedId: input.relatedId
        }
      });
      return tx.groundReport.findUniqueOrThrow({ where: { id }, omit });
    });
    res.json({ success: true, data: publicGroundReport(saved), requestId: res.locals.requestId });
  });

  router.get('/rescue-ground-reports/:incidentId', ...access, authorize('RESPONDER'), async (req, res) => {
    const incidentId = parse(uuid, req.params.incidentId);
    const rescueTeamId = req.user!.rescueTeamId;
    const scope: Prisma.GroundReportWhereInput = {
      incidentId, status: 'VERIFIED',
      incident: {
        verificationStatus: 'VERIFIED',
        rescueAssignments: {
          some: { rescueTeamId: rescueTeamId ?? '', status: { in: ['ASSIGNED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] } }
        }
      }
    };
    const items = rescueTeamId ? await db().groundReport.findMany({
      where: scope, select: { id: true, type: true, description: true, observedAt: true },
      orderBy: { createdAt: 'desc' }, take: 25
    }) : [];
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });
  return router;
}
