import { Router } from 'express';
import { createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, hkdfSync, sign, verify } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getPrismaClient } from '../db/client.js';
import { optionalAuthenticate, requireAuth, authorize } from '../middleware/authenticate.js';
import { IncidentService } from '../services/incident.service.js';
import { ForbiddenError, ServiceUnavailableError, ValidationError } from '../utils/errors.js';
import { createReportSchema } from '../validators/incident.validator.js';

const deviceId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const uuid = z.string().uuid();
const keyBytes = z.string().regex(/^[A-Za-z0-9_-]{43}=?$/);
const wireBytes = z.string().max(21848).regex(/^[A-Za-z0-9_-]+={0,2}$/);
const enrollment = z.object({
  gatewayId: deviceId,
  encryptionSeed: keyBytes,
  receiptSeed: keyBytes,
  expiresAt: z.string().datetime(),
  devices: z.array(z.object({
    id: deviceId, userId: uuid, signingKey: keyBytes,
    gateway: z.boolean().default(false)
  }).strict()).min(1).max(128),
}).strict();
const maxAge = 24 * 60 * 60 * 1000;
const maxSignatures = 5; // Origin plus at most four forwarding devices.
const encoded = (value: unknown) => Buffer.from(JSON.stringify(value), 'utf8');
const spkiEd25519 = '302a300506032b6570032100';
const spkiX25519 = '302a300506032b656e032100';
const pkcsEd25519 = '302e020100300506032b657004220420';
const pkcsX25519 = '302e020100300506032b656e04220420';

function privateKey(seed: string, prefix: string) {
  return createPrivateKey({
    key: Buffer.concat([Buffer.from(prefix, 'hex'), Buffer.from(seed, 'base64url')]),
    format: 'der', type: 'pkcs8'
  });
}

function publicKey(raw: Buffer, prefix: string) {
  return createPublicKey({ key: Buffer.concat([Buffer.from(prefix, 'hex'), raw]), format: 'der', type: 'spki' });
}

function config(now: number) {
  try {
    const value = enrollment.parse(JSON.parse(process.env.RESQ_RELAY_ENROLLMENT ?? ''));
    if (Date.parse(value.expiresAt) <= now ||
        new Set(value.devices.map(device => device.id)).size !== value.devices.length ||
        new Set(value.devices.map(device => Buffer.from(device.signingKey, 'base64url').toString('hex'))).size !== value.devices.length) {
      throw new Error('Unusable enrollment');
    }
    const encryption = privateKey(value.encryptionSeed, pkcsX25519);
    const receipt = privateKey(value.receiptSeed, pkcsEd25519);
    return { value, encryption, receipt };
  } catch {
    throw new ServiceUnavailableError('Relay enrollment is unavailable.');
  }
}

function rawPublic(key: ReturnType<typeof privateKey>) {
  return createPublicKey(key).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64url');
}

const wireSchema = z.tuple([
  z.literal(1), uuid, z.number().int().safe(), z.number().int().safe(),
  deviceId, wireBytes, deviceId,
  z.array(z.tuple([deviceId, z.string().regex(/^[A-Za-z0-9_-]{86}={0,2}$/)])).min(1).max(maxSignatures),
]);

