import type { JurisdictionPermission, OperationalCase, Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { AuthUser } from '../types/auth.types.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { lockStaffGrant } from './jurisdiction.service.js';
import { queueNotice } from './communication.service.js';
import { openEvidence, sealEvidence } from './exerciseEvidence.js';
import type { actionInput } from './operationalCaseInputs.js';
import { caseDigest, schemeDocumentCategory, type CasePolicy } from './operationalCasePolicy.js';

export type CaseTx = Prisma.TransactionClient;
export type CaseAction = z.output<typeof actionInput>;

export const caseSelect = {
  id: true, reference: true, kind: true, jurisdictionKey: true, category: true, revision: true,
  status: true, policyVersion: true, currency: true, approvedMinor: true, purgedAt: true, createdAt: true
} as const;
export const evidenceSelect = { id: true, sightingId: true, category: true, version: true, createdAt: true } as const;

export function sealCase(value: unknown, context: string) {
  return sealEvidence(JSON.stringify(value), context, 'case');
}
export function openCase(value: Uint8Array, context: string) {
  return JSON.parse(openEvidence(value, context, 'case'));
}

export async function caseAudit(tx: CaseTx, item: OperationalCase, user: AuthUser, action: string, resourceId?: string) {
  await tx.caseCustodyEvent.create({ data: { operationalCaseId: item.id, actorId: user.id, action, resourceId } });
}

const workflow: Record<string, {
  kind?: string; from: string[]; to?: string; actor: 'OWNER' | 'RESPONDER' | JurisdictionPermission;
}> = {
  ASSIGN_REVIEWER: { from: ['SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUIRED', 'APPEAL_PENDING', 'VERIFIED',
    'SEARCH_ACTIVE', 'MATCH_PROPOSED', 'FOUND_CONFIRMED', 'REUNITED', 'REJECTED', 'CLOSED'], actor: 'ASSIGN' },
  OPEN_REVIEW: { from: ['SUBMITTED'], to: 'UNDER_REVIEW', actor: 'REVIEW' },
  REQUEST_INFORMATION: { from: ['UNDER_REVIEW', 'SEARCH_ACTIVE'], to: 'INFORMATION_REQUIRED', actor: 'REVIEW' },
  RESUBMIT: { from: ['INFORMATION_REQUIRED'], to: 'UNDER_REVIEW', actor: 'OWNER' },
  SUPPLEMENT: { from: ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'],
    kind: 'MISSING_PERSON', actor: 'OWNER' },
  VERIFY_CASE: { from: ['UNDER_REVIEW'], to: 'VERIFIED', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  VERIFY_GUARDIAN: { from: ['UNDER_REVIEW', 'VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED', 'FOUND_CONFIRMED'],
    kind: 'MISSING_PERSON', actor: 'REVIEW' },
  REJECT_CASE: { from: ['UNDER_REVIEW'], to: 'REJECTED', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  RECORD_RELATED: { from: ['UNDER_REVIEW', 'VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'REVIEW' },
  ASSIGN_SEARCH: { from: ['VERIFIED', 'SEARCH_ACTIVE'], to: 'SEARCH_ACTIVE', kind: 'MISSING_PERSON', actor: 'ASSIGN' },
  SEARCH_UPDATE: { from: ['SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'RESPONDER' },
  PROPOSE_MATCH: { from: ['SEARCH_ACTIVE'], to: 'MATCH_PROPOSED', kind: 'MISSING_PERSON', actor: 'RESPONDER' },
  DECLINE_MATCH: { from: ['MATCH_PROPOSED'], to: 'SEARCH_ACTIVE', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  CONFIRM_FOUND: { from: ['SEARCH_ACTIVE', 'MATCH_PROPOSED'], to: 'FOUND_CONFIRMED', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  REUNITE: { from: ['FOUND_CONFIRMED'], to: 'REUNITED', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  REOPEN: { from: ['CLOSED', 'REJECTED'], to: 'UNDER_REVIEW', kind: 'MISSING_PERSON', actor: 'REVIEW' },
  DISCLOSURE_RECORD: { from: ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED', 'FOUND_CONFIRMED'],
    kind: 'MISSING_PERSON', actor: 'CASE_DISCLOSE' },
  LINK_SIGHTING: { from: ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'REVIEW' },
  REVIEW_SIGHTING: { from: ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'REVIEW' },
  VERIFY_SIGHTING: { from: ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'REVIEW' },
  REJECT_SIGHTING: { from: ['VERIFIED', 'SEARCH_ACTIVE', 'MATCH_PROPOSED'], kind: 'MISSING_PERSON', actor: 'REVIEW' },
  ASSESS_ELIGIBILITY: { from: ['UNDER_REVIEW', 'APPEAL_PENDING'], kind: 'COMPENSATION', actor: 'REVIEW' },
  APPROVE: { from: ['UNDER_REVIEW', 'APPEAL_PENDING'], to: 'APPROVED', kind: 'COMPENSATION', actor: 'CASE_DECIDE' },
  REJECT: { from: ['UNDER_REVIEW', 'APPEAL_PENDING'], to: 'REJECTED', kind: 'COMPENSATION', actor: 'CASE_DECIDE' },
  APPEAL: { from: ['REJECTED'], to: 'APPEAL_PENDING', kind: 'COMPENSATION', actor: 'OWNER' },
  START_DISBURSEMENT: { from: ['APPROVED'], to: 'PAYMENT_PROCESSING', kind: 'COMPENSATION', actor: 'CASE_PAYMENT' },
  CLOSE: { from: ['REJECTED', 'VERIFIED', 'SEARCH_ACTIVE', 'FOUND_CONFIRMED', 'REUNITED', 'PAID'], to: 'CLOSED', actor: 'REVIEW' },
  PURGE: { from: ['CLOSED'], actor: 'CASE_RETAIN' }
};

export function availableActions(item: OperationalCase) {
  return Object.entries(workflow).filter(([, rule]) => (!rule.kind || rule.kind === item.kind) &&
    rule.from.includes(item.status) && !item.purgedAt).map(([name, rule]) => ({ name, actor: rule.actor }));
}

export async function assignedResponder(tx: CaseTx, item: OperationalCase, user: AuthUser) {
  return user.role === 'RESPONDER' && user.rescueTeamId && user.rescueTeamId === item.teamId &&
    await tx.rescueTeam.count({ where: { id: item.teamId, isActive: true } }) > 0;
}

export async function caseTransition(tx: CaseTx, item: OperationalCase, actor: AuthUser, input: CaseAction, policy: CasePolicy) {
  const rule = workflow[input.action];
  if (!rule || (rule.kind && rule.kind !== item.kind)) throw new ValidationError('Action unavailable for this case type.');
  if (actor.role === 'ADMIN' || actor.role === 'OPERATOR') {
    await lockStaffGrant(tx, actor, item.jurisdictionKey, 'READ', false);
    if (['REVIEW', 'CASE_DECIDE', 'CASE_DISCLOSE'].includes(rule.actor)) {
      await lockStaffGrant(tx, actor, item.jurisdictionKey, 'LOCATION', false);
    }
  }
  if (rule.actor === 'OWNER') {
    if (actor.role !== 'CITIZEN' || actor.id !== item.ownerId) throw new NotFoundError();
  } else if (rule.actor === 'RESPONDER') {
    if (!await assignedResponder(tx, item, actor)) throw new NotFoundError();
  } else {
    await lockStaffGrant(tx, actor, item.jurisdictionKey, rule.actor, false);
    if (actor.id === item.ownerId || (rule.actor === 'REVIEW' && item.reviewerId !== actor.id)) throw new NotFoundError();
  }
  if (item.purgedAt || !rule.from.includes(item.status) || (item.kind === 'COMPENSATION' &&
    input.action === 'CLOSE' && !['REJECTED', 'PAID'].includes(item.status))) throw new ConflictError('Action unavailable in the current case state.');
  if (input.documentKeys && (input.action !== 'REQUEST_INFORMATION' || item.kind !== 'COMPENSATION' ||
      item.policyVersion !== policy.version || input.documentKeys.some(key => !policy.scheme?.documents.some(doc => doc.key === key)))) {
    throw new ValidationError('Choose document types from the case’s current compensation scheme.');
  }
  const status = rule.to ?? item.status;
  const update: Prisma.OperationalCaseUncheckedUpdateInput = { status, revision: { increment: 1 } };
  const notifications: string[] = [item.ownerId];
  const evidence = [...new Set(input.evidenceIds ?? [])];
  if (evidence.length && await tx.caseDocument.count({ where: { operationalCaseId: item.id, id: { in: evidence } } }) !== evidence.length) {
    throw new ValidationError('Use evidence attached to this case.');
  }
  switch (input.action) {
    case 'ASSIGN_REVIEWER': {
      if (!input.subjectId || input.subjectId === item.ownerId || input.subjectId === item.authorityId) {
        throw new ValidationError('Choose an independent reviewer.');
      }
      const subject = await tx.user.findFirst({ where: { id: input.subjectId, isActive: true, role: { in: ['ADMIN', 'OPERATOR'] } } });
      if (!subject || (subject.role !== 'ADMIN' && subject.role !== 'OPERATOR')) throw new ValidationError('Choose an active reviewer.');
      const reviewer: AuthUser = { id: subject.id, role: subject.role };
      await lockStaffGrant(tx, reviewer, item.jurisdictionKey, 'REVIEW', false);
      await lockStaffGrant(tx, reviewer, item.jurisdictionKey, 'READ', false);
      await lockStaffGrant(tx, reviewer, item.jurisdictionKey, 'LOCATION', false);
      if (item.reviewerId !== subject.id) update.verificationId = null;
      update.reviewerId = subject.id;
      notifications.push(subject.id);
      break;
    }
    case 'ASSIGN_SEARCH':
      if (!input.subjectId || !await tx.rescueTeam.count({ where: {
        id: input.subjectId, isActive: true, jurisdictionKey: item.jurisdictionKey
      } })) throw new ValidationError('Choose an active team in this jurisdiction.');
      update.teamId = input.subjectId;
      notifications.push(...(await tx.user.findMany({
        where: { rescueTeamId: input.subjectId, role: 'RESPONDER', isActive: true }, select: { id: true }
      })).map(user => user.id));
      break;
    case 'RECORD_RELATED':
      if (!input.subjectId || input.subjectId === item.id || !await tx.operationalCase.count({ where: {
        id: input.subjectId, kind: item.kind, jurisdictionKey: item.jurisdictionKey, purgedAt: null
      } })) throw new ValidationError('Choose a related case in your jurisdiction.');
      break;
    case 'REVIEW_SIGHTING':
    case 'VERIFY_SIGHTING':
    case 'REJECT_SIGHTING': {
      const sighting = input.subjectId && await tx.operationalSighting.findFirst({
        where: { id: input.subjectId, caseId: item.id, authorId: { not: actor.id } }
      });
      const review = input.action === 'REVIEW_SIGHTING';
      if (!sighting || (review ? sighting.status !== 'UNVERIFIED' : sighting.status !== 'UNDER_REVIEW')) {
        throw new ConflictError('No eligible sighting for this review action.');
      }
      await tx.operationalSighting.update({ where: { id: sighting.id }, data: {
        status: review ? 'UNDER_REVIEW' : input.action === 'VERIFY_SIGHTING' ? 'VERIFIED' : 'REJECTED',
        reviewerId: actor.id
      } });
      notifications.push(sighting.authorId);
      break;
    }
    case 'VERIFY_GUARDIAN':
      if (!input.verifiedContact || !input.authorityReference) throw new ValidationError('Record independently verified contact and procedure reference.');
      update.guardianVerified = true;
      break;
    case 'CONFIRM_FOUND':
      if (!input.authorityReference || !await tx.caseDocument.count({ where: {
        operationalCaseId: item.id, id: { in: evidence }, OR: [
          { category: { in: ['FIELD_PHOTO', 'FIELD_TEXT'] } },
          { sighting: { status: 'VERIFIED', reviewerId: actor.id } }
        ]
      } })) throw new ValidationError('Record independent identity verification with field evidence or a verified sighting.');
      break;
    case 'REUNITE':
    case 'DISCLOSURE_RECORD':
      if (!item.guardianVerified || !input.verifiedContact || !input.authorityReference) {
        throw new ValidationError('Verified guardian/contact and an authority reference are required.');
      }
      break;
    case 'RESUBMIT': {
      const latestRequest = await tx.operationalCaseChange.findFirst({
        where: { caseId: item.id, action: 'REQUEST_INFORMATION' }, orderBy: { revision: 'desc' }
      });
      if (!latestRequest) throw new ValidationError('Attach the requested evidence before resubmitting.');
      const documents = await tx.caseDocument.findMany({ where: {
        operationalCaseId: item.id, uploaderId: actor.id, sightingId: null, createdAt: { gt: latestRequest.createdAt }
      }, select: { category: true } });
      const request = latestRequest.payload && openCase(latestRequest.payload, `${item.id}/change/${latestRequest.revision}`);
      const requestedKeys: string[] = request?.documentKeys ?? [];
      if (!documents.length || requestedKeys.some(key => !policy.scheme?.documents.some(document =>
        item.policyVersion === policy.version && document.key === key &&
        documents.some(upload => upload.category === schemeDocumentCategory(document))))) {
        throw new ValidationError('Attach the requested evidence before resubmitting.');
      }
      update.verificationId = null;
      break;
    }
    case 'ASSESS_ELIGIBILITY':
      if (actor.id === item.authorityId || !input.checklist || !input.eligibility || !evidence.length ||
        (input.eligibility === 'ELIGIBLE' && Object.values(input.checklist).some(value => !value))) {
        throw new ValidationError('An independent reviewer must record the verification checklist, eligibility and evidence.');
      }
      {
        const citedPdfs = await tx.caseDocument.findMany({ where: {
          operationalCaseId: item.id, id: { in: evidence }, category: { endsWith: '_PDF' }
        }, select: { category: true, version: true } });
        if (citedPdfs.length) {
          if (!input.pdfSourceConfirmed || !input.authorityReference) {
            throw new ValidationError('Compare extracted PDF text with the independently confirmed source and record its reference.');
          }
          const latest = await tx.caseDocument.groupBy({ by: ['category'], _max: { version: true }, where: {
            operationalCaseId: item.id, category: { in: citedPdfs.map(doc => doc.category) }
          } });
          if (citedPdfs.some(doc => !latest.some(group => group.category === doc.category && group._max.version === doc.version))) {
            throw new ConflictError('Review and cite the latest PDF submission for each document type.');
          }
        }
      }
      if (input.eligibility === 'ELIGIBLE' && policy.scheme?.documents.some(document => document.required)) {
        if (item.policyVersion !== policy.version) throw new ConflictError('The application requires an approved policy transition.');
        const required = policy.scheme.documents.filter(document => document.required).map(schemeDocumentCategory);
        const cited = await tx.caseDocument.findMany({ where: { operationalCaseId: item.id, uploaderId: item.ownerId,
          id: { in: evidence }, category: { in: required } }, select: { category: true } });
        if (required.some(category => !cited.some(document => document.category === category))) {
          throw new ValidationError('Cite every mandatory scheme document before verifying eligibility.');
        }
      }
      if (item.status === 'APPEAL_PENDING') {
        const appeal = await tx.operationalCaseChange.findFirst({
          where: { caseId: item.id, action: 'APPEAL' }, orderBy: { revision: 'desc' }
        });
        if (await tx.operationalCaseChange.count({ where: { caseId: item.id, action: 'ASSESS_ELIGIBILITY',
          actorId: actor.id, revision: { lt: appeal?.revision ?? item.revision } } })) {
          throw new ConflictError('The appeal requires a different verification reviewer.');
        }
      }
      update.verificationId = actor.id;
      break;
    case 'APPROVE':
    case 'REJECT': {
      if (!item.verificationId || item.verificationId !== item.reviewerId || item.verificationId === actor.id ||
          actor.id === item.authorityId || !input.authorityReference || item.policyVersion !== policy.version) {
        throw new ConflictError('A current policy, independent verification and authority reference are required.');
      }
      const verifier = await tx.user.findFirst({ where: { id: item.verificationId, isActive: true } });
      if (!verifier) throw new ConflictError('A current verification reviewer is required.');
      await lockStaffGrant(tx, { id: verifier.id, role: verifier.role }, item.jurisdictionKey, 'REVIEW', false);
      const assessment = await tx.operationalCaseChange.findFirst({
        where: { caseId: item.id, actorId: item.verificationId, action: 'ASSESS_ELIGIBILITY' }, orderBy: { revision: 'desc' }
      });
      if (!assessment?.payload) throw new ConflictError('Eligibility evidence is unavailable.');
      const assessed = openCase(assessment.payload, `${item.id}/change/${assessment.revision}`);
      if (input.action === 'APPROVE' && (assessed.eligibility !== 'ELIGIBLE' || !input.amountMinor ||
          input.amountMinor > policy.maxApprovedMinor)) throw new ValidationError('Record an eligible amount within policy.');
      if (input.action === 'REJECT' && input.amountMinor !== undefined) throw new ValidationError('Rejected cases have no authorized amount.');
      if (input.action === 'APPROVE') {
        if (!item.duplicateKey) throw new ConflictError('The claim identity is unavailable.');
        update.authorizedClaimKey = item.duplicateKey;
      }
      update.authorityId = actor.id;
      update.approvedMinor = input.action === 'APPROVE' ? input.amountMinor : null;
      break;
    }
    case 'APPEAL': {
      const decision = await tx.operationalCaseChange.findFirst({
        where: { caseId: item.id, action: 'REJECT' }, orderBy: { revision: 'desc' }
      });
      if (!decision || decision.createdAt.getTime() + policy.appealDays * 86_400_000 < Date.now()) {
        throw new ConflictError('The appeal window has elapsed.');
      }
      if (await tx.operationalCaseChange.count({ where: { caseId: item.id, action: 'APPEAL' } }) >= policy.maxAppeals) {
        throw new ConflictError('The configured number of appeals has been reached.');
      }
      update.verificationId = null;
      update.reviewerId = null;
      break;
    }
    case 'START_DISBURSEMENT':
      if (!input.authorityReference) throw new ValidationError('Record the disbursement processing reference.');
      update.disbursementKey = caseDigest([item.policyVersion, input.authorityReference.toLowerCase()]);
      break;
    case 'REQUEST_INFORMATION':
      update.verificationId = null;
      break;
    case 'CLOSE':
      if (item.kind === 'COMPENSATION' && item.status === 'REJECTED') {
        const lastDecision = await tx.operationalCaseChange.findFirst({
          where: { caseId: item.id, action: 'REJECT' }, orderBy: { revision: 'desc' }
        });
        const appeals = await tx.operationalCaseChange.count({ where: { caseId: item.id, action: 'APPEAL' } });
        if (lastDecision && appeals < policy.maxAppeals &&
          lastDecision.createdAt.getTime() + policy.appealDays * 86_400_000 >= Date.now()) {
          throw new ConflictError('Keep the application open while the applicant can appeal.');
        }
      }
      update.closedAt = new Date();
      update.teamId = null;
      break;
    case 'REOPEN':
      update.closedAt = null;
      update.guardianVerified = false;
      break;
    case 'PURGE': {
      const deadline = Date.now() - policy.retentionDays * 86_400_000;
      if (!item.closedAt || item.closedAt.getTime() > deadline) throw new ConflictError('The retention window has not elapsed.');
      await tx.caseDocument.deleteMany({ where: { operationalCaseId: item.id } });
      await tx.operationalSighting.updateMany({ where: { caseId: item.id }, data: { details: null, digest: null } });
      await tx.operationalCaseChange.updateMany({ where: { caseId: item.id }, data: { payload: null } });
      Object.assign(update, { purgedAt: new Date(), details: null, duplicateKey: null });
      notifications.length = 0;
      break;
    }
  }
  for (const recipient of new Set(notifications)) {
    await queueNotice(tx, `${item.id}/${input.revision + 1}`, `PRIVATE_CASE_${input.action}`, {
      owner: recipient, destination: { kind: 'CASE', id: item.id }
    });
  }
  return update;
}
