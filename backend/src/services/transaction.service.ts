import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { refundService } from './refund.service';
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

  private expandStatusFilter(statuses: string[]): string[] {
    const mapped = new Set<string>();
    for (const raw of statuses) {
      const norm = raw.trim().toUpperCase();
      if (!norm) continue;
      if (norm === 'SUCCESS') {
        mapped.add('SUCCESS');
        mapped.add('DISPENSED');
        mapped.add('PAID');
      } else if (norm === 'FAILED') {
        mapped.add('FAILED');
        mapped.add('FAILURE');
        mapped.add('DISPENSE_FAILED');
      } else if (norm === 'REFUNDED') {
        mapped.add('REFUNDED');
        mapped.add('REFUND_FAILED');
      } else {
        mapped.add(norm);
      }
    }
    return Array.from(mapped);
  }

  private expandPaymentTypeFilter(paymentTypes: string[]): string[] {
    const mapped = new Set<string>();
    for (const raw of paymentTypes) {
      const norm = raw.trim().toUpperCase();
      if (!norm) continue;
      if (norm === 'UPI') {
        mapped.add('UPI');
        mapped.add('P004');
      } else if (norm === 'CASH') {
        mapped.add('CASH');
        mapped.add('Cash');
      } else if (norm === 'COIN') {
        mapped.add('COIN');
        mapped.add('Coin');
      } else if (norm === 'FREE') {
        mapped.add('FREE');
        mapped.add('Free');
      } else if (norm === 'RFID' || norm === 'ACCESS') {
        mapped.add('RFID');
        mapped.add('ACCESS');
        mapped.add('Access');
      } else {
        mapped.add(raw.trim());
        mapped.add(norm);
      }
    }
    return Array.from(mapped);
  }

  private async ensureTransactionMachineAccess(
    machine: { assigned_user_id: number | null; created_by: number | null; deleted_at?: Date | null } | null,
    requestingUserId: number,
    isSuperAdmin: boolean
  ) {
    if (isSuperAdmin) return;
    if (!machine || machine.deleted_at) {
      throw new Error('Access denied: Transaction machine is not accessible.');
    }
    const subordinateIds = await authorizationService.getSubordinateUserIds(requestingUserId);
    const hasAccess =
      (machine.assigned_user_id !== null && subordinateIds.includes(machine.assigned_user_id)) ||
      (machine.created_by !== null && subordinateIds.includes(machine.created_by));
    if (!hasAccess) {
      throw new Error('Access denied: You do not have permission to access this machine transaction.');
    }
  }

  async listTransactions(params: {
    requestingUserId: number;
    isSuperAdmin: boolean;
    page?: number;
    limit?: number;
    machineId?: number;
    machineIds?: number[];
    status?: string;
    statuses?: string[];
    paymentTypes?: string[];
    search?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const andConditions: Record<string, unknown>[] = [];

    // 1. Strict User & Machine Hierarchy Scoping
    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      andConditions.push({
        machine: {
          deleted_at: null,
          OR: [
            { assigned_user_id: { in: subordinateIds } },
            {
              AND: [
                { assigned_user_id: null },
                { created_by: { in: subordinateIds } },
              ],
            },
          ],
        },
      });
    } else {
      andConditions.push({
        machine: { deleted_at: null },
      });
    }

    // 2. Machine Filter (supports single machineId or multiple machineIds)
    const targetMachineIds =
      params.machineIds && params.machineIds.length > 0
        ? params.machineIds
        : params.machineId
        ? [params.machineId]
        : [];
    if (targetMachineIds.length > 0) {
      andConditions.push({ machine_id: { in: targetMachineIds } });
    }

    // 3. Status Filter (supports single status or multiple statuses)
    const rawStatuses =
      params.statuses && params.statuses.length > 0
        ? params.statuses
        : params.status
        ? [params.status]
        : [];
    const expandedStatuses = this.expandStatusFilter(rawStatuses);
    if (expandedStatuses.length > 0) {
      andConditions.push({ status: { in: expandedStatuses } });
    }

    // 4. Payment Type Filter (supports multiple payment types)
    if (params.paymentTypes && params.paymentTypes.length > 0) {
      const expandedPayments = this.expandPaymentTypeFilter(params.paymentTypes);
      if (expandedPayments.length > 0) {
        andConditions.push({ payment_type: { in: expandedPayments } });
      }
    }

    // 5. Date Range Filter
    if (params.startDate || params.endDate) {
      andConditions.push({
        timestamp: {
          ...(params.startDate ? { gte: new Date(params.startDate) } : {}),
          ...(params.endDate ? { lte: new Date(params.endDate) } : {}),
        },
      });
    }

    // 6. Search across transaction, machine, product, UTR (always intersected with hierarchy filter)
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      andConditions.push({
        OR: [
          { transaction_id: { contains: q } },
          { utr_no: { contains: q } },
          { payment_gateway_id: { contains: q } },
          { payment_type: { contains: q } },
          { status: { contains: q } },
          { machine: { machine_id: { contains: q } } },
          { machine: { machine_name: { contains: q } } },
          { machine: { location: { contains: q } } },
          { product: { name: { contains: q } } },
          { product: { product_code: { contains: q } } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [items, total, revenueAgg] = await Promise.all([
      prisma.machineTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { timestamp: 'desc' },
        include: {
          machine: { select: { id: true, machine_id: true, machine_name: true, location: true } },
          product: { select: { id: true, name: true, product_code: true, price: true, image_url: true } },
          user: { select: { id: true, username: true, full_name: true } },
        },
      }),
      prisma.machineTransaction.count({ where }),
      prisma.machineTransaction.aggregate({
        where: {
          AND: [
            ...andConditions,
            { status: { in: ['SUCCESS', 'DISPENSED', 'PAID'] } },
          ],
        },
        _sum: { amount: true },
        _count: { id: true },
      }),
    ]);

    // Resolve missing product details using item_number / spring_number from MachineSpring -> Product
    const machineIdsNeedingProduct = Array.from(
      new Set(items.filter((t) => !t.product).map((t) => t.machine_id))
    );
    const springsByMachine = new Map<
      number,
      Array<{
        spring_number: number;
        item_number: number;
        price: any;
        product_id: number | null;
        product: { id: number; name: string; product_code: string; price: any; image_url: string | null } | null;
      }>
    >();

    if (machineIdsNeedingProduct.length > 0) {
      const springs = await prisma.machineSpring.findMany({
        where: { machine_id: { in: machineIdsNeedingProduct }, product_id: { not: null } },
        orderBy: { spring_number: 'asc' },
        include: {
          product: { select: { id: true, name: true, product_code: true, price: true, image_url: true } },
        },
      });
      for (const s of springs) {
        const list = springsByMachine.get(s.machine_id) || [];
        list.push(s);
        springsByMachine.set(s.machine_id, list);
      }
    }

    const enrichedItems = items.map((t) => {
      if (t.product) return t;
      const machineSprings = springsByMachine.get(t.machine_id) || [];
      let matchedSpring =
        t.item_number !== null && t.item_number !== undefined
          ? machineSprings.find((s) => s.item_number === t.item_number)
          : undefined;
      if (!matchedSpring && t.spring_number !== null && t.spring_number !== undefined) {
        matchedSpring = machineSprings.find((s) => s.spring_number === t.spring_number);
      }
      // Fallback: match by unit price if single matching spiral exists and amount matches price
      if (!matchedSpring && machineSprings.length > 0) {
        const amt = Number(t.amount);
        const byPrice = machineSprings.filter((s) => Number(s.price) === amt);
        if (byPrice.length === 1) {
          matchedSpring = byPrice[0];
        }
      }
      if (matchedSpring?.product) {
        return {
          ...t,
          product: matchedSpring.product,
          product_id: t.product_id ?? matchedSpring.product_id,
          item_number: t.item_number ?? matchedSpring.item_number,
          spring_number: t.spring_number ?? matchedSpring.spring_number,
        };
      }
      return t;
    });

    return {
      items: enrichedItems,
      summary: {
        totalRevenue: Number(revenueAgg._sum.amount || 0),
        successCount: revenueAgg._count.id || 0,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getTransactionById(id: number, requestingUserId?: number, isSuperAdmin: boolean = false) {
    const txn = await prisma.machineTransaction.findUnique({
      where: { id },
      include: {
        machine: true,
        product: true,
        user: true,
      },
    });

    if (!txn) throw new Error('Transaction not found');
    if (requestingUserId !== undefined) {
      await this.ensureTransactionMachineAccess(txn.machine, requestingUserId, isSuperAdmin);
    }

    if (!txn.product) {
      const springMatch = await prisma.machineSpring.findFirst({
        where: {
          machine_id: txn.machine_id,
          product_id: { not: null },
          ...(txn.item_number
            ? { item_number: txn.item_number }
            : txn.spring_number
              ? { spring_number: txn.spring_number }
              : {}),
        },
        include: { product: true },
      });
      if (springMatch?.product) {
        return {
          ...txn,
          product: springMatch.product,
          product_id: txn.product_id ?? springMatch.product_id,
          item_number: txn.item_number ?? springMatch.item_number,
          spring_number: txn.spring_number ?? springMatch.spring_number,
        };
      }
    }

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
  async refundTransaction(
    id: number,
    reason: string = 'Dispense Failed / Motor Error',
    requestingUserId?: number,
    isSuperAdmin: boolean = false
  ) {
    const txn = await prisma.machineTransaction.findUnique({
      where: { id },
      include: { machine: true },
    });
    if (!txn) throw new Error('Transaction not found');

    if (requestingUserId !== undefined) {
      await this.ensureTransactionMachineAccess(txn.machine, requestingUserId, isSuperAdmin);
    }

    if (txn.status === 'REFUNDED' && Number(txn.refund_amount) > 0) {
      throw new Error('Transaction is already refunded');
    }

    // Trigger PhonePe / CPIP gateway refund using resolved merchant credentials
    await refundService.triggerPhonePeRefund(txn.transaction_id, Number(txn.amount), reason);

    const updated = await prisma.machineTransaction.findUnique({ where: { id } });
    return updated || txn;
  }
}

export const transactionService = TransactionService.getInstance();
