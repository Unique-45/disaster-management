import { z } from 'zod';

export const point = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180)
}).strict();
export const capturedAt = z.string().datetime({ offset: true });
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const reviewReference = z.string().min(1).max(160).regex(/^[a-zA-Z0-9.:/_-]+$/);
export const model4Approval = z.object({
  graphSha256: digest, policySha256: digest, ownerDecisionRef: reviewReference,
  independentValidationRef: reviewReference, safetyReviewRef: reviewReference,
  validFrom: capturedAt, validUntil: capturedAt
}).strict();
export type Model4Approval = z.infer<typeof model4Approval>;

export function currentModel4Approval(graphSha256: string, now = Date.now()): Model4Approval | undefined {
  const raw = process.env.RESQ_MODEL4_FIELD_APPROVAL;
  if (!raw || raw.length > 2048) return;
  try {
    const approval = model4Approval.parse(JSON.parse(raw));
    if (approval.graphSha256 === graphSha256 && Date.parse(approval.validFrom) <= now &&
        now < Date.parse(approval.validUntil)) return approval;
  } catch { /* Incomplete authorization leaves A* enabled. */ }
}

export const assignedRouteInput = z.object({
  position: point.extend({ capturedAt, accuracyMeters: z.number().positive().max(50) }),
  previousRevision: digest.optional()
}).strict();

const coordinate = z.tuple([point.shape.longitude, point.shape.latitude]);
const path = z.object({
  coordinates: z.array(coordinate).min(2).max(12000),
  distanceMeters: z.number().positive().finite(),
  estimatedDurationSeconds: z.number().int().positive()
});
const result = z.object({
  revision: digest,
  algorithm: z.enum(['A_STAR', 'RL']),
  dataMode: z.enum(['APPROVED_ROAD_NETWORK', 'SIMULATED']),
  calculatedAt: capturedAt,
  provenance: z.object({
    graphSha256: digest, graphSource: z.string().min(1).max(160), graphVersion: z.string().min(1).max(100),
    graphLicense: z.string().min(1).max(160), graphImportedAt: capturedAt, closureSnapshotId: z.string().min(1).max(100),
    closureSource: z.string().min(1).max(160), closureObservedAt: capturedAt, validUntil: capturedAt
  }),
  conditions: z.array(z.object({
    kind: z.enum(['CLOSURE', 'FLOOD', 'DISASTER_HAZARD']),
    status: z.enum(['VERIFIED_PROHIBITED', 'VERIFIED_ADVISORY', 'REPORTED', 'STALE']),
    source: z.string().min(1).max(160), observedAt: capturedAt, validUntil: capturedAt, coordinate,
    segment: z.tuple([z.string().max(191), z.string().max(191)])
  })).max(5000),
  fallbackReason: z.enum(['RL_SIMULATION_ONLY', 'POLICY_MISSING', 'POLICY_INVALID', 'POLICY_DESTINATION_NOT_COVERED',
    'POLICY_ROUTE_INVALID', 'POLICY_HIGHER_COST', 'POLICY_INFERENCE_FAILED', 'NO_FEASIBLE_ROAD_PATH']).nullable(),
  modelVersion: z.string().min(1).max(100).optional(),
  policyVersion: z.string().min(1).max(100).nullish(),
  policySha256: digest.nullish(),
  approval: model4Approval.optional(),
  mapRoads: z.array(z.array(coordinate).min(2).max(500)).max(24),
  warnings: z.array(z.string().max(300)).max(10)
});

export const assignedRouteOutput = z.discriminatedUnion('status', [
  result.merge(path).extend({
    status: z.literal('ROUTE_FOUND'),
    pathFingerprint: digest,
    snapDistanceMeters: z.tuple([z.number().min(0).max(50), z.number().min(0).max(50)]),
    alternatives: z.array(path.extend({ algorithm: z.literal('A_STAR') })).max(2)
  }),
  result.extend({
    status: z.literal('NO_ROUTE_FOUND'), coordinates: z.tuple([]),
    distanceMeters: z.literal(0), alternatives: z.tuple([]),
    reason: z.enum(['OUTSIDE_ROAD_COVERAGE', 'SAME_MATCHED_ROAD_NODE', 'NO_FEASIBLE_ROAD_PATH'])
  }),
  z.object({ status: z.literal('UNCHANGED'), revision: digest })
]);

export type AssignedRouteInput = z.infer<typeof assignedRouteInput>;
export type AssignedRouteResult = z.infer<typeof assignedRouteOutput>;
