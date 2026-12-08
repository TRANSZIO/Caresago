import { Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { paymentService } from '../services/payment.service';
import { authorizationService } from '../services/authorization.service';
import { createPaymentConfigSchema, updatePaymentConfigSchema } from '../validators/payment.validator';
import { PasswordUtil } from '../utils/password';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class PaymentController {
  static async listPaymentConfigs(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const isMineOnly = req.query.mine === 'true' || req.query.mine === '1';

      if (isMineOnly) {
        const items = await paymentService.listPaymentConfigs([currentUserId]);
        return ApiResponse.success(res, items);
      }

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);

      let machineUserIds: number[] = [];
      if (req.query.machine_id) {
        const m = await prisma.machine.findUnique({
          where: { id: parseInt(req.query.machine_id as string, 10) },
          select: { assigned_user_id: true, created_by: true },
        });
        if (m) {
          if (m.assigned_user_id) machineUserIds.push(m.assigned_user_id);
          if (m.created_by) machineUserIds.push(m.created_by);
        }
      }

      // Super Admin has all access across all users!
      // If ?user_id is passed, filter to that user; otherwise super admin sees all records.
      if (isSuperAdmin) {
        let allowedUserIds: number[] | undefined = undefined;
        if (req.query.user_id) {
          allowedUserIds = [parseInt(req.query.user_id as string, 10)];
        }
        const items = await paymentService.listPaymentConfigs(allowedUserIds);
        return ApiResponse.success(res, items);
      }

      // Hierarchy users (OEM, Manager, Admin, Assigned User): can see their own, subordinates', and machine-linked payment configs
      const subordinateIds = await authorizationService.getSubordinateUserIds(currentUserId);
      const allowedIds = Array.from(new Set([currentUserId, ...subordinateIds, ...machineUserIds]));
      const items = await paymentService.listPaymentConfigs(allowedIds);
      return ApiResponse.success(res, items);
    } catch (err) {
      next(err);
    }
  }

  static async getMyPaymentConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const item = await paymentService.getPaymentConfigByUserId(currentUserId);
      return ApiResponse.success(res, item);
    } catch (err) {
      next(err);
    }
  }

  static async createPaymentConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const validated = createPaymentConfigSchema.parse(req.body);
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);

      // Super Admin can set payment details for any user; normal user sets for themselves
      const targetUserId = (validated.user_id && isSuperAdmin) ? validated.user_id : currentUserId;

      const payment = await paymentService.createPaymentConfig({
        ...validated,
        user_id: targetUserId,
        client_id: validated.client_id || undefined,
        client_secret: validated.client_secret || undefined,
        api_key: validated.api_key || undefined,
        api_secret: validated.api_secret || undefined,
        salt_key: validated.salt_key || undefined,
        salt_index: validated.salt_index || undefined,
        store_id: validated.store_id !== undefined ? (validated.store_id || null) : undefined,
        terminal_id: validated.terminal_id !== undefined ? (validated.terminal_id || null) : undefined,
        provider_id: validated.provider_id !== undefined ? (validated.provider_id || null) : undefined,
        created_by: currentUserId,
      });

      return ApiResponse.success(res, payment, 201, 'Payment configuration created successfully');
    } catch (err) {
      next(err);
    }
  }

  static async updatePaymentConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const paymentId = parseInt(req.params.id as string, 10);
      const validated = updatePaymentConfigSchema.parse(req.body);

      const existing = await prisma.userPaymentDetail.findUnique({
        where: { id: paymentId, deleted_at: null },
      });
      if (!existing) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Payment configuration not found.', 404);
      }

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      if (existing.user_id !== currentUserId && !isSuperAdmin) {
        return ApiResponse.error(res, ERROR_CODES.FORBIDDEN, 'Access denied. You can only edit your own payment credentials.', 403);
      }

      const updated = await paymentService.updatePaymentConfig(paymentId, {
        ...validated,
        client_id: validated.client_id || undefined,
        client_secret: validated.client_secret || undefined,
        api_key: validated.api_key || undefined,
        api_secret: validated.api_secret || undefined,
        salt_key: validated.salt_key || undefined,
        salt_index: validated.salt_index || undefined,
        store_id: validated.store_id !== undefined ? (validated.store_id || null) : undefined,
        terminal_id: validated.terminal_id !== undefined ? (validated.terminal_id || null) : undefined,
        provider_id: validated.provider_id !== undefined ? (validated.provider_id || null) : undefined,
      }, currentUserId);

      return ApiResponse.success(res, updated, 200, 'Payment configuration updated successfully');
    } catch (err) {
      next(err);
    }
  }

  static async deletePaymentConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const paymentId = parseInt(req.params.id as string, 10);

      const existing = await prisma.userPaymentDetail.findUnique({
        where: { id: paymentId, deleted_at: null },
      });
      if (!existing) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Payment configuration not found.', 404);
      }

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      if (existing.user_id !== currentUserId && !isSuperAdmin) {
        return ApiResponse.error(res, ERROR_CODES.FORBIDDEN, 'Access denied. You can only delete your own payment credentials.', 403);
      }

      await paymentService.deletePaymentConfig(paymentId, currentUserId);
      return ApiResponse.success(res, { deleted: true }, 200, 'Payment configuration deleted successfully');
    } catch (err) {
      next(err);
    }
  }

  // Password verification reveal matching Coffee Vending project:
  // Verifies account password before decrypting and revealing confidential payment secrets
  static async revealSecrets(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const paymentId = parseInt(req.params.id as string, 10);
      const { password } = req.body;

      if (!password) {
        return ApiResponse.error(
          res,
          ERROR_CODES.VALIDATION_ERROR,
          'Account password is required to verify your identity before revealing confidential credentials.',
          400
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: currentUserId, deleted_at: null },
      });
      if (!user) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'User not found.', 404);
      }

      const isMatch = await PasswordUtil.compare(password, user.password);
      if (!isMatch) {
        return ApiResponse.error(res, 'INCORRECT_PASSWORD', 'Verification failed. Incorrect password.', 400);
      }

      const existing = await prisma.userPaymentDetail.findUnique({
        where: { id: paymentId, deleted_at: null },
      });
      if (!existing) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'Payment configuration not found.', 404);
      }

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(currentUserId);
      if (existing.user_id !== currentUserId && !isSuperAdmin) {
        return ApiResponse.error(res, ERROR_CODES.FORBIDDEN, 'Access denied. You can only view your own payment secrets.', 403);
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const secrets = await paymentService.revealPaymentSecrets(paymentId, currentUserId, ipAddress);

      return ApiResponse.success(res, secrets, 200, 'Payment credentials decrypted and revealed successfully');
    } catch (err) {
      next(err);
    }
  }

  // Reveal endpoint for current logged-in user
  static async revealPaymentCredentialsMe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const currentUserId = req.user!.id;
      const { password } = req.body;

      if (!password) {
        return ApiResponse.error(
          res,
          ERROR_CODES.VALIDATION_ERROR,
          'Account password is required to verify your identity before revealing credentials.',
          400
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: currentUserId, deleted_at: null },
      });
      if (!user) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'User not found.', 404);
      }

      const isMatch = await PasswordUtil.compare(password, user.password);
      if (!isMatch) {
        return ApiResponse.error(res, 'INCORRECT_PASSWORD', 'Verification failed. Incorrect password.', 400);
      }

      const payment = await prisma.userPaymentDetail.findFirst({
        where: { user_id: currentUserId, deleted_at: null },
        orderBy: { created_at: 'desc' },
      });

      if (!payment) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, 'No payment configuration found for this account.', 404);
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const secrets = await paymentService.revealPaymentSecrets(payment.id, currentUserId, ipAddress);

      return ApiResponse.success(res, secrets, 200, 'Payment credentials verified and revealed successfully');
    } catch (err) {
      next(err);
    }
  }
}
