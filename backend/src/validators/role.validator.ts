import { z } from 'zod';
import { RoleStatus } from '@prisma/client';

export const createRoleSchema = z.object({
  role_name: z.string().min(2, 'Role name must be at least 2 characters').max(100),
  role_code: z.string().min(2, 'Role code must be at least 2 characters').max(50),
  description: z.string().max(500).optional(),
  status: z.nativeEnum(RoleStatus).default(RoleStatus.ACTIVE),
  is_system_role: z.boolean().default(false),
  permission_ids: z.array(z.number().int().positive()).optional(),
  created_by: z.number().int().positive().optional(),
});

export const updateRoleSchema = z.object({
  role_name: z.string().min(2).max(100).optional(),
  role_code: z.string().min(2).max(50).optional(),
  description: z.string().max(500).optional(),
  status: z.nativeEnum(RoleStatus).optional(),
  permission_ids: z.array(z.number().int().positive()).optional(),
});

export const assignRoleSchema = z.object({
  user_id: z.number().int().positive(),
  role_id: z.number().int().positive(),
  start_at: z.string().datetime().optional(),
  end_at: z.string().datetime().optional(),
});

export const assignRolePermissionsSchema = z.object({
  permission_ids: z.array(z.number().int().positive()),
});
