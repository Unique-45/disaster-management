import type { RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { loginSchema } from '../validators/auth.validator.js';
import { ValidationError, UnauthorizedError } from '../utils/errors.js';
import { generateToken } from '../utils/token.js';
import { getPrismaClient } from '../db/client.js';

export class AuthController {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient ?? getPrismaClient();
  }

  issueToken: RequestHandler = async (req, res, next) => {
    try {
      const parseResult = loginSchema.safeParse(req.body);
      if (!parseResult.success) {
        const details = parseResult.error.errors.map((err) => ({
          field: err.path.join('.'),
          message: err.message
        }));
        throw new ValidationError('Validation failed for auth request', details);
      }

      const { userId } = parseResult.data;

      // Identity and roles MUST originate exclusively from the trusted database
      const user = await this.prisma.user.findUnique({
        where: { id: userId }
      });

      if (!user || !user.isActive) {
        throw new UnauthorizedError('User authentication failed: Account not found or inactive');
      }

      const token = generateToken({
        id: user.id,
        role: user.role,
        displayName: user.displayName
      });

      res.status(200).json({
        success: true,
        data: {
          token,
          user: {
            id: user.id,
            displayName: user.displayName,
            role: user.role
          }
        },
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };

  getMe: RequestHandler = async (req, res, next) => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Not authenticated');
      }

      res.status(200).json({
        success: true,
        data: {
          user: req.user
        },
        requestId: res.locals.requestId
      });
    } catch (error) {
      next(error);
    }
  };
}
