import { z } from 'zod';
import { PaymentEnvironment, PaymentStatus } from '@prisma/client';

export const createPaymentConfigSchema = z.object({
  user_id: z.number().int().positive().optional(),
  provider: z.string().default('PHONEPE'),
  merchant_id: z.string().min(1, 'Merchant ID is required'),
  store_id: z.string().optional().nullable(),
  terminal_id: z.string().optional().nullable(),
  provider_id: z.string().optional().nullable(),
  client_id: z.string().optional().nullable(),
  client_secret: z.string().optional().nullable(),
  api_key: z.string().optional().nullable(),
  api_secret: z.string().optional().nullable(),
  salt_key: z.string().optional().nullable(),
  salt_index: z.string().optional().nullable(),
  environment: z.nativeEnum(PaymentEnvironment).default(PaymentEnvironment.SANDBOX),
  status: z.nativeEnum(PaymentStatus).default(PaymentStatus.ACTIVE),
});

export const updatePaymentConfigSchema = z.object({
  provider: z.string().optional(),
  merchant_id: z.string().min(1).optional(),
  store_id: z.string().optional().nullable(),
  terminal_id: z.string().optional().nullable(),
  provider_id: z.string().optional().nullable(),
  client_id: z.string().optional().nullable(),
  client_secret: z.string().optional().nullable(),
  api_key: z.string().optional().nullable(),
  api_secret: z.string().optional().nullable(),
  salt_key: z.string().optional().nullable(),
  salt_index: z.string().optional().nullable(),
  environment: z.nativeEnum(PaymentEnvironment).optional(),
  status: z.nativeEnum(PaymentStatus).optional(),
});

export const revealPaymentSecretsSchema = z.object({
  password: z.string().min(1, 'Password is required to verify identity'),
});
