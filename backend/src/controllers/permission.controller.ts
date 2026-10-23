import { Response, NextFunction } from 'express';
import { permissionService } from '../services/permission.service';
import { createPermissionSchema, updatePermissionSchema, directPermissionAssignSchema } from '../validators/permission.validator';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class PermissionController {
  static async getAllPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const perms = await permissionService.getAllPermissions();
      return ApiResponse.success(res, perms);
    } catch (err) {
      next(err);
    }
  }

  static async getPermissionById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const perm = await permissionService.getPermissionById(id);
      if (!perm) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Permission not found.', 404);
      }
      return ApiResponse.success(res, perm);
    } catch (err) {
      next(err);
    }
  }

  static async getPermissionByCode(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const code = req.params.code as string;
      const perm = await permissionService.getPermissionByCode(code);
      if (!perm) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Permission not found.', 404);
      }
      return ApiResponse.success(res, perm);
    } catch (err) {
      next(err);
    }
  }

  static async getPermissionsByModule(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const moduleName = req.params.moduleName as string;
      const perms = await permissionService.getPermissionsByModule(moduleName);
      return ApiResponse.success(res, perms);
    } catch (err) {
      next(err);
    }
  }

  static async createPermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = createPermissionSchema.parse(req.body);

      const perm = await permissionService.createPermission({
        ...validated,
        created_by: currentUserId,
      });

      return ApiResponse.success(res, perm, 201, 'Permission created successfully');
    } catch (err) {
      next(err);
    }
  }

  static async updatePermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const id = parseInt(req.params.id as string, 10);
      const validated = updatePermissionSchema.parse(req.body);

      const updated = await permissionService.updatePermission(id, validated, currentUserId);
      return ApiResponse.success(res, updated, 200, 'Permission updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async deletePermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id as string, 10);
      await permissionService.deletePermission(id);
      return ApiResponse.success(res, { deleted: true }, 200, 'Permission deleted successfully');
    } catch (err) {
      next(err);
    }
  }

  static async assignDirectPermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = directPermissionAssignSchema.parse(req.body);

      const result = await permissionService.assignDirectPermission({
        user_id: validated.user_id,
        permission_id: validated.permission_id,
        assigned_by: currentUserId,
      });

      return ApiResponse.success(res, result, 200, 'Direct permission assigned successfully');
    } catch (err) {
      next(err);
    }
  }

  static async revokeDirectPermission(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const userId = parseInt(req.params.userId as string, 10);
      const permissionId = parseInt(req.params.permissionId as string, 10);

      await permissionService.revokeDirectPermission(userId, permissionId, currentUserId);
      return ApiResponse.success(res, { revoked: true }, 200, 'Direct permission revoked successfully');
    } catch (err) {
      next(err);
    }
  }
}
