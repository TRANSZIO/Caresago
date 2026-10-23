import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { authorizationService } from '../services/authorization.service';
import { ApiResponse, ERROR_CODES } from '../utils/response';

export function requireScope(scopeTypeGetter: (req: AuthenticatedRequest) => string, scopeIdGetter: (req: AuthenticatedRequest) => string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Authentication required.', 401);
    }

    const scopeType = scopeTypeGetter(req);
    const scopeId = scopeIdGetter(req);

    const hasScope = await authorizationService.checkScope(req.user.id, scopeType, scopeId);
    if (!hasScope) {
      return ApiResponse.error(
        res,
        ERROR_CODES.SCOPE_ACCESS_DENIED,
        `Access denied for scope ${scopeType}:${scopeId}`,
        403
      );
    }

    next();
  };
}

export function requireHierarchy(targetUserIdGetter: (req: AuthenticatedRequest) => number) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Authentication required.', 401);
    }

    const targetUserId = targetUserIdGetter(req);
    const hasAccess = await authorizationService.checkHierarchyAccess(req.user.id, targetUserId);

    if (!hasAccess) {
      return ApiResponse.error(
        res,
        ERROR_CODES.HIERARCHY_ACCESS_DENIED,
        'Access denied: You do not have hierarchical authority over this user.',
        403
      );
    }

    next();
  };
}
