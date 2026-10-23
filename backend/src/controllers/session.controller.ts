import { Response, NextFunction } from 'express';
import { SessionStatus } from '@prisma/client';
import { sessionService } from '../services/session.service';
import { authorizationService } from '../services/authorization.service';
import { parsePagination, formatPaginatedResponse } from '../utils/pagination';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class SessionController {
  static async listSessions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const pagination = parsePagination(req);
      const allowedUserIds = await authorizationService.getSubordinateUserIds(currentUserId);

      const targetUserId = req.query.userId ? parseInt(req.query.userId as string, 10) : undefined;
      const statusParam = req.query.status as string | undefined;
      const status = statusParam && Object.values(SessionStatus).includes(statusParam as SessionStatus)
        ? (statusParam as SessionStatus)
        : undefined;

      if (targetUserId) {
        if (!allowedUserIds.includes(targetUserId)) {
          return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Hierarchy access denied.', 403);
        }
      }

      const result = await sessionService.listSessions({
        userId: targetUserId,
        allowedUserIds: targetUserId ? undefined : allowedUserIds,
        status,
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

  static async getSessionById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const session = await sessionService.getSessionById(id);
      if (!session) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Session not found.', 404);
      }
      return ApiResponse.success(res, session);
    } catch (err) {
      next(err);
    }
  }

  static async getSessionsByUserId(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const userId = parseInt(req.params.userId as string, 10);
      const sessions = await sessionService.getSessionsByUserId(userId);
      return ApiResponse.success(res, sessions);
    } catch (err) {
      next(err);
    }
  }

  static async getAllActiveSessions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const sessions = await sessionService.getAllActiveSessions();
      return ApiResponse.success(res, sessions);
    } catch (err) {
      next(err);
    }
  }

  static async revokeSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const idOrJwt = req.params.sessionId || req.params.id;

      const success = await sessionService.revokeSession(idOrJwt as string, currentUserId);
      if (!success) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Active session not found', 404);
      }

      return ApiResponse.success(res, { revoked: true }, 200, 'Session revoked successfully');
    } catch (err) {
      next(err);
    }
  }

  static async revokeAllUserSessions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const userId = parseInt(req.params.userId as string, 10);

      await sessionService.revokeAllUserSessions(userId, currentUserId);
      return ApiResponse.success(res, { revoked: true }, 200, 'All user sessions revoked successfully');
    } catch (err) {
      next(err);
    }
  }
}
