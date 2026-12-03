import { communityDeployment, communityRecordScope, lockGroundReviewer, requireCommunityAdmin, withinCommunityArea } from '../services/communityDeployment.js';
import { activeGrant } from '../services/jurisdiction.service.js';
import { groundPenalty, penaltyDecision, requireFalseFindingDelegate } from '../services/groundPenalty.service.js';
import { exerciseJurisdiction } from '../services/jurisdiction.service.js';
import { groundReward, readGroundRewardPolicy } from '../services/groundReward.service.js';
import { queueNotice, communicationEnabled } from '../services/communication.service.js';
import { createHash, randomUUID } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { IncidentType, type Prisma, type PrismaClient } from '@prisma/client';
import {
  maximumPhotoBase64Length, photoMetadata, protectGroundPhoto, readGroundPhoto, validateGroundPhotos
} from '../services/groundReportEvidence.js';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { assessmentState, groundAssessmentsEnabled } from '../services/groundAssessment.service.js';
import { authorize, optionalAuthenticate, requireAuth } from '../middleware/authenticate.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';

const uuid = z.string().uuid();
const date = z.string().datetime({ offset: true }).transform(value => new Date(value));
const submission = z.object({
  clientSubmissionId: uuid,
  responseToId: uuid.optional(),
  responseToRevision: z.number().int().positive().optional(),
  type: z.nativeEnum(IncidentType),
  description: z.string().refine(text => Array.from(text.trim()).length >= 10 && Array.from(text).length <= 2000,
    'Enter a description of 10–2000 characters.'),
  observedAt: date.nullable().optional(),
  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracyMeters: z.number().min(0).max(10000).nullable(),
    capturedAt: date
  }).strict().nullable().optional(),
  imageBase64: z.string().max(maximumPhotoBase64Length).nullable().optional(),
  imagesBase64: z.array(z.string().min(1).max(maximumPhotoBase64Length)).max(5).optional()
}).strict().refine(input => input.imageBase64 === undefined || input.imagesBase64 === undefined, {
  path: ['imagesBase64'], message: 'Send one photograph list.'
});
const review = z.object({
  revision: z.number().int().positive(),
  status: z.enum(['VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNABLE_TO_VERIFY', 'CONFIRMED_FALSE']),
  useful: z.boolean().optional(),
  rewardEvidence:z.enum(['CORROBORATED_UNIQUE','DUPLICATE','INSUFFICIENT']).optional(),
  citizenReason: z.string().trim().min(3).max(500).optional(),
  notes: z.string().trim().min(3).max(2000),
  incidentId: uuid.nullable(),
  relatedId: uuid.nullable()
}).strict();
const omit = { imageJpeg: true, submissionDigest: true } as const;
const citizenFields = {
  id: true, clientSubmissionId: true, type: true, description: true,
  submittedPhotoCount: true, responseToId: true, revision: true,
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

export function createGroundReportsRouter(prisma?: PrismaClient) {
  const router = Router();
  const db = () => prisma ?? getPrismaClient();
  const access = [optionalAuthenticate, requireAuth];
  const owner = [...access, authorize('CITIZEN')];
  // This fixture is one isolated review jurisdiction. Recheck the explicit grant on every read/write.
  const requireGroundGrant: RequestHandler = async (req, _res, next) => {
    if (!exerciseJurisdiction()) {
      await requireCommunityAdmin(db(), req.user!.id, 'REVIEW');
      if (req.params.id && !await db().groundReport.findFirst({
        where: { id: parse(uuid, req.params.id), ...communityRecordScope() }, select: { id: true }
      })) throw new NotFoundError('Ground report was not found.');
      next();
      return;
    }
    const grant = await db().user.findFirst({
      where: { id: req.user!.id, demoGroundReviewer: true, isActive: true }, select: { id: true }
    });
    if (!grant) throw new ForbiddenError('Ground report review permission is required.');
    next();
  };
  const admin = [...access, authorize('ADMIN'), requireGroundGrant];

  router.use(['/ground-reports', '/operations/ground-reports', '/rescue-ground-reports'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!groundAssessmentsEnabled()) {
      return next(new ServiceUnavailableError('Ground reporting is unavailable in this environment.'));
    }
    next();
  });

  router.post('/ground-reports', ...owner, async (req, res) => {
    const input = parse(submission, req.body);
    const { clientSubmissionId, type, description, observedAt, location, imageBase64, imagesBase64, responseToId } = input;
    if ((observedAt && observedAt.getTime() > Date.now() + 120_000) ||
        (location && location.capturedAt.getTime() > Date.now() + 120_000)) {
      throw new ValidationError('The observation and location timestamps cannot be in the future.');
    }
    const reporterId = req.user!.id;
    if (location && !withinCommunityArea(location)) throw new ValidationError('The observation is outside the configured service area.');
    const declaredPhotos = imagesBase64 ?? (imageBase64 ? [imageBase64] : []);
    const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
    const submissionDigest = digest(['ground-v1', type, description, observedAt ?? null, location ?? null,
      responseToId ?? null, input.responseToRevision ?? null, declaredPhotos]);
    // Existing rows used the parsed wire shape, including the legacy single-photo alias.
    const matches = (stored: string) => stored === submissionDigest ||
      stored === digest({...input, description: description.trim()});
    const key = { reporterId_clientSubmissionId: { reporterId, clientSubmissionId } };
    const prior = await db().groundReport.findUnique({ where: key, omit: { imageJpeg: true } });
    if (prior && !matches(prior.submissionDigest)) {
      throw new ConflictError('This submission ID already belongs to different evidence.');
    }
    if (input.responseToRevision !== undefined && !responseToId) {
      throw new ValidationError('An evidence request ID is required with its revision.');
    }
    if (!prior && responseToId && !input.responseToRevision) {
      throw new ValidationError('Reload the evidence request before responding.');
    }
    if (!prior && !responseToId && !declaredPhotos.length) {
      throw new ValidationError('Add at least one photograph.', [{field: 'imagesBase64', message: 'Select 1–5 photographs.'}]);
    }
    const reportId = randomUUID();
    const photos = !prior
      ? (await validateGroundPhotos(declaredPhotos)).map(photo => protectGroundPhoto(reportId, photo))
      : [];

    const stored = prior ? { report: prior, duplicate: true } : await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${reporterId} FOR UPDATE`;
      const existing = await tx.groundReport.findUnique({ where: key, omit: { imageJpeg: true } });
      if (existing) {
        if (!matches(existing.submissionDigest)) {
          throw new ConflictError('This submission ID already belongs to different evidence.');
        }
        return { report: existing, duplicate: true };
      }
      let responseToRevision: number | undefined;
      if (responseToId) {
        await tx.$queryRaw`SELECT id FROM ground_reports WHERE id = ${responseToId} FOR UPDATE`;
        const parent = await tx.groundReport.findFirst({
          where: { id: responseToId, reporterId, responseToId: null, ...communityRecordScope() },
          select: { status: true, type: true, revision: true }
        });
        if (!parent) throw new NotFoundError('Evidence request not found.');
        if (parent.status !== 'NEEDS_MORE_INFORMATION' || parent.type !== type ||
            (input.responseToRevision !== undefined && input.responseToRevision !== parent.revision)) {
          throw new ConflictError('This observation does not have a matching open evidence request.');
        }
        if (!photos.length && !await tx.groundReportPhoto.count({
          where: { OR: [{reportId: responseToId}, {report: {responseToId}}] }
        })) {
          throw new ValidationError('This earlier report needs a complete photograph set.');
        }
        responseToRevision = parent.revision;
        await tx.groundReport.update({
          where: { id: responseToId }, data: { revision: { increment: 1 }, status: 'RECEIVED' }
        });
      }
      const recent = await tx.groundReport.count({ where: { reporterId, createdAt: { gte: new Date(Date.now() - 600_000) } } });
      if (recent >= 10) throw new AppError(429, 'GROUND_REPORT_LIMIT', 'Ground report limit reached. Try again later.');
      const report = await tx.groundReport.create({
        data: {
          id: reportId, reporterId, clientSubmissionId, submissionDigest, type, description, observedAt, ...communityRecordScope(),
          latitude: location?.latitude, longitude: location?.longitude,
          locationAccuracyM: location?.accuracyMeters, locationCapturedAt: location?.capturedAt,
          submittedPhotoCount: photos.length, responseToId, responseToRevision, relatedId: responseToId,
          photos: { create: photos }
        },
        omit: { imageJpeg: true }
      });
      const deployment = communityDeployment();
      if (deployment) {
        const recipients = await tx.user.findMany({
          where: { role: 'ADMIN', isActive: true, jurisdictionGrants: { some: {
            jurisdictionKey: deployment.jurisdictionKey, role: 'ADMIN', permission: 'NOTIFY', ...activeGrant(new Date())
          } } }, select: { id: true }
        });
        for (const recipient of recipients) await queueNotice(tx, report.id, 'COMMUNITY_GROUND_SUBMITTED', { owner: recipient.id, destination: { kind: 'GROUND_REPORT', id: report.id } });
      } else await queueNotice(tx, report.id, 'GROUND_REPORT_SUBMITTED', { admin:true, destination: { kind: 'GROUND_REPORT', id: report.id } });
      return { report, duplicate: false };
    });

    const saved = await db().groundReport.findUniqueOrThrow({
      where: { id: stored.report.id }, select: citizenFields
    });
    res.status(stored.duplicate ? 200 : 201).json({
      success: true, data: { ...publicGroundReport(saved), committed: true, duplicate: stored.duplicate,
        evidenceRevision: saved.responseToId ? stored.report.responseToRevision! + 1 : 1,
        evidenceReportId: saved.id, evidenceComplete: saved.submittedPhotoCount !== null, photoCount: saved.submittedPhotoCount }, requestId: res.locals.requestId
    });
  });

  router.get('/ground-reports', ...owner, async (req, res) => {
    const items = await db().groundReport.findMany({
      where: { reporterId: req.user!.id, responseToId: null }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 50,
      select: {...citizenFields, assessment:true, responses:{orderBy:{responseToRevision:'desc'},take:1,
        select:{assessment:true,assessmentAt:true,assessmentLeaseUntil:true,assessmentFailedAt:true}}}
    });
    res.json({ success: true, data: { items: items.map(({responses,...record}) => {
      const {assessment, ...fields} = {...record,...responses[0]};
      const label = assessment && typeof assessment === 'object' && !Array.isArray(assessment)
        ? assessment.classification : null;
      return { ...publicGroundReport(fields), advisory: fields.assessmentAt &&
        (label === 'CORRECT' || label === 'FAKE' || label === 'UNCERTAIN') ? label : null };
    }) }, requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports', ...admin, async (req, res) => {
    const status = req.query.status === undefined ? undefined : parse(z.enum(['RECEIVED', 'VERIFIED', 'REJECTED', 'NEEDS_MORE_INFORMATION', 'UNABLE_TO_VERIFY', 'CONFIRMED_FALSE']), req.query.status);
    const items = await db().groundReport.findMany({
      where: { status, responseToId: null, ...communityRecordScope() }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 100, omit
    });
    const {enabled} = await readGroundRewardPolicy(db());
    res.json({ success: true, data: { rewardState:enabled ? 'ACTIVE' : 'DISABLED', items: items.map(publicGroundReport) }, requestId: res.locals.requestId });
  });

  router.get('/ground-reports/:id', ...owner, async (req, res) => {
    const report = await db().groundReport.findFirst({ where: { id: parse(uuid, req.params.id), reporterId: req.user!.id },
      select: citizenFields });
    if (!report) throw new NotFoundError('Ground report was not found.');
    res.json({ success: true, data: publicGroundReport(report), requestId: res.locals.requestId });
  });

  router.get('/ground-reports/:id/photos', ...owner, async (req, res) => {
    const report = await db().groundReport.findFirst({
      where: { id: parse(uuid, req.params.id), reporterId: req.user!.id },
      select: { photos: { orderBy: { position: 'asc' }, select: { position: true } } }
    });
    if (!report) throw new NotFoundError('Ground report was not found.');
    res.json({ success: true, data: { items: report.photos }, requestId: res.locals.requestId });
  });

  router.get('/ground-reports/:id/photos/:position', ...owner, async (req, res) => {
    const reportId = parse(uuid, req.params.id);
    const position = parse(z.coerce.number().int().min(1).max(5), req.params.position);
    const photo = await db().groundReportPhoto.findFirst({
      where: { reportId, position, report: { reporterId: req.user!.id } },
      select: { reportId: true, position: true, derivativeSha256: true, sealedJpeg: true }
    });
    if (!photo) throw new NotFoundError('Photograph not found.');
    const jpegBase64 = readGroundPhoto(photo);
    await db().caseCustodyEvent.create({ data: {
      groundReportId: reportId, actorId: req.user!.id,
      resourceId: position + '/' + photo.derivativeSha256, action: 'GROUND_OWNER_PHOTO_READ'
    } });
    res.json({ success: true, data: { jpegBase64 }, requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports/:id', ...admin, async (req, res) => {
    const report = await db().groundReport.findFirst({ where: { id: parse(uuid, req.params.id), ...communityRecordScope() }, omit });
    if (!report) throw new NotFoundError('Ground report was not found.');
    res.json({ success: true, data: publicGroundReport(report), requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports/:id/assessments', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const root = await db().groundReport.findUnique({where:{id}, omit});
    if (!root) throw new NotFoundError('Ground report was not found.');
    const current = await db().groundReport.findFirst({where:{responseToId:id}, orderBy:{responseToRevision:'desc'}, omit}) ?? root;
    const before = req.query.before === undefined ? null : parse(uuid, req.query.before);
    const scope = {OR:[{reportId:id},{report:{responseToId:id}}]};
    if (before && !await db().groundAssessmentRun.findFirst({where:{id:before,...scope},select:{id:true}})) {
      throw new NotFoundError('Assessment cursor not found.');
    }
    const rows = await db().groundAssessmentRun.findMany({where:scope, orderBy:[{createdAt:'desc'},{id:'desc'}],
      take:21, ...(before && {cursor:{id:before},skip:1})});
    await db().caseCustodyEvent.create({data:{groundReportId:id,actorId:req.user!.id,
      action:'GROUND_ASSESSMENT_READ',resourceId:before ?? current.id}});
    if (!before && rows[0]) {
      await db().caseCustodyEvent.create({data:{groundReportId:id,actorId:req.user!.id,
        action:'GROUND_ASSESSMENT_RUN_READ',resourceId:rows[0].id}});
    }
    res.json({success:true,data:{submissionId:current.id, generation:current.assessmentGeneration,
      evidenceRevision:(current.responseToRevision ?? 0)+1, state:assessmentState(current),
      items:rows.slice(0,20), next:rows.length>20 ? rows[19].id : null},requestId:res.locals.requestId});
  });

  router.post('/operations/ground-reports/:id/assess', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const expected = parse(z.object({generation:z.number().int().positive().optional(),submissionId:uuid.optional()}).strict(),req.body ?? {});
    const saved = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ground_reports WHERE id = ${id} FOR UPDATE`;
      await lockGroundReviewer(tx, req.user!.id);
      const parent = await tx.groundReport.findUnique({where:{id},omit});
      if (!parent) throw new NotFoundError('Ground report was not found.');
      const target = await tx.groundReport.findFirst({where:{responseToId:id},orderBy:{responseToRevision:'desc'},omit}) ?? parent;
      if ((expected.submissionId && expected.submissionId !== target.id) ||
          (expected.generation && expected.generation !== target.assessmentGeneration)) {
        throw new ConflictError('Refresh the current evidence revision before requesting another assessment.');
      }
      const changed = await tx.groundReport.updateMany({
        where:{id:target.id,assessmentGeneration:target.assessmentGeneration,assessmentLeaseUntil:null,
          OR:[{assessmentAt:{not:null}},{assessmentFailedAt:{not:null}}]},
        data:{assessmentGeneration:{increment:1},assessmentAt:null,assessmentAttempts:0,assessmentFailedAt:null,assessmentRetryAt:null}
      });
      if (changed.count) await tx.caseCustodyEvent.create({data:{groundReportId:target.id,actorId:req.user!.id,
        action:'GROUND_REASSESS_REQUEST',resourceId:String(target.assessmentGeneration+1)}});
      return tx.groundReport.findUniqueOrThrow({where:{id:target.id},omit});
    });
    res.status(202).json({success:true,data:publicGroundReport(saved),requestId:res.locals.requestId});
  });

  router.get('/operations/ground-reports/:id/photos', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const record = await db().groundReport.findUnique({
      where: { id }, select: {
        id: true, submittedPhotoCount: true, revision: true,
        photos: { select: photoMetadata, orderBy: { position: 'asc' } },
        responses: {
          orderBy: { responseToRevision: 'asc' }, select: {
            id: true, description: true, submittedPhotoCount: true, responseToRevision: true, observedAt: true, createdAt: true,
            latitude: true, longitude: true, locationCapturedAt: true, locationAccuracyM: true,
            photos: { select: photoMetadata, orderBy: { position: 'asc' } }
          }
        }
      }
    });
    if (!record) throw new NotFoundError('Ground report was not found.');
    // A new photo set replaces the active set. Earlier sets remain available for review.
    const latest = [...record.responses].reverse().find(response => response.photos.length > 0);
    const active = latest ?? record;
    res.json({ success: true, data: {
      items: record.photos, responses: record.responses, activeReportId: active.id,
      revision: record.revision, evidenceComplete: active.submittedPhotoCount === active.photos.length && active.photos.length > 0
    }, requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports/:id/photos/:position', ...admin, async (req, res) => {
    const reportId = parse(uuid, req.params.id);
    const position = parse(z.coerce.number().int().min(1).max(5), req.params.position);
    const photo = await db().groundReportPhoto.findUnique({ where: { reportId_position: { reportId, position } }, omit: { sealedOriginal: true } });
    if (!photo) throw new NotFoundError('Photograph not found.');
    const jpegBase64 = readGroundPhoto(photo);
    await db().caseCustodyEvent.create({ data: {groundReportId: reportId, actorId: req.user!.id,
      resourceId: position + '/' + photo.derivativeSha256, action: 'GROUND_PHOTO_READ'} });
    console.info(JSON.stringify({ event: 'ground_report_image_read', reportId, position,
      actorId: req.user!.id, requestId: res.locals.requestId }));
    res.json({success:true, data:{jpegBase64, integrityVerified:true}, requestId:res.locals.requestId});
  });

  // Compatibility for the prior single-image client and historical records.
  router.get('/operations/ground-reports/:id/image', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const photo = await db().groundReportPhoto.findUnique({ where: { reportId_position: { reportId: id, position: 1 } }, omit: { sealedOriginal: true } });
    const legacy = photo ? null : await db().groundReport.findUnique({ where: { id }, select: { imageJpeg: true } });
    const jpegBase64 = photo ? readGroundPhoto(photo) : legacy?.imageJpeg && Buffer.from(legacy.imageJpeg).toString('base64');
    if (!jpegBase64) throw new NotFoundError('No image is available for this ground report.');
    await db().caseCustodyEvent.create({ data: {groundReportId: id, actorId: req.user!.id,
      resourceId: photo ? '1/' + photo.derivativeSha256 : 'legacy', action: 'GROUND_PHOTO_READ'} });
    console.info(JSON.stringify({ event: 'ground_report_image_read', reportId:id,
      actorId: req.user!.id, requestId: res.locals.requestId }));
    res.json({ success: true, data: { jpegBase64 }, requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports/:id/history', ...admin, async (req, res) => {
    const reportId = parse(uuid, req.params.id);
    const items = await db().groundReportReview.findMany({ where: { reportId }, orderBy: { revision: 'desc' }, take: 50 });
    res.json({ success: true, data: { items }, requestId: res.locals.requestId });
  });

  router.patch('/operations/ground-reports/:id/review', ...admin, async (req, res) => {
    const id = parse(uuid, req.params.id);
    const input = parse(review, req.body);
    if (input.status === 'VERIFIED' && input.useful === undefined) {
      throw new ValidationError('Record whether the observation is useful before verification.');
    }
    if (input.status === 'CONFIRMED_FALSE' && !input.citizenReason) {
      throw new ValidationError('Explain the false finding to the contributor and document the supporting evidence in the review notes.');
    }
    if (input.status === 'NEEDS_MORE_INFORMATION' && !input.citizenReason) {
      throw new ValidationError('Describe the evidence you need in the explanation visible to the contributor.');
    }
    if (input.relatedId === id) throw new ValidationError('Choose a different report as related evidence.');
    if (input.status !== 'VERIFIED' && input.incidentId) {
      throw new ValidationError('Only verified evidence can be linked to an incident.');
    }
    const saved = await db().$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM ground_reports WHERE id = ${id} FOR UPDATE`;
      await lockGroundReviewer(tx, req.user!.id);
      const source = await tx.groundReport.findUnique({
        where: { id, ...communityRecordScope() }, select: { reporterId: true, responseToId: true, revision: true }
      });
      if (!source) throw new NotFoundError('Ground report was not found.');
      if (source.reporterId === req.user!.id) {
        console.warn(JSON.stringify({ event: 'ground_report_self_review_denied', actorId: req.user!.id, reportId: id }));
        throw new ForbiddenError('An independent reviewer is required.');
      }
      if (source.responseToId) throw new ConflictError('Review this evidence from the parent report.');
      if (source.revision !== input.revision) throw new ConflictError('The report was updated. Refresh and try again.');
      if (input.status === 'CONFIRMED_FALSE') await requireFalseFindingDelegate(tx, req.user!.id);
      if (input.status === 'VERIFIED') {
        const replacement = await tx.groundReport.findFirst({
          where: { responseToId: id, submittedPhotoCount: { gt: 0 } },
          orderBy: { responseToRevision: 'desc' }, select: { id: true }
        });
        const active = await tx.groundReport.findUniqueOrThrow({
          where: { id: replacement?.id ?? id }, select: { submittedPhotoCount: true, photos: { select: { reportId: true, position: true, derivativeSha256: true, sealedJpeg: true } } }
        });
        if (!active.photos.length || active.photos.length !== active.submittedPhotoCount) {
          throw new ConflictError('Request a complete photograph set before verification.');
        }
        if (input.rewardEvidence === 'CORROBORATED_UNIQUE') {
          const advisory = await tx.groundAssessmentRun.findFirst({
            where:{OR:[{reportId:id},{report:{responseToId:id}}]},orderBy:[{createdAt:'desc'},{id:'desc'}],select:{id:true}
          });
          if (advisory && !await tx.caseCustodyEvent.findFirst({where:{groundReportId:id,actorId:req.user!.id,
            action:'GROUND_ASSESSMENT_RUN_READ',resourceId:advisory.id},select:{id:true}})) {
            throw new ConflictError('Inspect the updated advisory history before confirming reward evidence.');
          }
        }
        const reads = await tx.caseCustodyEvent.findMany({
          where: {groundReportId: replacement?.id ?? id, actorId: req.user!.id, action: 'GROUND_PHOTO_READ'},
          distinct: ['resourceId'], select: {resourceId: true}
        });
        const opened = new Set(reads.map(read => read.resourceId));
        for (const photo of active.photos) {
          if (!opened.has(photo.position + '/' + photo.derivativeSha256)) {
            throw new ConflictError('Open every photograph in the active evidence set before verifying.');
          }
          readGroundPhoto(photo);
        }
      }
      if (input.incidentId) {
        const incident = await tx.incidentReport.findFirst({
          where: { id: input.incidentId, verificationStatus: 'VERIFIED', jurisdictionKey: communityDeployment()?.jurisdictionKey }, select: { id: true }
        });
        if (!incident) throw new ValidationError('Choose a verified incident.');
      }
      if (input.relatedId) {
        const linked = await tx.groundReport.findUnique({ where: { id: input.relatedId, ...communityRecordScope() }, select: { id: true } });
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
          rewardEvidence: input.status === 'VERIFIED' ? input.rewardEvidence : null,
          notes: input.notes, citizenReason: input.citizenReason, useful: input.status === 'VERIFIED' ? input.useful : null, incidentId: input.incidentId, relatedId: input.relatedId
        }
      });
      await queueNotice(tx, id + ':' + input.revision, 'GROUND_' + input.status, { owner:source.reporterId, destination: { kind: 'GROUND_REPORT', id } });
      if (communicationEnabled() && input.status === 'VERIFIED' && input.incidentId) {
        const teams = await tx.rescueAssignment.findMany({where:{incidentId:input.incidentId,status:{in:['ASSIGNED','DISPATCHED','ACKNOWLEDGED','ON_SCENE','EN_ROUTE']}},select:{id:true}});
        for (const team of teams) await queueNotice(tx,id + ':' + input.revision,'AREA_EVIDENCE_VERIFIED',{assignment:team.id},2);
      }
      return tx.groundReport.findUniqueOrThrow({ where: { id }, omit });
    });
    res.json({ success: true, data: publicGroundReport(saved), requestId: res.locals.requestId });
  });

  router.get('/operations/ground-reports/:id/reward', ...admin, async (req,res) => {
    const id=parse(uuid,req.params.id);
    const data=await db().$transaction(tx=>groundReward(tx,id,req.user!.id));
    res.json({success:true,data,requestId:res.locals.requestId});
  });

  router.post('/operations/ground-reports/:id/reward', ...admin, async (req,res) => {
    const id=parse(uuid,req.params.id);
    const decision=parse(z.object({action:z.enum(['CREDIT','REVERSE']),revision:z.number().int().positive(),
      reason:z.string().trim().min(3).max(500),citizenReason:z.string().trim().min(3).max(500)}).strict(),req.body);
    const data=await db().$transaction(tx=>groundReward(tx,id,req.user!.id,{decision}),{isolationLevel:'ReadCommitted'});
    res.json({success:true,data,requestId:res.locals.requestId});
  });

  router.get('/ground-reports/:id/reward', ...owner, async (req,res) => {
    const id=parse(uuid,req.params.id);
    const reward=await db().$transaction(tx=>groundReward(tx,id,req.user!.id,{owner:true}));
    res.json({success:true,data:{state:reward.state,reason:reward.reason,entries:reward.entries.map(
      ({id,kind,points,citizenReason,createdAt,originalId})=>({id,kind,points,citizenReason,createdAt,originalId}))},
      requestId:res.locals.requestId});
  });

  const citizenPenaltyDecision = z.union([
    penaltyDecision.options[1], penaltyDecision.options[2]
  ]);
  for (const { path, access, isCitizen } of [
    { path: '/ground-reports/:id/penalty', access: owner, isCitizen: true },
    { path: '/operations/ground-reports/:id/penalty', access: admin, isCitizen: false }
  ]) {
    router.get(path, ...access, async (req, res) => {
      const id = parse(uuid, req.params.id);
      const data = await db().$transaction(tx => groundPenalty(tx, id, req.user!.id, isCitizen));
      res.json({ success: true, data, requestId: res.locals.requestId });
    });
    router.post(path, ...access, async (req, res) => {
      const id = parse(uuid, req.params.id);
      const decision = parse(isCitizen ? citizenPenaltyDecision : penaltyDecision, req.body);
      const data = await db().$transaction(tx => groundPenalty(tx, id, req.user!.id, isCitizen, decision),
        { isolationLevel: 'ReadCommitted' });
      res.json({ success: true, data, requestId: res.locals.requestId });
    });
  }

  router.get('/rescue-ground-reports/:incidentId', ...access, authorize('RESPONDER'), async (req, res) => {
    const incidentId = parse(uuid, req.params.incidentId);
    const rescueTeamId = req.user!.rescueTeamId;
    const scope: Prisma.GroundReportWhereInput = {
      incidentId, status: 'VERIFIED', ...communityRecordScope(),
      incident: {
        verificationStatus: 'VERIFIED',
        rescueAssignments: {
          some: { rescueTeamId: rescueTeamId ?? '', status: { in: ['ASSIGNED', 'DISPATCHED', 'ACKNOWLEDGED', 'EN_ROUTE', 'ON_SCENE'] } }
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
