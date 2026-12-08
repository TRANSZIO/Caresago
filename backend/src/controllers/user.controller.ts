import { Response, NextFunction } from 'express';
import { userService } from '../services/user.service';
import { authorizationService } from '../services/authorization.service';
import { generateUniqueEmployeeId } from '../utils/customer-id';
import { createUserSchema, updateUserSchema, updateUserStatusSchema, assignUserPermissionsSchema } from '../validators/user.validator';
import { changePasswordSchema } from '../validators/auth.validator';
import { parsePagination, formatPaginatedResponse } from '../utils/pagination';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class UserController {
  static async generateEmployeeId(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const employeeId = await generateUniqueEmployeeId();
      return ApiResponse.success(res, { employee_id: employeeId });
    } catch (err) {
      next(err);
    }
  }

  static async listUsers(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const pagination = parsePagination(req);
      const parentId = req.query.parent_id !== undefined ? parseInt(req.query.parent_id as string, 10) : undefined;
      const directOnly = req.query.direct === 'true';
      const role = typeof req.query.role === 'string' && req.query.role !== 'ALL' ? req.query.role : undefined;

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      // Hierarchical boundary: Users only see self + subordinates unless global super admin
      const allowedUserIds = await authorizationService.getSubordinateUserIds(currentUserId);

      const result = await userService.listUsers({
        limit: pagination.limit,
        skip: pagination.skip,
        search: pagination.search,
        status: req.query.status as any,
        role,
        parentId,
        directOnly,
        requesterUserId: currentUserId,
        isSuperAdmin,
        allowedUserIds,
      });

      return ApiResponse.success(
        res,
        {
          ...formatPaginatedResponse(result.items, result.total, pagination.page, pagination.limit),
          summary: result.summary,
        }
      );
    } catch (err) {
      next(err);
    }
  }

  static async getUserById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      const hasAccess = await authorizationService.checkHierarchyAccess(currentUserId, targetUserId);
      if (!hasAccess) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Access denied: User is not within your managed accounts.', 403);
      }

      const user = await userService.getUserById(targetUserId);
      if (!user) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'User not found.', 404);
      }

      return ApiResponse.success(res, user);
    } catch (err) {
      next(err);
    }
  }

  static async getUserByUsername(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const username = req.params.username as string;
      const user = await userService.getUserByUsername(username);
      if (!user) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'User not found.', 404);
      }

      return ApiResponse.success(res, user);
    } catch (err) {
      next(err);
    }
  }

  static async createUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = createUserSchema.parse(req.body);

      // If created by Super Admin and a parent OEM/Admin is specified,
      // assign ownership (created_by) to that OEM so the user is managed inside that OEM
      const isSuperAdmin =
        (req.user?.roles && Array.isArray(req.user.roles) && req.user.roles.some((r: string) => r.toUpperCase().includes('SUPER_ADMIN'))) ||
        req.user?.username?.toLowerCase() === 'superadmin';

      const effectiveCreatedBy = isSuperAdmin && validated.parent_id ? validated.parent_id : currentUserId;

      const user = await userService.createUser({
        ...validated,
        created_by: effectiveCreatedBy,
      });

      return ApiResponse.success(res, user, 201, 'User created successfully');
    } catch (err) {
      next(err);
    }
  }

  static async updateUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      const hasAccess = await authorizationService.checkHierarchyAccess(currentUserId, targetUserId);
      if (!hasAccess) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Access denied: User is not within your managed accounts.', 403);
      }

      const validated = updateUserSchema.parse(req.body);
      const user = await userService.updateUser(targetUserId, validated, currentUserId);

      return ApiResponse.success(res, user, 200, 'User updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async updateUserStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      const hasAccess = await authorizationService.checkHierarchyAccess(currentUserId, targetUserId);
      if (!hasAccess) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Access denied: User is not within your managed accounts.', 403);
      }

      const validated = updateUserStatusSchema.parse(req.body);
      const result = await userService.updateUserStatus(targetUserId, validated.status, currentUserId);

      return ApiResponse.success(res, result, 200, 'User status updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async deleteUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      const hasAccess = await authorizationService.checkHierarchyAccess(currentUserId, targetUserId);
      if (!hasAccess) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Access denied: User is not within your managed accounts.', 403);
      }

      await userService.deleteUser(targetUserId, currentUserId);
      return ApiResponse.success(res, { deleted: true }, 200, 'User deleted successfully');
    } catch (err) {
      next(err);
    }
  }

  static async assignUserPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);
      const validated = assignUserPermissionsSchema.parse(req.body);

      const result = await userService.assignUserPermissions(targetUserId, validated.permission_ids, currentUserId);
      return ApiResponse.success(res, result, 200, 'User permissions updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async changePassword(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      if (currentUserId !== targetUserId) {
        const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
        if (!isSuperAdmin) {
          return ApiResponse.error(res, ERROR_CODES.FORBIDDEN, 'You can only change your own password.', 403);
        }
      }

      const validated = changePasswordSchema.parse(req.body);
      await userService.changePassword(targetUserId, validated.oldPassword, validated.newPassword);

      return ApiResponse.success(res, { changed: true }, 200, 'Password updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async getUserLoginHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const targetUserId = parseInt(req.params.id as string, 10);

      const hasAccess = await authorizationService.checkHierarchyAccess(currentUserId, targetUserId);
      if (!hasAccess) {
        return ApiResponse.error(res, ERROR_CODES.HIERARCHY_ACCESS_DENIED, 'Access denied: User is not within your managed accounts.', 403);
      }

      const history = await userService.getUserLoginHistory(targetUserId);
      return ApiResponse.success(res, history, 200, 'User login history fetched successfully');
    } catch (err) {
      next(err);
    }
  }
}
