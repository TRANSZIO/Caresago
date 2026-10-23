import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { ApiResponse, ERROR_CODES } from '../utils/response';

export function sessionValidationMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.sessionRecord || req.sessionRecord.status !== 'ACTIVE') {
    return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Session is no longer valid', 401);
  }
  next();
}
