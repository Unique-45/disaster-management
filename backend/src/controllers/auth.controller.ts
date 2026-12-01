import { createHash } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { RequestHandler } from 'express';
import type { VerificationEmailMessage, VerificationEmailTransport } from '../integrations/email/verificationEmailTransport.js';
import { AuthAbuseService, canonicalSource } from '../services/authAbuse.service.js';
import { createPendingVerificationChallenge, provePendingCitizenPassword, registerPendingCitizen, verifyCitizenEmail } from '../services/credential.service.js';
import { getPrismaClient } from '../db/client.js';
import { AppError, ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';
import { requestPasswordReset, resetCitizenPassword } from '../services/passwordRecovery.service.js';
import { citizenRegistrationSchema, verifyCitizenEmailSchema, requestPasswordResetSchema, resetPasswordSchema } from '../validators/auth.validator.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function verificationLog(requestId: string, outcome: 'verified' | 'rejected' | 'accepted' | 'unavailable', event = 'citizen_email_verification'): void {
  const correlation = uuidPattern.test(requestId)
    ? { requestId }
    : { requestIdSha256: createHash('sha256').update(requestId).digest('hex') };
  const entry = JSON.stringify({ event, time: new Date().toISOString(), outcome, ...correlation });
  if (outcome === 'unavailable') console.error(entry);
  else console.info(entry);
}

export interface PublicRegistrationOptions {
  hmacKey: Buffer;
  transport: VerificationEmailTransport;
  trustedProxyEnabled: boolean;
  ready: () => Promise<boolean>;
}

