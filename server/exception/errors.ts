import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, code = 'APP_ERROR', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = 'BAD_REQUEST', details?: unknown) {
    super(400, message, code, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHORIZED') {
    super(401, message, code);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.', code = 'FORBIDDEN') {
    super(403, message, code);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.', code = 'NOT_FOUND') {
    super(404, message, code);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT') {
    super(409, message, code);
  }
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const fieldErrors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({
      error: fieldErrors[0]?.message || 'Validation failed.',
      code: 'VALIDATION_ERROR',
      details: fieldErrors,
    });
    return;
  }

  const message = err instanceof Error ? err.message : '';
  if (message.includes('UNIQUE constraint failed')) {
    res.status(409).json({
      error: 'A record with this unique value already exists.',
      code: 'CONFLICT',
    });
    return;
  }

  if (message.includes('FOREIGN KEY constraint failed')) {
    res.status(400).json({
      error: 'Invalid reference or record is still in use.',
      code: 'REFERENCE_ERROR',
    });
    return;
  }

  console.error('Unhandled server error:', err);
  res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
    code: 'INTERNAL_ERROR',
  });
}
