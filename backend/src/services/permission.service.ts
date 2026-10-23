import { prisma } from '../config/database';
import { PermissionStatus } from '@prisma/client';
import { authorizationService } from './authorization.service';

export class PermissionService {
  private static instance: PermissionService;

  static getInstance(): PermissionService {
    if (!PermissionService.instance) {
      PermissionService.instance = new PermissionService();
    }
    return PermissionService.instance;
  }

  async createPermission(params: {
    permission_name: string;
    permission_code: string;
    module_name?: string;
    description?: string;
    status?: PermissionStatus;
    is_system_permission?: boolean;
    created_by?: number;
  }) {
    const code = params.permission_code.trim().toUpperCase();
    const existing = await prisma.permission.findUnique({
      where: { permission_code: code },
    });

    if (existing) {
      throw new Error(`Permission code '${code}' already exists.`);
    }

    return prisma.permission.create({
      data: {
        permission_name: params.permission_name,
        permission_code: code,
        module_name: params.module_name || null,
        description: params.description || null,
        status: params.status || PermissionStatus.ACTIVE,
        is_system_permission: params.is_system_permission !== undefined ? params.is_system_permission : true,
        created_by: params.created_by,
      },
    });
  }

  async getPermissionById(id: number) {
    return prisma.permission.findUnique({
      where: { id },
    });
  }

  async getPermissionByCode(code: string) {
    return prisma.permission.findUnique({
      where: { permission_code: code.trim().toUpperCase() },
    });
  }

  async getAllPermissions() {
    return prisma.permission.findMany({
      orderBy: [{ module_name: 'asc' }, { permission_code: 'asc' }],
    });
  }

  async getPermissionsByModule(moduleName: string) {
    return prisma.permission.findMany({
      where: { module_name: moduleName },
      orderBy: { permission_code: 'asc' },
    });
  }

  async updatePermission(
    id: number,
    data: {
      permission_name?: string;
      module_name?: string;
      description?: string;
      status?: PermissionStatus;
    },
    updatedBy?: number
  ) {
    const existing = await prisma.permission.findUnique({ where: { id } });
    if (!existing) throw new Error('Permission not found.');

    return prisma.permission.update({
      where: { id },
      data: {
        ...data,
        updated_by: updatedBy,
      },
    });
  }

  async deletePermission(id: number) {
    const existing = await prisma.permission.findUnique({ where: { id } });
    if (!existing) throw new Error('Permission not found.');

    if (existing.is_system_permission) {
      throw new Error('System permissions cannot be deleted.');
    }

    await prisma.permission.delete({ where: { id } });
    return true;
  }

  async assignDirectPermission(params: {
    user_id: number;
    permission_id: number;
    assigned_by: number;
  }) {
    const delegation = await authorizationService.validateDelegation(params.assigned_by, [params.permission_id]);
    if (!delegation.valid) {
      throw new Error(`Delegation Denied: You cannot assign permissions you do not personally possess.`);
    }

    const assignment = await prisma.userPermission.upsert({
      where: {
        user_id_permission_id: {
          user_id: params.user_id,
          permission_id: params.permission_id,
        },
      },
      update: {
        updated_by: params.assigned_by,
      },
      create: {
        user_id: params.user_id,
        permission_id: params.permission_id,
        created_by: params.assigned_by,
      },
      include: {
        permission: true,
      },
    });

    await authorizationService.invalidateUserPermissions(params.user_id);
    return assignment;
  }

  async revokeDirectPermission(userId: number, permissionId: number, revokedBy: number) {
    await prisma.userPermission.deleteMany({
      where: {
        user_id: userId,
        permission_id: permissionId,
      },
    });

    await authorizationService.invalidateUserPermissions(userId);
    return true;
  }
}

export const permissionService = PermissionService.getInstance();
