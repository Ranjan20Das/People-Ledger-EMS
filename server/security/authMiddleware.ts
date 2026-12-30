import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../exception/errors.ts';
import { employeeRepo, sessionRepo, userRepo } from '../repository/index.ts';
import { isAllowedRequestOrigin, safeEqualStrings, sha256Hex } from './crypto.ts';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from './oauth.ts';
import type { EmployeeEntity, UserEntity } from '../entity/types.ts';

export interface AuthContext {
  user: UserEntity;
  employee: EmployeeEntity | null;
  sessionHash: string;
  csrfToken: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function attachSession(req: Request, _res: Response, next: NextFunction): void {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) {
    next();
    return;
  }
  const sessionHash = sha256Hex(rawToken);
  const session = sessionRepo.findByHash(sessionHash);
  if (!session) {
    next();
    return;
  }
  const user = userRepo.findById(session.user_id);
  if (!user) {
    sessionRepo.deleteByHash(sessionHash);
    next();
    return;
  }
  const employee = employeeRepo.findByUserId(user.id) ?? null;
  req.auth = {
    user,
    employee,
    sessionHash,
    csrfToken: session.csrf_token,
  };
  next();
}

export function verifyCsrf(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.headers['origin'];
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers['host'];
  const csrfHeader = req.headers['x-csrf-token'];
  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;

  if (origin && !isAllowedRequestOrigin(origin, host)) {
    next(new ForbiddenError('Invalid request origin.', 'CSRF_ORIGIN_MISMATCH'));
    return;
  }

  if (req.auth) {
    if (typeof csrfHeader !== 'string' || !safeEqualStrings(csrfHeader, req.auth.csrfToken)) {
      if (
        !origin ||
        !isAllowedRequestOrigin(origin, host) ||
        (csrfCookie && typeof csrfHeader === 'string' && !safeEqualStrings(csrfHeader, csrfCookie))
      ) {
        next(new ForbiddenError('Missing or invalid CSRF token.', 'CSRF_TOKEN_INVALID'));
        return;
      }
    }
  } else if (!origin || !isAllowedRequestOrigin(origin, host)) {
    // Allow unauthenticated requests that have same-host referer or explicit X-Requested-With in dev
    const xrw = req.headers['x-requested-with'];
    if (xrw !== 'XMLHttpRequest') {
      next(new ForbiddenError('Forbidden cross-origin request.', 'CSRF_ORIGIN_MISMATCH'));
      return;
    }
  }

  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthorizedError('Please sign in to access this resource.'));
    return;
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthorizedError('Please sign in to access this resource.'));
    return;
  }
  if (req.auth.user.role !== 'ADMIN') {
    next(new ForbiddenError('Admin or HR access is required for this action.'));
    return;
  }
  next();
}

export function requireApproved(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(new UnauthorizedError('Please sign in to access this resource.'));
    return;
  }
  if (req.auth.user.role === 'ADMIN') {
    next();
    return;
  }
  if (req.auth.user.approval_status !== 'APPROVED' || !req.auth.employee) {
    next(
      new ForbiddenError(
        'Your account is waiting for administrator approval and employee record linking.',
        'APPROVAL_PENDING',
      ),
    );
    return;
  }
  next();
}
