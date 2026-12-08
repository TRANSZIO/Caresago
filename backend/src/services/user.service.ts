
import { prisma } from '../config/database';
import { PasswordUtil } from '../utils/password';
import { generateUniqueEmployeeId } from '../utils/customer-id';
import { eventPublisher } from '../realtime/event-publisher';
import { auditService } from './audit.service';
import { authorizationService } from './authorization.service';
import { REALTIME_EVENTS } from '../constants/events';
import { UserStatus } from '@prisma/client';

export class UserService {
  private static instance: UserService;

  static getInstance(): UserService {
    if (!UserService.instance) {
      UserService.instance = new UserService();
    }
    return UserService.instance;
  }

  async createUser(params: {
    employee_id?: string;
    customer_id?: string;
    full_name?: string;
    username: string;
    email: string;
    password: string;
    mobile_number?: string;
    phone?: string;
    address?: string;
    profile_image_url?: string;
    status?: UserStatus;
    role_ids?: number[];
    parent_id?: number;
    created_by: number;
  }) {
    // 1. Role Assignment Delegation Check
    if (params.role_ids && params.role_ids.length > 0) {
      const roleCheck = await authorizationService.validateRoleAssignment(
        params.created_by,
        params.role_ids,
        params.created_by
      );
      if (!roleCheck.valid) {
        if (roleCheck.prohibitedRoles.length > 0) {
          throw new Error(`Delegation Denied: You cannot assign system or unassigned creator roles (${roleCheck.prohibitedRoles.join(', ')}).`);
        }
        throw new Error(
          `Delegation Denied: You cannot assign roles with permissions you do not personally possess (${roleCheck.unauthorizedPermissions.join(', ')}).`
        );
      }
    }

    // 2. Validate organization parent if provided
    if (params.parent_id && params.parent_id !== params.created_by) {
      const hasAccess = await authorizationService.checkHierarchyAccess(params.created_by, params.parent_id);
      if (!hasAccess) {
        throw new Error('Access Denied: Specified parent entity is not within your managed accounts.');
      }
    }

    // 3. Resolve Employee ID (12 chars: TZ + YYYY + MM + 4 digits)
    const empIdCandidate = params.employee_id || params.customer_id;
    const employee_id = empIdCandidate && empIdCandidate.trim().length > 0
      ? empIdCandidate.trim().slice(0, 12)
      : await generateUniqueEmployeeId();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { employee_id },
          { username: params.username },
          { email: params.email },
        ],
      },
    });

    if (existing) {
      if (existing.employee_id === employee_id) {
        throw new Error(`User with Employee ID '${employee_id}' already exists.`);
      }
      if (existing.username === params.username) {
        throw new Error(`User with Username '${params.username}' already exists.`);
      }
      throw new Error(`User with Email '${params.email}' already exists.`);
    }

    const hashedPassword = await PasswordUtil.hash(params.password);
    const mobile_number = params.mobile_number || params.phone || null;
    const full_name = (params.full_name && params.full_name.trim().length > 0)
      ? params.full_name.trim()
      : params.username;

    const user = await prisma.user.create({
      data: {
        employee_id,
        full_name,
        username: params.username,
        email: params.email,
        password: hashedPassword,
        mobile_number,
        address: params.address || null,
        profile_image_url: params.profile_image_url || null,
        status: params.status || UserStatus.ACTIVE,
        created_by: params.created_by,
      },
    });

    // Assign roles if provided
    if (params.role_ids && params.role_ids.length > 0) {
      for (const roleId of params.role_ids) {
        await prisma.userRole.create({
          data: {
            user_id: user.id,
            role_id: roleId,
            created_by: params.created_by,
          },
        });
      }
    }

    const safeUser = {
      id: user.id,
      employee_id: user.employee_id,
      full_name: user.full_name,
      username: user.username,
      email: user.email,
      mobile_number: user.mobile_number,
      profile_image_url: user.profile_image_url,
      status: user.status,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };

    await auditService.recordHistory({
      entity_type: 'USER',
      entity_id: user.id,
      action: 'USER_CREATED',
      new_data: safeUser,
      changed_by: params.created_by,
    });

    await eventPublisher.publish({
      event: REALTIME_EVENTS.USER_CREATED,
      entity: 'USER',
      entity_id: user.id,
      data: safeUser,
    });

    return safeUser;
  }

  async updateUser(
    userId: number,
    data: {
      full_name?: string;
      email?: string;
      password?: string;
      mobile_number?: string;
      phone?: string;
      address?: string;
      profile_image_url?: string;
      status?: UserStatus;
      role_ids?: number[];
    },
    updatedBy: number
  ) {
    const existing = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
      include: { user_roles: true },
    });

    if (!existing) {
      throw new Error('User not found.');
    }

    const updateData: {
      full_name?: string;
      email?: string;
      password?: string;
      mobile_number?: string | null;
      address?: string | null;
      profile_image_url?: string | null;
      status?: UserStatus;
      updated_by: number;
    } = {
      updated_by: updatedBy,
    };

    if (data.full_name) updateData.full_name = data.full_name;
    if (data.email) updateData.email = data.email;
    if (data.mobile_number !== undefined) updateData.mobile_number = data.mobile_number;
    else if (data.phone !== undefined) updateData.mobile_number = data.phone;
    if (data.address !== undefined) (updateData as any).address = data.address || null;
    if (data.profile_image_url !== undefined) updateData.profile_image_url = data.profile_image_url;
    if (data.status) updateData.status = data.status;
    if (data.password) {
      updateData.password = await PasswordUtil.hash(data.password);
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    // Update roles if provided
    if (data.role_ids) {
      const targetOwnerId = existing.created_by || updatedBy;
      const roleCheck = await authorizationService.validateRoleAssignment(updatedBy, data.role_ids, targetOwnerId);
      if (!roleCheck.valid) {
        if (roleCheck.prohibitedRoles.length > 0) {
          throw new Error(`Delegation Denied: You cannot assign system or external roles (${roleCheck.prohibitedRoles.join(', ')}).`);
        }
        throw new Error(
          `Delegation Denied: You cannot assign roles with permissions you do not personally possess (${roleCheck.unauthorizedPermissions.join(', ')}).`
        );
      }

      await prisma.userRole.deleteMany({ where: { user_id: userId } });
      for (const rId of data.role_ids) {
        await prisma.userRole.create({
          data: {
            user_id: userId,
            role_id: rId,
            created_by: updatedBy,
          },
        });
      }
      await authorizationService.invalidateUserPermissions(userId);
    }

    const safeUser = {
      id: updated.id,
      employee_id: updated.employee_id,
      full_name: updated.full_name,
      username: updated.username,
      email: updated.email,
      mobile_number: updated.mobile_number,
      address: (updated as any).address,
      profile_image_url: updated.profile_image_url,
      status: updated.status,
      updated_at: updated.updated_at,
    };

    await auditService.recordHistory({
      entity_type: 'USER',
      entity_id: userId,
      action: 'USER_UPDATED',
      old_data: {
        email: existing.email,
        full_name: existing.full_name,
        status: existing.status,
      },
      new_data: safeUser,
      changed_by: updatedBy,
    });

    await eventPublisher.publish({
      event: REALTIME_EVENTS.USER_UPDATED,
      entity: 'USER',
      entity_id: userId,
      data: safeUser,
    });

    return safeUser;
  }

  async updateUserStatus(userId: number, status: UserStatus, changedBy: number) {
    const existing = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
    });

    if (!existing) {
      throw new Error('User not found.');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status, updated_by: changedBy },
    });

    await auditService.recordHistory({
      entity_type: 'USER',
      entity_id: userId,
      action: 'USER_STATUS_CHANGED',
      old_data: { status: existing.status },
      new_data: { status: updated.status },
      changed_by: changedBy,
    });

    return { id: userId, status: updated.status };
  }

  async deleteUser(userId: number, deletedBy: number) {
    const existing = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
    });

    if (!existing) {
      throw new Error('User not found.');
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        deleted_at: new Date(),
        deleted_by: deletedBy,
        status: UserStatus.INACTIVE,
      },
    });

    await auditService.recordHistory({
      entity_type: 'USER',
      entity_id: userId,
      action: 'USER_DELETED',
      changed_by: deletedBy,
    });

    return true;
  }

  async listUsers(params: {
    limit: number;
    skip: number;
    search?: string;
    status?: UserStatus;
    role?: string;
    parentId?: number;
    directOnly?: boolean;
    requesterUserId?: number;
    isSuperAdmin?: boolean;
    allowedUserIds?: number[];
  }) {
    const andConditions: any[] = [
      { deleted_at: null },
      { username: { not: 'superadmin' } },
      {
        user_roles: {
          none: {
            role: {
              role_code: 'SUPER_ADMIN',
            },
          },
        },
      },
    ];

    if (params.allowedUserIds && params.allowedUserIds.length > 0) {
      andConditions.push({ id: { in: params.allowedUserIds } });
    }

    if (params.parentId !== undefined) {
      if (params.parentId === 0) {
        if (params.requesterUserId) {
          andConditions.push({ id: { not: params.requesterUserId } });
          if (params.isSuperAdmin) {
            andConditions.push({
              OR: [
                { created_by: params.requesterUserId },
                { created_by: null },
              ],
            });
          } else {
            andConditions.push({ created_by: params.requesterUserId });
          }
        } else {
          andConditions.push({ created_by: null });
        }
      } else {
        andConditions.push({ created_by: params.parentId });
      }
    } else if (params.directOnly && params.requesterUserId) {
      andConditions.push({ created_by: params.requesterUserId });
    } else if (!params.isSuperAdmin && params.requesterUserId) {
      // Never include the logged-in non-superadmin user row itself in subordinate listings unless queried directly
      andConditions.push({ id: { not: params.requesterUserId } });
    }

    if (params.role && params.role !== 'ALL') {
      andConditions.push({
        user_roles: {
          some: {
            role: {
              role_code: params.role,
            },
          },
        },
      });
    }

    const baseWhereWithoutStatus = { AND: [...andConditions] };

    if (params.status) {
      andConditions.push({ status: params.status });
    }

    const where = { AND: andConditions };

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      andConditions.push({
        OR: [
          { username: { contains: q } },
          { email: { contains: q } },
          { full_name: { contains: q } },
          { employee_id: { contains: q } },
        ],
      });
      baseWhereWithoutStatus.AND.push({
        OR: [
          { username: { contains: q } },
          { email: { contains: q } },
          { full_name: { contains: q } },
          { employee_id: { contains: q } },
        ],
      });
    }

    const [items, total, activeCount, inactiveCount] = await Promise.all([
      prisma.user.findMany({
        where,
        take: params.limit,
        skip: params.skip,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          employee_id: true,
          full_name: true,
          username: true,
          email: true,
          mobile_number: true,
          profile_image_url: true,
          status: true,
          last_login_at: true,
          created_at: true,
          updated_at: true,
          created_by: true,
          user_roles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: { permission: true },
                  },
                },
              },
            },
          },
          user_permissions: {
            include: { permission: true },
          },
        },
      }),
      prisma.user.count({ where }),
      prisma.user.count({
        where: {
          AND: [...baseWhereWithoutStatus.AND, { status: UserStatus.ACTIVE }],
        },
      }),
      prisma.user.count({
        where: {
          AND: [...baseWhereWithoutStatus.AND, { status: { not: UserStatus.ACTIVE } }],
        },
      }),
    ]);

    const itemIds = items.map((u) => u.id);
    const subCountMap = new Map<number, number>();
    if (itemIds.length > 0) {
      const subCounts = await prisma.user.groupBy({
        by: ['created_by'],
        where: {
          deleted_at: null,
          created_by: { in: itemIds },
          username: { not: 'superadmin' },
          user_roles: {
            none: {
              role: { role_code: 'SUPER_ADMIN' },
            },
          },
        },
        _count: { _all: true },
      });
      for (const row of subCounts) {
        if (row.created_by !== null) {
          subCountMap.set(row.created_by, row._count._all);
        }
      }
    }

    const formatted = items.map((u) => {
      const hasRoleUserCreate = u.user_roles.some((ur) =>
        ur.role.permissions.some((rp) => rp.permission.permission_code === 'USER_CREATE')
      );
      const hasDirectUserCreate = u.user_permissions.some(
        (up) => up.permission.permission_code === 'USER_CREATE'
      );
      const can_create_users = hasRoleUserCreate || hasDirectUserCreate;

      const hasRoleCreatePerm = u.user_roles.some((ur) =>
        ur.role.permissions.some((rp) => rp.permission.permission_code === 'ROLE_CREATE')
      );
      const hasDirectRoleCreatePerm = u.user_permissions.some(
        (up) => up.permission.permission_code === 'ROLE_CREATE'
      );
      const can_create_roles = hasRoleCreatePerm || hasDirectRoleCreatePerm;

      return {
        id: u.id,
        employee_id: u.employee_id,
        full_name: u.full_name,
        username: u.username,
        email: u.email,
        mobile_number: u.mobile_number,
        address: (u as any).address,
        profile_image_url: u.profile_image_url,
        status: u.status,
        last_login_at: u.last_login_at,
        created_at: u.created_at,
        updated_at: u.updated_at,
        created_by: u.created_by,
        roles: u.user_roles.map((ur) => ur.role.role_code),
        role_names: u.user_roles.map((ur) => ur.role.role_name),
        parent: null,
        can_create_users,
        can_create_roles,
        subordinates_count: subCountMap.get(u.id) || 0,
      };
    });

    return {
      items: formatted,
      total,
      summary: {
        total,
        active: activeCount,
        inactive: inactiveCount,
      },
    };
  }

  async getUserById(userId: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
      select: {
        id: true,
        employee_id: true,
        full_name: true,
        username: true,
        email: true,
        mobile_number: true,
        address: true,
        profile_image_url: true,
        status: true,
        failed_login_attempts: true,
        account_locked: true,
        last_login_at: true,
        created_at: true,
        updated_at: true,
        created_by: true,
        user_roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
        user_permissions: {
          include: { permission: true },
        },
      },
    });

    if (!user) return null;

    let creator = null;
    if (user.created_by) {
      creator = await prisma.user.findUnique({
        where: { id: user.created_by },
        select: { id: true, username: true, full_name: true, employee_id: true },
      });
    }

    const rolePerms = user.user_roles.flatMap((ur) =>
      ur.role.permissions.map((rp) => rp.permission.permission_code)
    );
    const directPerms = user.user_permissions.map((up) => up.permission.permission_code);
    const effectivePermissions = Array.from(new Set([...rolePerms, ...directPerms]));

    return {
      ...user,
      creator,
      roles: user.user_roles.map((ur) => ur.role.role_code),
      permissions: effectivePermissions,
      direct_permissions: user.user_permissions,
      can_create_users: effectivePermissions.includes('USER_CREATE'),
      can_create_roles: effectivePermissions.includes('ROLE_CREATE'),
    };
  }

  async getUserByUsername(username: string) {
    const user = await prisma.user.findUnique({
      where: { username, deleted_at: null },
      select: {
        id: true,
        employee_id: true,
        full_name: true,
        username: true,
        email: true,
        mobile_number: true,
        address: true,
        profile_image_url: true,
        status: true,
        last_login_at: true,
        created_at: true,
        updated_at: true,
        user_roles: {
          include: { role: true },
        },
      },
    });

    if (!user) return null;
    return {
      ...user,
      roles: user.user_roles.map((ur) => ur.role.role_code),
    };
  }

  async assignUserPermissions(userId: number, permissionIds: number[], assignedBy: number) {
    const user = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
    });
    if (!user) throw new Error('User not found.');

    const delegation = await authorizationService.validateDelegation(assignedBy, permissionIds);
    if (!delegation.valid) {
      throw new Error(`Delegation Denied: You cannot assign permissions you do not possess (${delegation.unauthorizedPermissions.join(', ')}).`);
    }

    await prisma.userPermission.deleteMany({
      where: { user_id: userId },
    });

    for (const pId of permissionIds) {
      await prisma.userPermission.create({
        data: {
          user_id: userId,
          permission_id: pId,
          created_by: assignedBy,
        },
      });
    }

    await authorizationService.invalidateUserPermissions(userId);

    return this.getUserById(userId);
  }

  async changePassword(userId: number, oldPass: string, newPass: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
    });
    if (!user) throw new Error('User not found.');

    const isMatch = await PasswordUtil.compare(oldPass, user.password);
    if (!isMatch) throw new Error('Incorrect current password.');

    const hashedPassword = await PasswordUtil.hash(newPass);
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        password_changed_at: new Date(),
        force_password_change: false,
      },
    });

    return true;
  }

  async getUserLoginHistory(userId: number) {
    return prisma.loginHistory.findMany({
      where: { user_id: userId },
      orderBy: { login_time: 'desc' },
      take: 100,
    });
  }

  async assignRoleToUser(params: {
    user_id: number;
    role_id: number;
    start_at?: Date;
    end_at?: Date;
    assigned_by: number;
  }) {
    const hasAccess = await authorizationService.checkHierarchyAccess(params.assigned_by, params.user_id);
    if (!hasAccess) {
      throw new Error('Access denied: User is not within your managed accounts.');
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: params.user_id },
      select: { created_by: true },
    });
    const roleCheck = await authorizationService.validateRoleAssignment(
      params.assigned_by,
      [params.role_id],
      targetUser?.created_by || params.assigned_by
    );
    if (!roleCheck.valid) {
      if (roleCheck.prohibitedRoles.length > 0) {
        throw new Error(`Delegation Denied: You cannot assign system or external roles (${roleCheck.prohibitedRoles.join(', ')}).`);
      }
      throw new Error(
        `Delegation Denied: You cannot assign roles with permissions you do not personally possess (${roleCheck.unauthorizedPermissions.join(', ')}).`
      );
    }

    const assignment = await prisma.userRole.upsert({
      where: {
        user_id_role_id: {
          user_id: params.user_id,
          role_id: params.role_id,
        },
      },
      update: {
        updated_by: params.assigned_by,
      },
      create: {
        user_id: params.user_id,
        role_id: params.role_id,
        created_by: params.assigned_by,
      },
      include: {
        role: true,
      },
    });

    await authorizationService.invalidateUserPermissions(params.user_id);
    return assignment;
  }

  async removeRoleFromUser(userId: number, roleId: number, removedBy: number) {
    const hasAccess = await authorizationService.checkHierarchyAccess(removedBy, userId);
    if (!hasAccess) {
      throw new Error('Access denied: User is not within your managed accounts.');
    }

    await prisma.userRole.deleteMany({
      where: { user_id: userId, role_id: roleId },
    });

    await authorizationService.invalidateUserPermissions(userId);
    return true;
  }
}

export const userService = UserService.getInstance();
