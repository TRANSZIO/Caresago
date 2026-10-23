import { z } from 'zod';
import { UserStatus } from '@prisma/client';

export const createUserSchema = z.object({
  employee_id: z.string().max(12, 'Employee ID must be maximum 12 characters').optional(),
  customer_id: z.string().optional(), // alias for compatibility
  full_name: z.string().max(150).optional(),
  username: z.string().min(3, 'Username must be at least 3 characters').max(100),
  email: z.string().email('Invalid email address').max(150),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  mobile_number: z.string().max(15).optional(),
  phone: z.string().optional(), // alias
  address: z.string().max(255).optional(),
  profile_image_url: z.string().max(500).optional(),
  status: z.nativeEnum(UserStatus).default(UserStatus.ACTIVE),
  role_ids: z.array(z.number().int().positive()).optional(),
  parent_id: z.number().int().positive().optional(),
});

export const updateUserSchema = z.object({
  full_name: z.string().max(150).optional(),
  email: z.string().email('Invalid email address').max(150).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  mobile_number: z.string().max(15).optional(),
  phone: z.string().optional(), // alias
  address: z.string().max(255).optional(),
  profile_image_url: z.string().max(500).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  role_ids: z.array(z.number().int().positive()).optional(),
});

export const updateUserStatusSchema = z.object({
  status: z.nativeEnum(UserStatus),
});

export const assignUserPermissionsSchema = z.object({
  permission_ids: z.array(z.number().int().positive()),
});
