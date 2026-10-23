import { z } from 'zod';
import { PermissionStatus } from '@prisma/client';

export const createPermissionSchema = z.object({
  permission_name: z.string().min(2, 'Permission name is required').max(100),
  permission_code: z.string().min(2, 'Permission code is required').max(100),
  module_name: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  status: z.nativeEnum(PermissionStatus).default(PermissionStatus.ACTIVE),
  is_system_permission: z.boolean().default(true),
});

export const updatePermissionSchema = z.object({
  permission_name: z.string().min(2).max(100).optional(),
  module_name: z.string().max(100).optional(),
  description: z.string().max(500).optional(),
  status: z.nativeEnum(PermissionStatus).optional(),
});

export const directPermissionAssignSchema = z.object({
  user_id: z.number().int().positive(),
  permission_id: z.number().int().positive(),
  status: z.nativeEnum(PermissionStatus).default(PermissionStatus.ACTIVE),
});
