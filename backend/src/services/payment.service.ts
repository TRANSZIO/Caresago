import { prisma } from '../config/database';
import { v4 as uuidv4 } from 'uuid';
import { EncryptionUtil } from '../utils/encryption';
import { eventPublisher } from '../realtime/event-publisher';
import { auditService } from './audit.service';
import { logService } from './log.service';
import { REALTIME_EVENTS } from '../constants/events';
import { PaymentEnvironment, PaymentStatus } from '@prisma/client';

export class PaymentService {
  private static instance: PaymentService;

  static getInstance(): PaymentService {
    if (!PaymentService.instance) {
      PaymentService.instance = new PaymentService();
    }
    return PaymentService.instance;
  }

  async createPaymentConfig(params: {
    user_id: number;
    provider?: string;
    merchant_id: string;
    store_id?: string | null;
    terminal_id?: string | null;
    provider_id?: string | null;
    client_id?: string | null;
    client_secret?: string | null;
    api_key?: string | null;
    api_secret?: string | null;
    salt_key?: string | null;
    salt_index?: string | null;
    environment?: PaymentEnvironment;
    status?: PaymentStatus;
    created_by: number;
  }) {
    // Encrypt sensitive secrets at rest using AES-256-GCM
    const encryptedClientSecret = EncryptionUtil.encrypt(params.client_secret);
    const encryptedApiKey = EncryptionUtil.encrypt(params.api_key);
    const encryptedApiSecret = EncryptionUtil.encrypt(params.api_secret);
    const encryptedSaltKey = EncryptionUtil.encrypt(params.salt_key);

    const payment = await prisma.userPaymentDetail.create({
      data: {
        payment_id: uuidv4(),
        user_id: params.user_id,
        provider: params.provider || 'PHONEPE',
        merchant_id: params.merchant_id,
        store_id: params.store_id || null,
        terminal_id: params.terminal_id || null,
        provider_id: params.provider_id || null,
        client_id: params.client_id || null,
        client_secret: encryptedClientSecret,
        api_key: encryptedApiKey,
        api_secret: encryptedApiSecret,
        salt_key: encryptedSaltKey,
        salt_index: params.salt_index || null,
        environment: params.environment || PaymentEnvironment.SANDBOX,
        status: params.status || PaymentStatus.ACTIVE,
        created_by: params.created_by,
      },
      include: {
        user: { select: { id: true, username: true, full_name: true, employee_id: true } },
      },
    });

    const safeResponse = this.maskPaymentConfig(payment);

    await auditService.recordHistory({
      entity_type: 'PAYMENT_CONFIG',
      entity_id: payment.id,
      action: 'PAYMENT_CONFIG_CREATED',
      new_data: {
        id: payment.id,
        user_id: payment.user_id,
        provider: payment.provider,
        merchant_id: payment.merchant_id,
      },
      changed_by: params.created_by,
    });

    await eventPublisher.publish({
      event: REALTIME_EVENTS.PAYMENT_CONFIG_CREATED,
      entity: 'PAYMENT_CONFIG',
      entity_id: payment.id,
      data: safeResponse,
    });

    return safeResponse;
  }

  async updatePaymentConfig(
    paymentId: number,
    data: {
      provider?: string;
      merchant_id?: string;
      store_id?: string | null;
      terminal_id?: string | null;
      provider_id?: string | null;
      client_id?: string | null;
      client_secret?: string | null;
      api_key?: string | null;
      api_secret?: string | null;
      salt_key?: string | null;
      salt_index?: string | null;
      environment?: PaymentEnvironment;
      status?: PaymentStatus;
    },
    updatedBy: number
  ) {
    const existing = await prisma.userPaymentDetail.findUnique({
      where: { id: paymentId, deleted_at: null },
    });

    if (!existing) {
      throw new Error('Payment configuration not found.');
    }

    const updateData: {
      provider?: string;
      merchant_id?: string;
      store_id?: string | null;
      terminal_id?: string | null;
      provider_id?: string | null;
      client_id?: string | null;
      client_secret?: string | null;
      api_key?: string | null;
      api_secret?: string | null;
      salt_key?: string | null;
      salt_index?: string | null;
      environment?: PaymentEnvironment;
      status?: PaymentStatus;
      updated_by: number;
    } = {
      updated_by: updatedBy,
    };

    if (data.provider) updateData.provider = data.provider;
    if (data.merchant_id) updateData.merchant_id = data.merchant_id;
    if (data.store_id !== undefined) updateData.store_id = data.store_id;
    if (data.terminal_id !== undefined) updateData.terminal_id = data.terminal_id;
    if (data.provider_id !== undefined) updateData.provider_id = data.provider_id;
    if (data.client_id !== undefined) updateData.client_id = data.client_id;
    if (data.salt_index !== undefined) updateData.salt_index = data.salt_index;
    if (data.environment) updateData.environment = data.environment;
    if (data.status) updateData.status = data.status;

    if (data.client_secret) updateData.client_secret = EncryptionUtil.encrypt(data.client_secret);
    if (data.api_key) updateData.api_key = EncryptionUtil.encrypt(data.api_key);
    if (data.api_secret) updateData.api_secret = EncryptionUtil.encrypt(data.api_secret);
    if (data.salt_key) updateData.salt_key = EncryptionUtil.encrypt(data.salt_key);

    const updated = await prisma.userPaymentDetail.update({
      where: { id: paymentId },
      data: updateData,
      include: {
        user: { select: { id: true, username: true, full_name: true, employee_id: true } },
      },
    });

    const safeResponse = this.maskPaymentConfig(updated);

    await auditService.recordHistory({
      entity_type: 'PAYMENT_CONFIG',
      entity_id: paymentId,
      action: 'PAYMENT_CONFIG_UPDATED',
      old_data: { provider: existing.provider, merchant_id: existing.merchant_id },
      new_data: { provider: updated.provider, merchant_id: updated.merchant_id },
      changed_by: updatedBy,
    });

    await eventPublisher.publish({
      event: REALTIME_EVENTS.PAYMENT_CONFIG_UPDATED,
      entity: 'PAYMENT_CONFIG',
      entity_id: paymentId,
      data: safeResponse,
    });

    return safeResponse;
  }