export function createPublicRegistrationHandlers(options: PublicRegistrationOptions, getPrisma = getPrismaClient) {
  const abuse = new AuthAbuseService(options.hmacKey);
  let nextCleanup = 0;
  const deliveryQueue: Array<{ message: VerificationEmailMessage; kind: 'verification' | 'password_reset' }> = [];
  let delivering = false;

  function scheduleDelivery(message: VerificationEmailMessage, kind: 'verification' | 'password_reset' = 'verification'): void {
    const prefix = kind + '_email';
    if (deliveryQueue.length >= 32) {
      verificationLog(message.correlationId, 'unavailable', prefix + '_queue_rejected');
      return;
    }
    deliveryQueue.push({ message, kind });
    if (delivering) return;
    delivering = true;
    setImmediate(async () => {
      for (let job = deliveryQueue.shift(); job; job = deliveryQueue.shift()) {
        const work = job.message;
        const event = job.kind + '_email';
        try {
          const correlationId = uuidPattern.test(work.correlationId) ? work.correlationId
            : createHash('sha256').update(work.correlationId).digest('hex');
          if (job.kind === 'password_reset') await options.transport.sendPasswordResetEmail!({ ...work, correlationId });
          else await options.transport.sendVerificationEmail({ ...work, correlationId });
          verificationLog(work.correlationId, 'accepted', event + '_provider_accepted');
        } catch {
          verificationLog(work.correlationId, 'unavailable', event + '_provider_failed');
        }
      }
      delivering = false;
    });
  }

  function handler(kind: 'register' | 'resend'): RequestHandler {
    return async (req, res, next) => {
      const requestId: string = res.locals.requestId;
      res.setHeader('Cache-Control', 'no-store');
      try {
        if (!await options.ready()) throw new ServiceUnavailableError();
        const prisma = getPrisma();
        if (kind === 'register') {
          const source = canonicalSource(options.trustedProxyEnabled ? req.ip : req.socket.remoteAddress);
          if (!source) throw new ServiceUnavailableError();
          if (!await abuse.countRegistration(prisma, source)) {
            return next(new AppError(429, 'RATE_LIMITED', 'Too many registration attempts. Please try again later.'));
          }
        }
        if (Date.now() >= nextCleanup) {
          nextCleanup = Date.now() + 60_000;
          void abuse.cleanup(prisma).catch(() => verificationLog(requestId, 'unavailable', 'auth_abuse_cleanup_failed'));
        }
        const input = citizenRegistrationSchema.safeParse(req.body);
        if (!input.success) return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid citizen registration request.'));

        let proof: Awaited<ReturnType<typeof provePendingCitizenPassword>> = null;
        let userId: string | undefined;
        if (kind === 'register') {
          try {
            ({ userId } = await registerPendingCitizen(input.data, prisma));
          } catch (error) {
            if (!(error instanceof AppError) || error.code !== 'CONFLICT') throw error;
          }
        } else {
          proof = await provePendingCitizenPassword(prisma, input.data.email, input.data.password);
          userId = proof?.userId;
        }
        if (userId) {
          try {
            const message = await createPendingVerificationChallenge(prisma, abuse, userId, requestId, proof ?? undefined);
            if (message) scheduleDelivery(message);
          } catch {
            // Keep identifier-specific failures private and keep any committed account intact.
            verificationLog(requestId, 'unavailable', 'verification_challenge_unavailable');
          }
        }
        res.status(202).json({ success: true, data: {
          message: 'Your request has been received. If verification is required, instructions will be sent when available.'
        }, requestId });
      } catch {
        verificationLog(requestId, 'unavailable', 'public_registration_unavailable');
        next(new ServiceUnavailableError('Registration or verification resend is temporarily unavailable.'));
      }
    };
  }

  const requestReset: RequestHandler = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = requestPasswordResetSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide a valid email address.');
    if (!await options.ready()) throw new ServiceUnavailableError();
    const requestId: string = res.locals.requestId;
    try {
      const message = await requestPasswordReset(getPrisma(), parsed.data.email);
      if (message) scheduleDelivery({ ...message, correlationId: requestId }, 'password_reset');
    } catch {
      verificationLog(requestId, 'unavailable', 'password_reset_request_failed');
    }
    res.status(202).json({ success: true, data: {
      message: 'If this account can be recovered, password reset instructions will be sent when available.'
    }, requestId });
  };

  const completeReset: RequestHandler = async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Provide a valid reset token and new password.');
    if (!await options.ready()) throw new ServiceUnavailableError();
    const { token, password } = parsed.data;
    const requestId: string = res.locals.requestId;
    const completed = await resetCitizenPassword(getPrisma(), token, password);
    verificationLog(requestId, completed ? 'verified' : 'rejected', 'citizen_password_reset');
    if (!completed) throw new AppError(409, 'PASSWORD_RESET_UNAVAILABLE', 'This password reset token cannot be used.');
    res.json({ success: true, data: { passwordReset: true }, requestId });
  };

  return { register: handler('register'), resend: handler('resend'), requestReset, completeReset };
}

export class AuthController {
  constructor(private readonly prisma?: Pick<PrismaClient, '$transaction'>) {}

  verifyEmail: RequestHandler = async (req, res, next) => {
    const requestId: string = res.locals.requestId;
    res.setHeader('Cache-Control', 'no-store');
    const input = verifyCitizenEmailSchema.safeParse(req.body);
    if (!input.success) {
      verificationLog(requestId, 'rejected');
      return next(new AppError(400, 'INVALID_VERIFICATION_TOKEN', 'A valid verification token is required.'));
    }

    let verified: boolean;
    try {
      verified = await verifyCitizenEmail(input.data.token, this.prisma);
    } catch {
      verificationLog(requestId, 'unavailable');
      return next(new ServiceUnavailableError('Email verification is temporarily unavailable.'));
    }
    if (!verified) {
      verificationLog(requestId, 'rejected');
      return next(new AppError(409, 'VERIFICATION_CHALLENGE_UNAVAILABLE', 'The verification challenge cannot be used.'));
    }

    verificationLog(requestId, 'verified');
    res.status(200).json({ success: true, data: { emailVerified: true }, requestId });
  };

  retireToken: RequestHandler = (_req, _res, next) => {
    next(new AppError(410, 'AUTH_ENDPOINT_RETIRED', 'This authentication endpoint has been retired.'));
  };

  getMe: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Not authenticated');
      }

      res.status(200).json({
        success: true,
        data: {
          user: { id: req.user.id, role: req.user.role, displayName: req.user.displayName }
        },
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };
}
