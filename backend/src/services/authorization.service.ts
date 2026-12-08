import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { EffectivePermissionResult } from '../types/permission';

export class AuthorizationService {
  private static instance: AuthorizationService;

  static getInstance(): AuthorizationService {
    if (!AuthorizationService.instance) {
      AuthorizationService.instance = new AuthorizationService();
    }
    return AuthorizationService.instance;
  }

  // 1. Get active roles for a user
  async getUserRoles(userId: number) {
    const userRoles = await prisma.userRole.findMany({
      where: {
        user_id: userId,
      },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    return userRoles.map((ur) => ur.role);
  }

  // Check if user is Super Admin
  async isGlobalSuperAdmin(userId: number): Promise<boolean> {
    const roles = await this.getUserRoles(userId);
    return roles.some((r) => r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN');
  }

  // 2. Get role permissions
  async getRolePermissions(roleIds: number[]) {
    if (roleIds.length === 0) return [];

    const rolePermissions = await prisma.rolePermission.findMany({
      where: {
        role_id: { in: roleIds },
        permission: { status: 'ACTIVE' },
      },
      include: { permission: true },
    });

    return rolePermissions.map((rp) => rp.permission);
  }

  // 3. Get direct user permissions
  async getDirectPermissions(userId: number) {
    const direct = await prisma.userPermission.findMany({
      where: {
        user_id: userId,
        permission: { status: 'ACTIVE' },
      },
      include: { permission: true },
    });

    return direct;
  }

  // 4. Compute Effective Permissions (Role Permissions + Direct User Permissions)
  async getEffectivePermissions(userId: number): Promise<EffectivePermissionResult> {
    const cacheKey = `user_perms:${userId}`;
    const cached = await redis.get(cacheKey);

    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return {
          allowedPermissions: new Set(parsed.allowed),
          deniedPermissions: new Set(parsed.denied),
          effectiveList: parsed.effective,
        };
      } catch {
        // fallback
      }
    }

    const roles = await this.getUserRoles(userId);
    const isSuperAdmin = roles.some((r) => r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN');

    // If Super Admin, fetch all active permissions
    if (isSuperAdmin) {
      const allPerms = await prisma.permission.findMany({
        where: { status: 'ACTIVE' },
      });
      const effectiveList = allPerms.map((p) => p.permission_code);
      const res = {
        allowedPermissions: new Set(effectiveList),
        deniedPermissions: new Set<string>(),
        effectiveList,
      };

      await redis.set(
        cacheKey,
        JSON.stringify({
          allowed: Array.from(res.allowedPermissions),
          denied: [],
          effective: effectiveList,
        }),
        300
      );

      return res;
    }

    // Role permissions
    const allowed = new Set<string>();
    for (const role of roles) {
      if (role.status === 'ACTIVE') {
        for (const rp of role.permissions) {
          if (rp.permission.status === 'ACTIVE') {
            allowed.add(rp.permission.permission_code);
          }
        }
      }
    }

    // Direct user permissions
    const directPerms = await this.getDirectPermissions(userId);
    for (const dp of directPerms) {
      if (dp.permission.status === 'ACTIVE') {
        allowed.add(dp.permission.permission_code);
      }
    }

    const effectiveList = Array.from(allowed);

    const result: EffectivePermissionResult = {
      allowedPermissions: allowed,
      deniedPermissions: new Set<string>(),
      effectiveList,
    };

    await redis.set(
      cacheKey,
      JSON.stringify({
        allowed: Array.from(allowed),
        denied: [],
        effective: effectiveList,
      }),
      300
    );

    return result;
  }

  // 5. Invalidate Permission Cache
  async invalidateUserPermissions(userId: number) {
    await redis.del(`user_perms:${userId}`);
  }

  // 6. Check single permission
  async hasPermission(userId: number, requiredPermissionCode: string): Promise<boolean> {
    const { allowedPermissions } = await this.getEffectivePermissions(userId);
    return allowedPermissions.has(requiredPermissionCode);
  }

  // 7. Check Scope
  async checkScope(
    userId: number,
    requiredScopeType: string,
    requiredScopeId: string
  ): Promise<boolean> {
    const isSuperAdmin = await this.isGlobalSuperAdmin(userId);
    if (isSuperAdmin) return true;
    return true;
  }

  // 8. Hierarchy Authorization (Check if targetUserId is self or subordinate)
  async checkHierarchyAccess(currentUserId: number, targetUserId: number): Promise<boolean> {
    if (currentUserId === targetUserId) {
      return true;
    }

    const isSuperAdmin = await this.isGlobalSuperAdmin(currentUserId);
    if (isSuperAdmin) {
      return true;
    }

    const allowedIds = await this.getSubordinateUserIds(currentUserId);
    return allowedIds.includes(targetUserId);
  }

  // 9. Get all subordinate user IDs for a user (transitive tree + created_by)
  async getSubordinateUserIds(userId: number): Promise<number[]> {
    const isSuperAdmin = await this.isGlobalSuperAdmin(userId);
    if (isSuperAdmin) {
      const all = await prisma.user.findMany({
        where: { deleted_at: null },
        select: { id: true },
      });
      return all.map((u) => u.id);
    }

    const subordinateIds = new Set<number>([userId]);
    const queue: number[] = [userId];

    while (queue.length > 0) {
      const parentId = queue.shift()!;

      // Traverse users created by parentId (creator lineage)
      const directlyCreated = await prisma.user.findMany({
        where: {
          created_by: parentId,
          deleted_at: null,
        },
        select: { id: true },
      });

      for (const child of directlyCreated) {
        if (!subordinateIds.has(child.id)) {
          subordinateIds.add(child.id);
          queue.push(child.id);
        }
      }
    }

    return Array.from(subordinateIds);
  }

  // 10. Get all user IDs within the same OEM organization hierarchy
  async getOrganizationUserIds(userId: number): Promise<number[]> {
    const isSuperAdmin = await this.isGlobalSuperAdmin(userId);
    if (isSuperAdmin) {
      const all = await prisma.user.findMany({
        where: { deleted_at: null },
        select: { id: true },
      });
      return all.map((u) => u.id);
    }

    // Traverse UP to find OEM root (user whose created_by is null or whose created_by is SuperAdmin)
    let currentId = userId;
    let oemRootId = userId;
    const visited = new Set<number>([userId]);

    while (true) {
      const u = await prisma.user.findUnique({
        where: { id: currentId },
        select: { id: true, created_by: true },
      });
      if (!u || !u.created_by) {
        oemRootId = currentId;
        break;
      }
      const parentIsSuperAdmin = await this.isGlobalSuperAdmin(u.created_by);
      if (parentIsSuperAdmin) {
        // u was created directly by SuperAdmin, so u is the OEM root!
        oemRootId = u.id;
        break;
      }
      if (visited.has(u.created_by)) {
        break;
      }
      visited.add(u.created_by);
      currentId = u.created_by;
      oemRootId = currentId;
    }

    // Return all subordinate user IDs for this OEM root
    return await this.getSubordinateUserIds(oemRootId);
  }

  // 11. Get Super Admin User IDs (platform owners)
  async getSuperAdminUserIds(): Promise<number[]> {
    const superAdmins = await prisma.user.findMany({
      where: {
        deleted_at: null,
        OR: [
          { username: 'superadmin' },
          { user_roles: { some: { role: { role_code: 'SUPER_ADMIN' } } } },
        ],
      },
      select: { id: true },
    });
    return superAdmins.map((u) => u.id);
  }

  // 12. Permission Delegation Enforcement (Assigner can only assign what they have)
  async validateDelegation(
    assignerUserId: number,
    targetPermissionIds: number[]
  ): Promise<{ valid: boolean; unauthorizedPermissions: string[] }> {
    const isSuperAdmin = await this.isGlobalSuperAdmin(assignerUserId);
    if (isSuperAdmin) {
      return { valid: true, unauthorizedPermissions: [] };
    }

    const assignerEffective = await this.getEffectivePermissions(assignerUserId);

    const targetPermissions = await prisma.permission.findMany({
      where: { id: { in: targetPermissionIds } },
    });

    const unauthorized: string[] = [];
    for (const perm of targetPermissions) {
      if (!assignerEffective.allowedPermissions.has(perm.permission_code)) {
        unauthorized.push(perm.permission_code);
      }
    }

    return {
      valid: unauthorized.length === 0,
      unauthorizedPermissions: unauthorized,
    };
  }

  // 11. Role Assignment Delegation Enforcement
  async validateRoleAssignment(
    assignerUserId: number,
    roleIds: number[],
    targetOwnerId?: number
  ): Promise<{ valid: boolean; unauthorizedPermissions: string[]; prohibitedRoles: string[] }> {
    if (!roleIds || roleIds.length === 0) {
      return { valid: true, unauthorizedPermissions: [], prohibitedRoles: [] };
    }

    const effectiveOwnerId = targetOwnerId || assignerUserId;
    const isOwnerSuperAdmin = await this.isGlobalSuperAdmin(effectiveOwnerId);
    const isAssignerSuperAdmin = await this.isGlobalSuperAdmin(assignerUserId);

    const targetRoles = await prisma.role.findMany({
      where: { id: { in: roleIds } },
      include: {
        permissions: {
          include: { permission: true },
        },
      },
    });

    const superAdminUserIds = new Set(await this.getSuperAdminUserIds());
    const prohibitedRoles: string[] = [];
    const targetPermissionIds = new Set<number>();

    for (const r of targetRoles) {
      if (r.role_code === 'SUPER_ADMIN' || r.role_name === 'SUPER_ADMIN') {
        prohibitedRoles.push(r.role_name);
        continue;
      }

      if (isOwnerSuperAdmin && isAssignerSuperAdmin) {
        // Direct user under Super Admin can only receive Super Admin created roles
        if (r.created_by && !superAdminUserIds.has(r.created_by)) {
          prohibitedRoles.push(r.role_name);
        }
      } else {
        // Sub-user can ONLY be assigned roles created by their creator (effectiveOwnerId)
        const isSuperAdminCreated = Boolean(r.created_by && superAdminUserIds.has(r.created_by));
        if (r.is_system_role || isSuperAdminCreated || r.created_by !== effectiveOwnerId) {
          prohibitedRoles.push(r.role_name);
        }
      }

      for (const rp of r.permissions) {
        targetPermissionIds.add(rp.permission_id);
      }
    }

    if (prohibitedRoles.length > 0) {
      return {
        valid: false,
        unauthorizedPermissions: [],
        prohibitedRoles,
      };
    }

    if (isAssignerSuperAdmin) {
      return { valid: true, unauthorizedPermissions: [], prohibitedRoles: [] };
    }

    const delegation = await this.validateDelegation(assignerUserId, Array.from(targetPermissionIds));
    return {
      valid: delegation.valid,
      unauthorizedPermissions: delegation.unauthorizedPermissions,
      prohibitedRoles: [],
    };
  }

  // 12. Central Authorize Method
  async authorize(params: {
    userId: number;
    requiredPermission: string;
    targetUserId?: number;
    scopeType?: string;
    scopeId?: string;
  }): Promise<{ allowed: boolean; reason?: string }> {
    const isSuperAdmin = await this.isGlobalSuperAdmin(params.userId);
    if (isSuperAdmin) return { allowed: true };

    const hasPerm = await this.hasPermission(params.userId, params.requiredPermission);
    if (!hasPerm) {
      return { allowed: false, reason: 'PERMISSION_DENIED' };
    }

    if (params.targetUserId && params.targetUserId !== params.userId) {
      const hasHierarchy = await this.checkHierarchyAccess(params.userId, params.targetUserId);
      if (!hasHierarchy) {
        return { allowed: false, reason: 'HIERARCHY_ACCESS_DENIED' };
      }
    }

    return { allowed: true };
  }
}

export const authorizationService = AuthorizationService.getInstance();
