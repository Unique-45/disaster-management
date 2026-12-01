import type { RequestHandler } from 'express';
import type { UserRole } from '@prisma/client';
import { getPrismaClient } from '../db/client.js';
import { resolveSession } from '../services/session.service.js';

export const optionalAuthenticate: RequestHandler = async (req, res, next) => {
  const authHeader = req.header('authorization');
  if (!authHeader) {
    return next();
  }

  res.setHeader('Cache-Control', 'no-store');
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== 'bearer') {
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN_FORMAT',
        message: 'Authorization header must use format: Bearer <token>',
        details: []
      },
      requestId: res.locals.requestId
    });
  }

  const token = parts[1];
  if (!token) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'TOKEN_MISSING',
        message: 'Bearer token is missing',
        details: []
      },
      requestId: res.locals.requestId
    });
  }

  try {
    req.user = await resolveSession(req.app.locals.prismaClient ?? getPrismaClient(), token);
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAuth: RequestHandler = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required for this operation',
        details: []
      },
      requestId: res.locals.requestId
    });
  }
  next();
};

export function authorize(...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication required for this operation',
          details: []
        },
        requestId: res.locals.requestId
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `User role '${req.user.role}' lacks permission for this action`,
          details: []
        },
        requestId: res.locals.requestId
      });
    }

    next();
  };
}
