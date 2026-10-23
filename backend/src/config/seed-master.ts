import { PrismaClient, UserStatus, RoleStatus, PermissionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { INITIAL_PERMISSIONS } from '../constants/permissions';
import { env } from './env';

/**
 * Core production master data seeding matching cpip:
 * 1. All master permissions from constants with module_name, permission_name, permission_code
 * 2. SUPER_ADMIN and ADMIN roles
 * 3. 100% permission mappings attached to SUPER_ADMIN role
 * 4. Exactly one Super Admin user provisioned dynamically from environment variables (.env)
 * 5. Idempotent: safe to run multiple times without duplication.
 */
export async function seedMasterData(prisma: PrismaClient) {
  console.log('[Seed] Starting core system seed matching cpip auth structure...');

  // 1. Seed All Master Permissions
  console.log('[Seed] Upserting master permissions...');
  for (const p of INITIAL_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { permission_code: p.permission_code },
      update: {
        permission_name: p.permission_name,
        module_name: p.module_name,
        description: p.description,
        is_system_permission: true,
        status: PermissionStatus.ACTIVE,
      },
      create: {
        permission_name: p.permission_name,
        permission_code: p.permission_code,
        module_name: p.module_name,
        description: p.description,
        is_system_permission: true,
        status: PermissionStatus.ACTIVE,
      },
    });
  }

  const allPermissions = await prisma.permission.findMany();
  console.log(`[Seed] Verified ${allPermissions.length} master permissions.`);

  // 2. Seed SUPER_ADMIN System Role
  console.log('[Seed] Upserting SUPER_ADMIN role...');
  const superAdminRole = await prisma.role.upsert({
    where: { role_code: 'SUPER_ADMIN' },
    update: {
      role_name: 'Super Administrator',
      description: 'Unrestricted system-wide authority across all modules and tenants',
      is_system_role: true,
      status: RoleStatus.ACTIVE,
    },
    create: {
      role_name: 'Super Administrator',
      role_code: 'SUPER_ADMIN',
      description: 'Unrestricted system-wide authority across all modules and tenants',
      is_system_role: true,
      status: RoleStatus.ACTIVE,
    },
  });

  // 3. Attach All Permissions to SUPER_ADMIN
  for (const perm of allPermissions) {
    await prisma.rolePermission.upsert({
      where: {
        role_id_permission_id: {
          role_id: superAdminRole.id,
          permission_id: perm.id,
        },
      },
      update: {},
      create: {
        role_id: superAdminRole.id,
        permission_id: perm.id,
      },
    });
  }
  console.log(`[Seed] Attached all ${allPermissions.length} permissions to SUPER_ADMIN role.`);

  // 4. Seed Super Admin User from .env parameters
  const superAdminUsername = env.SUPER_ADMIN_USERNAME || 'developer';
  const superAdminEmail = env.SUPER_ADMIN_EMAIL || 'admin@caresago.com';
  const superAdminPassword = env.SUPER_ADMIN_PASSWORD || 'Admin@12345';
  const superAdminPhone = env.SUPER_ADMIN_PHONE || '+91 9876543210';
  const superAdminEmployeeId = env.SUPER_ADMIN_EMP_ID || 'TZ2025010001';
  const superAdminFullName = 'Super Administrator';

  console.log(`[Seed] Upserting Super Admin user [${superAdminUsername} <${superAdminEmail}>] from .env config...`);
  const passwordHash = await bcrypt.hash(superAdminPassword, 10);

  const superAdminUser = await prisma.user.upsert({
    where: { username: superAdminUsername },
    update: {
      employee_id: superAdminEmployeeId,
      full_name: superAdminFullName,
      email: superAdminEmail,
      password: passwordHash,
      mobile_number: superAdminPhone,
      status: UserStatus.ACTIVE,
      failed_login_attempts: 0,
      account_locked: false,
    },
    create: {
      employee_id: superAdminEmployeeId,
      full_name: superAdminFullName,
      username: superAdminUsername,
      email: superAdminEmail,
      password: passwordHash,
      mobile_number: superAdminPhone,
      status: UserStatus.ACTIVE,
    },
  });

  // Assign SUPER_ADMIN role to superAdminUser
  await prisma.userRole.upsert({
    where: {
      user_id_role_id: {
        user_id: superAdminUser.id,
        role_id: superAdminRole.id,
      },
    },
    update: {},
    create: {
      user_id: superAdminUser.id,
      role_id: superAdminRole.id,
    },
  });

  console.log(`[Seed] Super Admin user [${superAdminUsername}] provisioned with SUPER_ADMIN role.`);
  console.log('[Seed] Core master seed completed successfully.');
}
