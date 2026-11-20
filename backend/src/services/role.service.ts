import { prisma } from '../config/database';
import { auditService } from './audit.service';
import { authorizationService } from './authorization.service';
import { RoleStatus } from '@prisma/client';

export class RoleService {
  private static instance: RoleService;

  static getInstance(): RoleService {
    if (!RoleService.instance) {
      RoleService.instance = new RoleService();
    }
    return RoleService.instance;
  }

  async createRole(params: {
    role_name: string;
    role_code: string;
    description?: string;
    status?: RoleStatus;
    is_system_role?: boolean;
    permission_ids?: number[];
    created_by: number;
  }) {
    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(params.created_by);
    const code = params.role_code.trim().toUpperCase();

    if (code === 'SUPER_ADMIN' && !isSuperAdmin) {
      throw new Error('Only Super Administrators can create or configure a SUPER_ADMIN role.');
    }

    if (params.permission_ids && params.permission_ids.length > 0) {
      const delegation = await authorizationService.validateDelegation(params.created_by, params.permission_ids);
      if (!delegation.valid) {
        throw new Error(
          `Delegation Denied: You cannot assign permissions to a role that you do not personally possess (${delegation.unauthorizedPermissions.join(', ')}).`
        );
      }
    }

    const existing = await prisma.role.findFirst({
      where: {
        OR: [{ role_code: code }, { role_name: params.role_name }],
      },
    });

    if (existing) {
      throw new Error(`Role with name '${params.role_name}' or code '${code}' already exists.`);
    }

    const role = await prisma.role.create({
      data: {
        role_name: params.role_name,
        role_code: code,
        description: params.description || null,
        is_system_role: params.is_system_role || false,
        status: params.status || RoleStatus.ACTIVE,
        created_by: params.created_by,
      },
    });

    if (params.permission_ids && params.permission_ids.length > 0) {
      for (const pId of params.permission_ids) {
        await prisma.rolePermission.create({
          data: {
            role_id: role.id,
            permission_id: pId,
            created_by: params.created_by,
          },
        });
      }
    }

    await auditService.recordHistory({
      entity_type: 'ROLE',
      entity_id: role.id,
      action: 'ROLE_CREATED',
      new_data: { role_name: role.role_name, role_code: role.role_code, status: role.status },
      changed_by: params.created_by,
      message: `Role '${role.role_name}' (${role.role_code}) created`,
    });

    return this.getRoleById(role.id);
  }

