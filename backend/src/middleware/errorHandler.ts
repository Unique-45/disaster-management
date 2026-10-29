import type { ErrorRequestHandler, RequestHandler } from 'express';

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

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const isJsonError = error instanceof SyntaxError && 'body' in error;
  const status = isJsonError ? 400 : 500;
  const code = isJsonError ? 'INVALID_JSON' : 'INTERNAL_SERVER_ERROR';
  const message = isJsonError ? 'Request body contains invalid JSON' : 'An unexpected error occurred';

  res.status(status).json({
    success: false,
    error: { code, message, details: [] },
    requestId: res.locals.requestId
  });
};