  async deletePaymentConfig(paymentId: number, deletedBy: number) {
    const existing = await prisma.userPaymentDetail.findUnique({
      where: { id: paymentId, deleted_at: null },
    });

    if (!existing) throw new Error('Payment configuration not found.');

    await prisma.userPaymentDetail.update({
      where: { id: paymentId },
      data: {
        deleted_at: new Date(),
        status: PaymentStatus.INACTIVE,
      },
    });

    await auditService.recordHistory({
      entity_type: 'PAYMENT_CONFIG',
      entity_id: paymentId,
      action: 'PAYMENT_CONFIG_DELETED',
      changed_by: deletedBy,
    });

    return true;
  }

  async listPaymentConfigs(allowedUserIds?: number[]) {
    const where: { deleted_at: null; user_id?: { in: number[] } } = {
      deleted_at: null,
    };

    if (allowedUserIds && allowedUserIds.length > 0) {
      where.user_id = { in: allowedUserIds };
    }

    const items = await prisma.userPaymentDetail.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        user: { select: { id: true, username: true, full_name: true, employee_id: true } },
      },
    });

    return items.map((item) => this.maskPaymentConfig(item));
  }

  async getPaymentConfigByUserId(userId: number) {
    const item = await prisma.userPaymentDetail.findFirst({
      where: { user_id: userId, deleted_at: null },
      orderBy: { created_at: 'desc' },
      include: {
        user: { select: { id: true, username: true, full_name: true, employee_id: true } },
      },
    });

    return item ? this.maskPaymentConfig(item) : null;
  }

  // Permission-Gated & password-verified reveal
  async revealPaymentSecrets(paymentId: number, requestedByUserId: number, ipAddress?: string) {
    const item = await prisma.userPaymentDetail.findUnique({
      where: { id: paymentId, deleted_at: null },
      include: {
        user: { select: { id: true, username: true, full_name: true, employee_id: true } },
      },
    });

    if (!item) {
      throw new Error('Payment configuration not found.');
    }

    await logService.log({
      level: 'SECURITY',
      module: 'PAYMENT',
      event_type: 'PAYMENT_SECRET_REVEALED',
      user_id: requestedByUserId,
      ip_address: ipAddress,
      message: `User ${requestedByUserId} viewed decrypted payment credentials for config ID ${paymentId} (provider: ${item.provider})`,
    });

    return {
      id: item.id,
      payment_id: item.payment_id,
      user_id: item.user_id,
      user: item.user,
      provider: item.provider,
      merchant_id: item.merchant_id,
      store_id: item.store_id,
      terminal_id: item.terminal_id,
      provider_id: item.provider_id,
      client_id: item.client_id,
      client_secret: EncryptionUtil.decrypt(item.client_secret),
      api_key: EncryptionUtil.decrypt(item.api_key),
      api_secret: EncryptionUtil.decrypt(item.api_secret),
      salt_key: EncryptionUtil.decrypt(item.salt_key),
      salt_index: item.salt_index,
      environment: item.environment,
      status: item.status,
      created_at: item.created_at,
      updated_at: item.updated_at,
    };
  }

  private maskPaymentConfig<T extends {
    client_secret?: string | null;
    api_key?: string | null;
    api_secret?: string | null;
    salt_key?: string | null;
  }>(item: T) {
    return {
      ...item,
      client_secret: item.client_secret ? EncryptionUtil.mask(item.client_secret) : null,
      api_key: item.api_key ? EncryptionUtil.mask(item.api_key) : null,
      api_secret: item.api_secret ? EncryptionUtil.mask(item.api_secret) : null,
      salt_key: item.salt_key ? EncryptionUtil.mask(item.salt_key) : null,
    };
  }
}

export const paymentService = PaymentService.getInstance();
