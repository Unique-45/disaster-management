import type { ErrorRequestHandler, RequestHandler } from 'express';
import { classifyPrismaFailure, logDatabaseFailure } from '../db/client.js';
import { AppError, ServiceUnavailableError } from '../utils/errors.js';

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.path}`,
      details: []
    },
    requestId: res.locals.requestId
  });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const databaseCode = classifyPrismaFailure(error);
  if (databaseCode) {
    logDatabaseFailure('http_request', databaseCode, res.locals.requestId);
  } else if (error instanceof ServiceUnavailableError && req.route?.path === '/ready') {
    logDatabaseFailure('readiness_probe', 'DATABASE_NOT_READY', res.locals.requestId);
  }

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      },
      requestId: res.locals.requestId
    });
  }

  let status = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';

  const parserError = error as Error & { type?: unknown; status?: unknown };
  if (error instanceof SyntaxError && parserError.type === 'entity.parse.failed' && parserError.status === 400) {
    status = 400;
    code = 'BAD_REQUEST';
    message = 'Request body contains invalid JSON';
  } else if (error instanceof Error && parserError.type === 'entity.too.large' && parserError.status === 413) {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body exceeds the allowed size';
  }

  res.status(status).json({
    success: false,
    error: { code, message, details: [] },
    requestId: res.locals.requestId
  });
};
