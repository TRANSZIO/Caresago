import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { authorizationService } from '../services/authorization.service';
import { ApiResponse, ERROR_CODES } from '../utils/response';

export function requirePermission(permissionCode: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Authentication required.', 401);
    }

    const hasPerm = await authorizationService.hasPermission(req.user.id, permissionCode);
    if (!hasPerm) {
      return ApiResponse.error(
        res,
        ERROR_CODES.PERMISSION_DENIED,
        `Forbidden: Missing required permission '${permissionCode}'`,
        403
      );
    }

    // Populate user's effective permissions on the request
    const effective = await authorizationService.getEffectivePermissions(req.user.id);
    req.user.effectivePermissions = effective.effectiveList;

    next();
  };
}

export function requireAnyPermission(permissionCodes: string[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Authentication required.', 401);
    }

    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user.id);
    if (isSuperAdmin) {
      const effective = await authorizationService.getEffectivePermissions(req.user.id);
      req.user.effectivePermissions = effective.effectiveList;
      return next();
    }

    for (const code of permissionCodes) {
      const has = await authorizationService.hasPermission(req.user.id, code);
      if (has) {
        const effective = await authorizationService.getEffectivePermissions(req.user.id);
        req.user.effectivePermissions = effective.effectiveList;
        return next();
      }
    }

    return ApiResponse.error(
      res,
      ERROR_CODES.PERMISSION_DENIED,
      `Forbidden: Requires one of [${permissionCodes.join(', ')}]`,
      403
    );
  };
}