  async updateRole(
    roleId: number,
    data: {
      role_name?: string;
      role_code?: string;
      description?: string;
      status?: RoleStatus;
      permission_ids?: number[];
    },
    updatedBy: number
  ) {
    const existing = await prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: true },
    });

    if (!existing) {
      throw new Error('Role not found.');
    }

    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(updatedBy);
    if (!isSuperAdmin) {
      if (existing.role_code === 'SUPER_ADMIN' || existing.is_system_role || !existing.created_by) {
        throw new Error('Permission denied: You cannot modify system or platform roles.');
      }
      const subordinateIds = await authorizationService.getSubordinateUserIds(updatedBy);
      if (!subordinateIds.includes(existing.created_by)) {
        throw new Error('Permission denied: You can only modify roles created by you or your subordinates.');
      }
    }

    if (data.permission_ids && data.permission_ids.length > 0) {
      const targetOwner = existing.created_by || updatedBy;
      const delegation = await authorizationService.validateDelegation(targetOwner, data.permission_ids);
      if (!delegation.valid) {
        throw new Error(
          `Delegation Denied: You cannot assign permissions to this role that the role owner does not personally possess (${delegation.unauthorizedPermissions.join(', ')}).`
        );
      }
    }

    const updated = await prisma.role.update({
      where: { id: roleId },
      data: {
        role_name: data.role_name,
        role_code: data.role_code ? data.role_code.trim().toUpperCase() : undefined,
        description: data.description,
        status: data.status,
        updated_by: updatedBy,
      },
    });

    if (data.permission_ids) {
      await prisma.rolePermission.deleteMany({ where: { role_id: roleId } });
      for (const pId of data.permission_ids) {
        await prisma.rolePermission.create({
          data: {
            role_id: roleId,
            permission_id: pId,
            created_by: updatedBy,
          },
        });
      }
    }

    await auditService.recordHistory({
      entity_type: 'ROLE',
      entity_id: roleId,
      action: 'ROLE_UPDATED',
      old_data: { role_name: existing.role_name, role_code: existing.role_code, status: existing.status },
      new_data: data,
      changed_by: updatedBy,
      message: `Role '${existing.role_name}' (${existing.role_code}) updated`,
    });

    return this.getRoleById(roleId);
  }

  async deleteRole(roleId: number, deletedBy: number) {
    const existing = await prisma.role.findUnique({ where: { id: roleId } });
    if (!existing) throw new Error('Role not found.');

    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(deletedBy);
    if (!isSuperAdmin) {
      if (existing.is_system_role || existing.role_code === 'SUPER_ADMIN' || !existing.created_by) {
        throw new Error('Permission denied: System or platform roles cannot be deleted.');
      }
      const subordinateIds = await authorizationService.getSubordinateUserIds(deletedBy);
      if (!subordinateIds.includes(existing.created_by)) {
        throw new Error('Permission denied: You can only delete roles created by you or your subordinates.');
      }
    } else {
      if (existing.is_system_role || existing.role_code === 'SUPER_ADMIN') {
        throw new Error('Permission denied: System roles cannot be deleted.');
      }
    }

    await prisma.role.delete({ where: { id: roleId } });

    await auditService.recordHistory({
      entity_type: 'ROLE',
      entity_id: roleId,
      action: 'ROLE_DELETED',
      old_data: { role_name: existing.role_name, role_code: existing.role_code },
      changed_by: deletedBy,
      message: `Role '${existing.role_name}' (${existing.role_code}) deleted`,
    });

    return true;
  }

  async getRoleById(roleId: number) {
    return prisma.role.findUnique({
      where: { id: roleId },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { user_roles: true },
        },
      },
    });
  }

  async getRoleByCode(code: string) {
    return prisma.role.findUnique({
      where: { role_code: code },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { user_roles: true },
        },
      },
    });
  }

  async getAllRoles(requesterUserId?: number, scope: string = 'all', parentId?: number) {
    const roles = await prisma.role.findMany({
      orderBy: { id: 'asc' },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { user_roles: true },
        },
      },
    });

    // 1. Identify all Super Admin user IDs
    const superAdminUserRoles = await prisma.userRole.findMany({
      where: {
        role: {
          role_code: 'SUPER_ADMIN',
        },
      },
      select: { user_id: true },
    });
    const superAdminUserIds = new Set(superAdminUserRoles.map((ur) => ur.user_id));

    // 2. Fetch creator user details
    const creatorIds = Array.from(
      new Set(roles.map((r) => r.created_by).filter((id): id is number => id !== null && id !== undefined))
    );

    const creators = await prisma.user.findMany({
      where: { id: { in: creatorIds } },
      select: {
        id: true,
        username: true,
        user_roles: {
          select: {
            role: {
              select: {
                role_code: true,
                role_name: true,
              },
            },
          },
        },
      },
    });

    const creatorMap = new Map<number, { username: string; roles: string[] }>();
    for (const c of creators) {
      creatorMap.set(c.id, {
        username: c.username,
        roles: c.user_roles.map((ur) => ur.role.role_code),
      });
    }

    // Operational roles (hide the internal root SUPER_ADMIN role from normal operational lists)
    let enrichedRoles = roles
      .filter((role) => role.role_code !== 'SUPER_ADMIN' && role.role_name !== 'SUPER_ADMIN')
      .map((role) => {
        const creator = role.created_by ? creatorMap.get(role.created_by) || null : null;
        const isSuperAdminCreated = Boolean(
          role.created_by && superAdminUserIds.has(role.created_by)
        );

        return {
          ...role,
          is_super_admin_created: isSuperAdminCreated,
          creator: creator
            ? {
                id: role.created_by,
                username: creator.username,
                roles: creator.roles,
              }
            : null,
        };
      });

    const isSuperAdmin = requesterUserId
      ? await authorizationService.isGlobalSuperAdmin(requesterUserId)
      : false;

    // Non-superadmin users can ONLY see roles created by themselves or their subordinates.
    // They must NEVER see roles created by Super Admin (like OEM_OWNER) or other organizations.
    if (!isSuperAdmin && requesterUserId) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(requesterUserId);
      const allowedCreatorIds = new Set(subordinateIds);
      enrichedRoles = enrichedRoles.filter(
        (r) =>
          !r.is_super_admin_created &&
          !r.is_system_role &&
          r.created_by !== null &&
          r.created_by !== undefined &&
          allowedCreatorIds.has(r.created_by)
      );
    }

    // Handle scoping
    if (scope === 'super_admin_created' || scope === 'platform') {
      return enrichedRoles.filter((r) => r.is_super_admin_created || r.is_system_role || !r.created_by);
    }

    if (scope === 'oem_roles') {
      return enrichedRoles.filter((r) => !r.is_super_admin_created && !r.is_system_role && r.created_by);
    }

    if (scope === 'assignable') {
      // Direct user creation from Super Admin occurs ONLY when:
      // 1) parentId is explicitly a Super Admin user, OR
      // 2) no parentId is specified AND requester is Super Admin.
      let isDirectSuperAdminCreate = false;

      if (parentId) {
        isDirectSuperAdminCreate = await authorizationService.isGlobalSuperAdmin(parentId);
      } else if (requesterUserId) {
        isDirectSuperAdminCreate = await authorizationService.isGlobalSuperAdmin(requesterUserId);
      }

      // If creating a direct user from Super Admin:
      // Return roles created by Super Admin (e.g. OEM_OWNER, etc.)
      if (isDirectSuperAdminCreate) {
        return enrichedRoles.filter((r) => r.is_super_admin_created);
      }

      // Otherwise, this is a SUB-USER CREATION:
      // "super admin roles show only create direct user from super admin only"
      // Sub-users must NEVER see or receive super admin created roles!
      // Return ONLY roles created under the target parent (or requester if parentId not set)
      const targetParentId = parentId || requesterUserId;
      if (targetParentId) {
        // Return only roles created by this parent user / OEM
        return enrichedRoles.filter((r) => r.created_by === targetParentId);
      }

      return [];
    }

    return enrichedRoles;
  }

  async assignPermissionsToRole(roleId: number, permissionIds: number[], updatedBy: number) {
    return this.updateRole(roleId, { permission_ids: permissionIds }, updatedBy);
  }
}

export const roleService = RoleService.getInstance();
