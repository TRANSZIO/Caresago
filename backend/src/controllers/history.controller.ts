import { Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { auditService } from '../services/audit.service';
import { authorizationService } from '../services/authorization.service';
import { parsePagination, formatPaginatedResponse } from '../utils/pagination';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class HistoryController {
  static async listHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const pagination = parsePagination(req);
      const entityType = req.query.entityType as string;
      const entityId = req.query.entityId as string;

      const result = await auditService.getHistory({
        entityType,
        entityId,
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

  static async listLoginHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const pagination = parsePagination(req);
      const allowedUserIds = await authorizationService.getSubordinateUserIds(currentUserId);

      const userId = req.query.userId ? parseInt(req.query.userId as string, 10) : undefined;
      if (userId && !allowedUserIds.includes(userId)) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Hierarchy access denied.', 403);
      }

      const where: any = userId ? { user_id: userId } : { user_id: { in: allowedUserIds } };

      const [items, total] = await Promise.all([
        prisma.loginHistory.findMany({
          where,
          orderBy: { login_time: 'desc' },
          take: pagination.limit,
          skip: pagination.skip,
          include: {
            user: {
              select: { id: true, username: true, employee_id: true, full_name: true, email: true },
            },
          },
        }),
        prisma.loginHistory.count({ where }),
      ]);

      return ApiResponse.success(
        res,
        formatPaginatedResponse(items, total, pagination.page, pagination.limit)
      );
    } catch (err) {
      next(err);
    }
  }
}