export function decodeRelayedSos(wire: string, relay: ReturnType<typeof config>, gatewayDevice: string, now: number) {
  try {
    const bytes = Buffer.from(wireBytes.parse(wire), 'base64url');
    if (bytes.length > 16384) throw new Error();
    const envelope = wireSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    const [, messageId, created, expires, gatewayId, ciphertext, origin, chain] = envelope;
    if (gatewayId !== relay.value.gatewayId || created > now || expires <= now ||
        expires - created <= 0 || expires - created > maxAge || chain[0][0] !== origin ||
        chain.at(-1)?.[0] !== gatewayDevice ||
        new Set(chain.map(([device]) => device)).size !== chain.length) throw new Error();
    for (const [index, [id, signature]] of chain.entries()) {
      const device = relay.value.devices.find(entry => entry.id === id);
      if (!device || !verify(null, encoded(['resq-relay-v1', ...envelope.slice(0, 7), chain.slice(0, index), id]),
        publicKey(Buffer.from(device.signingKey, 'base64url'), spkiEd25519), Buffer.from(signature, 'base64url'))) throw new Error();
    }
    const sender = relay.value.devices.find(device => device.id === origin)!;
    const sealed = Buffer.from(ciphertext, 'base64url');
    if (sealed.length < 61) throw new Error();
    const shared = diffieHellman({ privateKey: relay.encryption, publicKey: publicKey(sealed.subarray(0, 32), spkiX25519) });
    const aad = encoded(['resq-relay-payload-v1', messageId, created, expires, gatewayId, origin]);
    const key = Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), aad, 32));
    const cipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(32, 44));
    cipher.setAAD(aad);
    cipher.setAuthTag(sealed.subarray(-16));
    const plain = Buffer.concat([cipher.update(sealed.subarray(44, -16)), cipher.final()]);
    const report = createReportSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain)));
    const captured = report.locationCapturedAt ? Date.parse(report.locationCapturedAt) : null;
    const reported = Date.parse(report.createdAt);
    if (report.clientSubmissionId !== messageId || report.id !== messageId || report.reportKind !== 'QUICK_SOS' ||
        report.photoReference != null || report.clientSyncId != null ||
        !['GPS', 'LOCATION_UNAVAILABLE'].includes(report.locationSource ?? '') ||
        reported > created + 5000 || created - reported > maxAge || (captured !== null && captured > created + 5000)) {
      throw new Error();
    }
    return { sender, report, origin };
  } catch {
    throw new ValidationError('Relay envelope is invalid, expired, or cannot be authenticated.');
  }
}

export function createRelayRouter(prisma?: PrismaClient, incidentService?: IncidentService) {
  const router = Router();
  const auth = [optionalAuthenticate, requireAuth, authorize('CITIZEN')];
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get('/enrollment/:id', ...auth, (req, res) => {
    const now = Date.now();
    const relay = config(now);
    const own = relay.value.devices.find(device => device.id === req.params.id && device.userId === req.user!.id);
    if (!own) throw new ForbiddenError('This device is not enrolled for this account.');
    res.json({ success: true, data: {
      device: own.id, gatewayId: relay.value.gatewayId, gateway: own.gateway,
      gatewayKey: rawPublic(relay.encryption), receiptKey: rawPublic(relay.receipt),
      expiresAt: relay.value.expiresAt, serverTime: now,
      peers: Object.fromEntries(relay.value.devices.map(device => [device.id, device.signingKey])),
    } });
  });
  router.post('/reports', ...auth, async (req, res) => {
    const input = z.object({ device: deviceId, envelope: wireBytes }).strict().safeParse(req.body);
    if (!input.success) throw new ValidationError('Supply one bounded relay envelope.');
    const now = Date.now();
    const relay = config(now);
    if (!relay.value.devices.some(device => device.id === input.data.device && device.gateway && device.userId === req.user!.id)) {
      throw new ForbiddenError('This account and device cannot synchronize relay envelopes.');
    }
    const { sender, report, origin } = decodeRelayedSos(input.data.envelope, relay, input.data.device, now);
    const receipt = await (incidentService ?? new IncidentService(prisma ?? getPrismaClient())).createReport(
      report, { id: sender.userId, role: 'CITIZEN' }, res.locals.requestId, { requireActiveOrigin: true }
    );
    const fields = ['resq-relay-receipt-v1', relay.value.gatewayId, origin, receipt.clientSubmissionId,
      receipt.reportId, receipt.receivedAt];
    res.status(receipt.duplicate ? 200 : 201).json({ success: true, data: {
      receipt: fields, signature: sign(null, encoded(fields), relay.receipt).toString('base64url')
    }, requestId: res.locals.requestId });
  });
  return router;
}
