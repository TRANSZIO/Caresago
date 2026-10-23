import { Response } from 'express';

export const ERROR_CODES = {
  AUTH_REQUIRED: 'AUTH_REQUIRED',
  SESSION_INVALID: 'SESSION_INVALID',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  ACCOUNT_DISABLED: 'ACCOUNT_DISABLED',
  FORBIDDEN: 'FORBIDDEN',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  SCOPE_ACCESS_DENIED: 'SCOPE_ACCESS_DENIED',
  HIERARCHY_ACCESS_DENIED: 'HIERARCHY_ACCESS_DENIED',
  DELEGATION_DENIED: 'DELEGATION_DENIED',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = typeof ERROR_CODES[keyof typeof ERROR_CODES];

export class ApiResponse {
  static success<T>(res: Response, data: T, statusCode = 200, message?: string) {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
    });
  }

  static error(res: Response, code: ErrorCode | string, message: string, statusCode = 400, details?: unknown) {
    return res.status(statusCode).json({
      success: false,
      code,
      message,
      ...(details ? { details } : {}),
    });
  }
}
