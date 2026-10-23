import { Response, NextFunction } from 'express';
import { logService } from '../services/log.service';
import { authorizationService } from '../services/authorization.service';
import { parsePagination, formatPaginatedResponse } from '../utils/pagination';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class LogController {
  static async listLogs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const pagination = parsePagination(req);
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      const allowedUserIds = await authorizationService.getSubordinateUserIds(currentUserId);

      const userId = req.query.userId ? parseInt(req.query.userId as string, 10) : undefined;
      if (userId) {
        if (!allowedUserIds.includes(userId)) {
          return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Hierarchy access denied.', 403);
        }
      }

      const eventType = req.query.eventType as string;
      const module = req.query.module as string;

      const result = await logService.getLogs({
        userId,
        allowedUserIds: (isSuperAdmin && !userId) ? undefined : allowedUserIds,
        eventType,
        module,
        limit: pagination.limit,
        skip: pagination.skip,
      });

      return ApiResponse.success(
        res,
        formatPaginatedResponse(result.items, result.total, pagination.page, pagination.limit)
      );
    } catch (err) {
      next(err);
    }
  }
}
