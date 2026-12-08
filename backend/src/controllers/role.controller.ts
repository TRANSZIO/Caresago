import { Response, NextFunction } from 'express';
import { roleService } from '../services/role.service';
import { userService } from '../services/user.service';
import { authorizationService } from '../services/authorization.service';
import { createRoleSchema, updateRoleSchema, assignRoleSchema, assignRolePermissionsSchema } from '../validators/role.validator';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class RoleController {
  static async listRoles(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user?.id;
      const scope = (req.query.scope as string) || 'my';
      const parentId = req.query.parent_id ? parseInt(req.query.parent_id as string, 10) : undefined;
      const roles = await roleService.getAllRoles(currentUserId, scope, parentId);
      return ApiResponse.success(res, roles);
    } catch (err) {
      next(err);
    }
  }

  static async getRoleById(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user?.id;
      const roleId = parseInt(req.params.id as string, 10);
      const role = await roleService.getRoleById(roleId);
      if (!role) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Role not found.', 404);
      }

      if (currentUserId) {
        const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
        if (!isSuperAdmin && role.created_by !== currentUserId) {
          return ApiResponse.error(
            res,
            ERROR_CODES.FORBIDDEN,
            'Access denied: You can only view roles created by you.',
            403
          );
        }
      }

      return ApiResponse.success(res, role);
    } catch (err) {
      next(err);
    }
  }

  static async getRoleByCode(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const code = req.params.code as string;
      const role = await roleService.getRoleByCode(code);
      if (!role) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Role not found.', 404);
      }
      return ApiResponse.success(res, role);
    } catch (err) {
      next(err);
    }
  }

  static async createRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = createRoleSchema.parse(req.body);
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      let effectiveCreatedBy = currentUserId;
      if (validated.created_by && validated.created_by !== currentUserId) {
        if (isSuperAdmin || (await authorizationService.checkHierarchyAccess(currentUserId, validated.created_by))) {
          effectiveCreatedBy = validated.created_by;
        } else {
          return ApiResponse.error(
            res,
            ERROR_CODES.FORBIDDEN,
            'Access denied: Target user is not within your managed hierarchy.',
            403
          );
        }
      }

      const role = await roleService.createRole({
        ...validated,
        created_by: effectiveCreatedBy,
      });

      return ApiResponse.success(res, role, 201, 'Role created successfully');
    } catch (err) {
      next(err);
    }
  }

  static async updateRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const roleId = parseInt(req.params.id as string, 10);
      const validated = updateRoleSchema.parse(req.body);

      const updated = await roleService.updateRole(roleId, validated, currentUserId);
      return ApiResponse.success(res, updated, 200, 'Role updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async deleteRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const roleId = parseInt(req.params.id as string, 10);

      await roleService.deleteRole(roleId, currentUserId);
      return ApiResponse.success(res, { deleted: true }, 200, 'Role deleted successfully');
    } catch (err) {
      next(err);
    }
  }

  static async assignPermissionsToRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const roleId = parseInt(req.params.roleId as string, 10);
      const validated = assignRolePermissionsSchema.parse(req.body);

      const updated = await roleService.assignPermissionsToRole(roleId, validated.permission_ids, currentUserId);
      return ApiResponse.success(res, updated, 200, 'Role permissions updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async assignRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = assignRoleSchema.parse(req.body);

      const result = await userService.assignRoleToUser({
        user_id: validated.user_id,
        role_id: validated.role_id,
        start_at: validated.start_at ? new Date(validated.start_at) : undefined,
        end_at: validated.end_at ? new Date(validated.end_at) : undefined,
        assigned_by: currentUserId,
      });

      return ApiResponse.success(res, result, 200, 'Role assigned to user successfully');
    } catch (err) {
      next(err);
    }
  }

  static async unassignRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const userId = req.body?.user_id ? parseInt(req.body.user_id as string, 10) : undefined;
      const roleId = req.body?.role_id ? parseInt(req.body.role_id as string, 10) : undefined;

      if (!userId || !roleId) {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, 'user_id and role_id are required in request body.', 400);
      }

      await userService.removeRoleFromUser(userId, roleId, currentUserId);
      return ApiResponse.success(res, { unassigned: true }, 200, 'Role removed from user successfully');
    } catch (err) {
      next(err);
    }
  }
}
