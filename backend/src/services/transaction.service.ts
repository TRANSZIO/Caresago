import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { publishDispenseCommand } from '../mqtt/mqttHandlers';
import { authorizationService } from './authorization.service';

export class TransactionService {
  private static instance: TransactionService;

  static getInstance(): TransactionService {
    if (!TransactionService.instance) {
      TransactionService.instance = new TransactionService();
    }
    return TransactionService.instance;
  }

  async listTransactions(params: {
    requestingUserId: number;
    isSuperAdmin: boolean;
    page?: number;
    limit?: number;
    machineId?: number;
    status?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      where.machine = {
        OR: [
          { assigned_user_id: { in: subordinateIds } },
          { created_by: { in: subordinateIds } },
        ],
      };
    }

    if (params.machineId) where.machine_id = params.machineId;
    if (params.status) where.status = params.status;

    if (params.startDate || params.endDate) {
      where.timestamp = {
        ...(params.startDate ? { gte: new Date(params.startDate) } : {}),
        ...(params.endDate ? { lte: new Date(params.endDate) } : {}),
      };
    }

    const [items, total] = await Promise.all([
      prisma.machineTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { timestamp: 'desc' },
        include: {
          machine: { select: { id: true, machine_id: true, machine_name: true, location: true } },
          product: { select: { id: true, name: true, product_code: true } },
          user: { select: { id: true, username: true, full_name: true } },
        },
      }),
      prisma.machineTransaction.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getTransactionById(id: number) {
    const txn = await prisma.machineTransaction.findUnique({
      where: { id },
      include: {
        machine: true,
        product: true,
        user: true,
      },
    });

    if (!txn) throw new Error('Transaction not found');
    return txn;
  }

  /**
   * Authorizes dispense upon confirmed payment (via Webhook, App, or Terminal)
   */
  async confirmAndDispense(params: {
    transactionId: string;
    paymentGatewayRef?: string;
    utrNo?: string;
  }) {
    const txn = await prisma.machineTransaction.findUnique({
      where: { transaction_id: params.transactionId },
      include: { machine: true },
    });

    if (!txn) throw new Error('Transaction not found');

    const updated = await prisma.machineTransaction.update({
      where: { id: txn.id },
      data: {
        status: 'PAID',
        payment_gateway_id: params.paymentGatewayRef,
        utr_no: params.utrNo,
      },
    });

    // Send Dispense Command to machine hardware over MQTT
    await publishDispenseCommand(
      txn.machine.machine_id,
      txn.vendor_id,
      txn.transaction_id,
      Number(txn.amount),
      params.utrNo || '',
      txn.payment_category || 155
    );

    eventPublisher.publish({
      event: REALTIME_EVENTS.TRANSACTION_UPDATED,
      entity: 'TRANSACTION',
      entity_id: txn.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    return updated;
  }

  /**
   * Processes refund for failed dispense or cancelled transactions
   */
  async refundTransaction(id: number, reason: string = 'Dispense Failed / Motor Error') {
    const txn = await prisma.machineTransaction.findUnique({ where: { id } });
    if (!txn) throw new Error('Transaction not found');

    if (txn.status === 'REFUNDED') {
      throw new Error('Transaction is already refunded');
    }

    const updated = await prisma.machineTransaction.update({
      where: { id },
      data: {
        status: 'REFUNDED',
        refund_amount: txn.amount,
        error_reason: reason,
      },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.TRANSACTION_UPDATED,
      entity: 'TRANSACTION',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    return updated;
  }
}

export const transactionService = TransactionService.getInstance();
