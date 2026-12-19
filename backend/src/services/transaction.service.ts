import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { refundService } from './refund.service';
import { publishDispenseCommand } from '../mqtt/mqttHandlers';
import { authorizationService } from './authorization.service';
import { isMachineHeartbeatOnline } from '../utils/heartbeat';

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
      } else if (norm === 'REFUND_INITIATED' || norm === 'REFUND INITIATED') {
        mapped.add('REFUND_INITIATED');
      } else if (norm === 'REFUNDED' || norm === 'REFUND_SUCCESS' || norm === 'REFUND SUCCESS') {
        mapped.add('REFUNDED');
        mapped.add('REFUND_SUCCESS');
      } else if (norm === 'REFUND_FAILED' || norm === 'REFUND FAILED') {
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
    const limit = Math.max(1, Math.min(1000, params.limit || 20));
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

    const [items, total, grossAgg, successAgg, refundedAgg] = await Promise.all([
      prisma.machineTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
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
            { status: { in: ['SUCCESS', 'DISPENSED', 'PAID', 'REFUNDED', 'REFUND_SUCCESS', 'REFUND_INITIATED'] } },
          ],
        },
        _sum: { amount: true, refund_amount: true },
        _count: { id: true },
      }),
      prisma.machineTransaction.aggregate({
        where: {
          AND: [
            ...andConditions,
            { status: { in: ['SUCCESS', 'DISPENSED', 'PAID'] } },
          ],
        },
        _sum: { amount: true, refund_amount: true },
        _count: { id: true },
      }),
      prisma.machineTransaction.aggregate({
        where: {
          AND: [
            ...andConditions,
            { status: { in: ['REFUNDED', 'REFUND_SUCCESS', 'REFUND_INITIATED'] } },
          ],
        },
        _sum: { amount: true, refund_amount: true },
        _count: { id: true },
      }),
    ]);

    const grossRevenue = Number(grossAgg._sum.amount || 0);
    const refundedOnSuccess = Number(successAgg._sum.refund_amount || 0);
    const refundedOnRefunded =
      Number(refundedAgg._sum.refund_amount || 0) > 0
        ? Number(refundedAgg._sum.refund_amount || 0)
        : Number(refundedAgg._sum.amount || 0);
    const refundedAmount = Number((refundedOnSuccess + refundedOnRefunded).toFixed(2));
    const netRevenue = Math.max(0, Number((grossRevenue - refundedAmount).toFixed(2)));
    const successCount = successAgg._count.id || 0;
    const refundCount = refundedAgg._count.id || 0;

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
        grossRevenue: Number(grossRevenue.toFixed(2)),
        netRevenue,
        refundedAmount,
        totalRevenue: netRevenue,
        successCount,
        refundCount,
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
    amount?: number;
    boardTimestamp?: string;
  }) {
    const txn = await prisma.machineTransaction.findUnique({
      where: { transaction_id: params.transactionId },
      include: { machine: true },
    });

    if (!txn) throw new Error('Transaction not found');

    const resolvedAmount =
      params.amount !== undefined && !isNaN(Number(params.amount)) && Number(params.amount) > 0
        ? Number(params.amount)
        : Number(txn.amount);
    const resolvedUtr = String(params.utrNo || txn.utr_no || params.paymentGatewayRef || '').trim() || undefined;

    const updated = await prisma.machineTransaction.update({
      where: { id: txn.id },
      data: {
        status: 'PAID',
        amount: resolvedAmount,
        ...(params.paymentGatewayRef ? { payment_gateway_id: params.paymentGatewayRef } : {}),
        ...(resolvedUtr ? { utr_no: resolvedUtr } : {}),
      },
    });

    const payType = String(updated.payment_type || 'UPI').toUpperCase();
    const dispensePayCategory = payType.includes('COIN')
      ? 1
      : payType.includes('CASH')
        ? 2
        : payType.includes('RFID')
          ? 5
          : payType.includes('FREE')
            ? 152
            : 3;

    // Send Dispense Command to machine hardware over MQTT
    await publishDispenseCommand(
      txn.machine.machine_id,
      txn.vendor_id,
      txn.transaction_id,
      Number(updated.amount),
      updated.utr_no || params.paymentGatewayRef || '',
      dispensePayCategory,
      txn.machine.machine_type || 'VNDUPI',
      params.boardTimestamp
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

    const isUpi = String(txn.payment_type || '').toUpperCase().includes('UPI');
    if (!isUpi) {
      throw new Error('Refunds can only be issued for UPI transactions.');
    }

    const ps = String(txn.status || '').toUpperCase();
    const vs = String(txn.vending_status || '').toUpperCase();
    const isFailed =
      ['FAILED', 'FAILURE', 'DISPENSE_FAILED', 'REFUND_FAILED'].includes(ps) ||
      ['DISPENSE_FAILED', 'FAILED', 'FAILURE'].includes(vs);
    if (!isFailed) {
      throw new Error('Refunds can only be issued for failed UPI transactions.');
    }

    if (
      (ps === 'REFUNDED' || ps === 'REFUND_SUCCESS' || ps === 'REFUND_INITIATED') &&
      Number(txn.refund_amount) > 0
    ) {
      throw new Error('Refund is already initiated or completed for this transaction');
    }

    // Trigger PhonePe / CPIP gateway refund using resolved merchant credentials
    await refundService.triggerPhonePeRefund(txn.transaction_id, Number(txn.amount), reason);

    const updated = await prisma.machineTransaction.findUnique({ where: { id } });
    return updated || txn;
  }

  /**
   * Computes user- and machine-scoped analytics for the Dashboard:
   * - Top 10 Selling Products (resolving item_number / spring_number -> Product)
   * - Top 10 Selling Machines
   * - Payment method transaction counts & volume
   * - Daily sales trend (Gross vs Net revenue)
   * - Connected/Disconnected time-based Downtime Ratio
   * - Sales / Performance / Machine Health Venn diagram metrics
   */
  async getDashboardAnalytics(params: {
    requestingUserId: number;
    isSuperAdmin: boolean;
    days?: number;
  }) {
    const days = Math.max(7, Math.min(30, params.days || 14));
    const nowMs = Date.now();

    const machineWhere: Record<string, unknown> = { deleted_at: null };
    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      machineWhere.OR = [
        { assigned_user_id: { in: subordinateIds } },
        {
          AND: [
            { assigned_user_id: null },
            { created_by: { in: subordinateIds } },
          ],
        },
      ];
    }

    const machines = await prisma.machine.findMany({
      where: machineWhere,
      orderBy: { created_at: 'desc' },
      include: {
        config: { select: { heartbeat_time: true } },
        heartbeats: {
          select: {
            live_status: true,
            last_ping: true,
            status_since: true,
            connected_seconds: true,
            disconnected_seconds: true,
          },
        },
        errors: {
          where: { status: 'ACTIVE' },
          select: { id: true },
        },
        springs: {
          where: { spring_number: { gte: 1 } },
          orderBy: { spring_number: 'asc' },
          include: {
            product: {
              select: { id: true, name: true, product_code: true, category: true, image_url: true, price: true },
            },
          },
        },
      },
    });

    const machineIds = machines.map((m) => m.id);
    const machineMap = new Map(machines.map((m) => [m.id, m]));

    const txns =
      machineIds.length > 0
        ? await prisma.machineTransaction.findMany({
            where: { machine_id: { in: machineIds } },
            orderBy: { timestamp: 'desc' },
            include: {
              product: {
                select: { id: true, name: true, product_code: true, category: true, image_url: true, price: true },
              },
            },
          })
        : [];

    const normalizePayMethod = (raw?: string | null): string => {
      const upper = String(raw || 'UPI').trim().toUpperCase();
      if (upper === 'P004' || upper.includes('UPI')) return 'UPI';
      if (upper.includes('COIN')) return 'COIN';
      if (upper.includes('CASH')) return 'CASH';
      if (upper.includes('RFID') || upper.includes('ACCESS')) return 'RFID';
      if (upper.includes('FREE')) return 'FREE';
      return upper || 'OTHER';
    };

    const isPaidStatus = (status?: string | null) =>
      ['SUCCESS', 'DISPENSED', 'PAID'].includes(String(status || '').toUpperCase());
    const isGrossStatus = (status?: string | null) =>
      ['SUCCESS', 'DISPENSED', 'PAID', 'REFUNDED', 'REFUND_SUCCESS', 'REFUND_INITIATED'].includes(
        String(status || '').toUpperCase()
      );

    // 1. Top 10 Selling Products & Top 10 Selling Machines & Payment Method Breakdown
    const productStats = new Map<
      string,
      {
        productId: number | null;
        name: string;
        productCode: string;
        category: string | null;
        imageUrl: string | null;
        unitsSold: number;
        transactionCount: number;
        revenue: number;
      }
    >();

    const machineSalesStats = new Map<
      number,
      {
        machineDbId: number;
        machineId: string;
        machineName: string;
        location: string | null;
        isOnline: boolean;
        transactionCount: number;
        successCount: number;
        refundCount: number;
        unitsSold: number;
        grossRevenue: number;
        netRevenue: number;
      }
    >();

    for (const m of machines) {
      machineSalesStats.set(m.id, {
        machineDbId: m.id,
        machineId: m.machine_id,
        machineName: m.machine_name,
        location: m.location,
        isOnline: isMachineHeartbeatOnline(m, nowMs),
        transactionCount: 0,
        successCount: 0,
        refundCount: 0,
        unitsSold: 0,
        grossRevenue: 0,
        netRevenue: 0,
      });
    }

    const paymentStats = new Map<
      string,
      { method: string; count: number; successCount: number; revenue: number }
    >();

    // Prepare daily buckets for last `days` days
    const trendBuckets = new Map<
      string,
      {
        date: string;
        label: string;
        grossRevenue: number;
        netRevenue: number;
        refundedAmount: number;
        transactionCount: number;
        successCount: number;
      }
    >();

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(nowMs - i * 86400000);
      const isoKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      trendBuckets.set(isoKey, {
        date: isoKey,
        label,
        grossRevenue: 0,
        netRevenue: 0,
        refundedAmount: 0,
        transactionCount: 0,
        successCount: 0,
      });
    }

    for (const t of txns) {
      const m = machineMap.get(t.machine_id);
      const amt = Number(t.amount || 0);
      const statusUpper = String(t.status || '').toUpperCase();
      const paid = isPaidStatus(statusUpper);
      const gross = isGrossStatus(statusUpper);
      const refAmt =
        statusUpper === 'REFUNDED'
          ? Number(t.refund_amount || 0) > 0
            ? Number(t.refund_amount || 0)
            : amt
          : Number(t.refund_amount || 0);

      // Resolve product from transaction or machine spiral (item_number -> spring_number -> price match)
      let resolvedProd = t.product || null;
      if (!resolvedProd && m) {
        const springMatch =
          (t.item_number
            ? m.springs.find((s) => s.item_number === t.item_number && s.product)
            : undefined) ||
          (t.spring_number
            ? m.springs.find((s) => s.spring_number === t.spring_number && s.product)
            : undefined) ||
          (() => {
            const byPrice = m.springs.filter((s) => s.product && Number(s.price) === amt);
            return byPrice.length === 1 ? byPrice[0] : undefined;
          })();
        if (springMatch?.product) {
          resolvedProd = springMatch.product;
        }
      }

      // Payment breakdown (counts all recorded transactions per method)
      const method = normalizePayMethod(t.payment_type);
      const payEntry = paymentStats.get(method) || {
        method,
        count: 0,
        successCount: 0,
        revenue: 0,
      };
      payEntry.count += 1;
      if (paid) {
        payEntry.successCount += 1;
        payEntry.revenue = Number((payEntry.revenue + amt).toFixed(2));
      }
      paymentStats.set(method, payEntry);

      // Machine performance + sales accumulation
      const mStat = machineSalesStats.get(t.machine_id);
      if (mStat) {
        mStat.transactionCount += 1;
        if (paid) {
          mStat.successCount += 1;
          mStat.unitsSold += t.quantity || 1;
        }
        if (statusUpper === 'REFUNDED') {
          mStat.refundCount += 1;
        }
        if (gross) {
          mStat.grossRevenue = Number((mStat.grossRevenue + amt).toFixed(2));
          mStat.netRevenue = Math.max(
            0,
            Number((mStat.netRevenue + amt - refAmt).toFixed(2))
          );
        }
      }

      // Top Selling Products (paid orders)
      if (paid) {
        const key = resolvedProd
          ? `prod_${resolvedProd.id}`
          : t.item_number
            ? `item_${t.item_number}`
            : t.spring_number
              ? `spring_${t.spring_number}`
              : 'standard_item';
        const prodEntry = productStats.get(key) || {
          productId: resolvedProd?.id ?? null,
          name:
            resolvedProd?.name ||
            (t.item_number
              ? `Item #${t.item_number}`
              : t.spring_number
                ? `Spiral #${t.spring_number}`
                : 'Standard Item'),
          productCode:
            resolvedProd?.product_code ||
            (t.item_number ? `ITEM-${t.item_number}` : t.spring_number ? `S-${t.spring_number}` : 'STD'),
          category: resolvedProd?.category || null,
          imageUrl: resolvedProd?.image_url || null,
          unitsSold: 0,
          transactionCount: 0,
          revenue: 0,
        };
        prodEntry.unitsSold += t.quantity || 1;
        prodEntry.transactionCount += 1;
        prodEntry.revenue = Number((prodEntry.revenue + amt).toFixed(2));
        productStats.set(key, prodEntry);
      }

      // Sales Trend daily bucket
      const dateKey = new Date(t.timestamp).toISOString().slice(0, 10);
      const bucket = trendBuckets.get(dateKey);
      if (bucket) {
        bucket.transactionCount += 1;
        if (paid) bucket.successCount += 1;
        if (gross) {
          bucket.grossRevenue = Number((bucket.grossRevenue + amt).toFixed(2));
          bucket.refundedAmount = Number((bucket.refundedAmount + refAmt).toFixed(2));
          bucket.netRevenue = Math.max(
            0,
            Number((bucket.grossRevenue - bucket.refundedAmount).toFixed(2))
          );
        }
      }
    }

    const topSellingProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold)
      .slice(0, 10);

    const topSellingMachines = Array.from(machineSalesStats.values())
      .filter((m) => m.transactionCount > 0)
      .sort((a, b) => b.grossRevenue - a.grossRevenue || b.transactionCount - a.transactionCount)
      .slice(0, 10);

    const totalPaymentTxns = Array.from(paymentStats.values()).reduce((acc, p) => acc + p.count, 0);
    const paymentBreakdown = Array.from(paymentStats.values())
      .sort((a, b) => b.count - a.count)
      .map((p) => ({
        ...p,
        percentage: totalPaymentTxns > 0 ? Number(((p.count / totalPaymentTxns) * 100).toFixed(1)) : 0,
      }));

    // 2. Exact Connected vs Disconnected Time & Downtime Ratio (strictly from real heartbeat telemetry)
    let fleetConnectedSeconds = 0;
    let fleetDisconnectedSeconds = 0;

    const machineDowntimeList = machines.map((m) => {
      const isLive = isMachineHeartbeatOnline(m, nowMs);
      const hb = m.heartbeats;

      if (!hb) {
        return {
          machineDbId: m.id,
          machineId: m.machine_id,
          machineName: m.machine_name,
          isOnline: isLive,
          connectedSeconds: 0,
          disconnectedSeconds: 0,
          uptimeRatio: 0,
          downtimeRatio: 0,
          hasTelemetry: false,
        };
      }

      const anchorMs = hb.status_since
        ? new Date(hb.status_since).getTime()
        : new Date(hb.last_ping).getTime();
      const liveDeltaSec = Math.max(0, Math.floor((nowMs - anchorMs) / 1000));

      const connectedSeconds = (hb.connected_seconds ?? 0) + (isLive ? liveDeltaSec : 0);
      const disconnectedSeconds = (hb.disconnected_seconds ?? 0) + (!isLive ? liveDeltaSec : 0);
      const totalSeconds = connectedSeconds + disconnectedSeconds;
      const downtimeRatio =
        totalSeconds > 0 ? Number(((disconnectedSeconds / totalSeconds) * 100).toFixed(2)) : 0;
      const uptimeRatio =
        totalSeconds > 0 ? Number((100 - downtimeRatio).toFixed(2)) : 0;

      fleetConnectedSeconds += connectedSeconds;
      fleetDisconnectedSeconds += disconnectedSeconds;

      return {
        machineDbId: m.id,
        machineId: m.machine_id,
        machineName: m.machine_name,
        isOnline: isLive,
        connectedSeconds,
        disconnectedSeconds,
        uptimeRatio,
        downtimeRatio,
        hasTelemetry: true,
      };
    });

    const fleetTotalObservedSeconds = fleetConnectedSeconds + fleetDisconnectedSeconds;
    const fleetDowntimeRatio =
      fleetTotalObservedSeconds > 0
        ? Number(((fleetDisconnectedSeconds / fleetTotalObservedSeconds) * 100).toFixed(2))
        : 0;
    const fleetUptimeRatio =
      fleetTotalObservedSeconds > 0
        ? Number((100 - fleetDowntimeRatio).toFixed(2))
        : 0;

    // 3. Exact Sales, Performance & Machine Health Venn Diagram Metrics
    let salesCount = 0;
    let performanceCount = 0;
    let healthCount = 0;
    let onlySales = 0;
    let onlyPerformance = 0;
    let onlyHealth = 0;
    let salesAndPerformance = 0;
    let salesAndHealth = 0;
    let performanceAndHealth = 0;
    let allThree = 0;
    let inactiveCount = 0;

    for (const m of machines) {
      const mStat = machineSalesStats.get(m.id);
      const isLive = isMachineHeartbeatOnline(m, nowMs);
      const activeErrorsCount = m.errors.length;

      const hasSales = Boolean(mStat && mStat.successCount > 0);
      const isPerforming = Boolean(
        mStat &&
          mStat.transactionCount > 0 &&
          mStat.successCount / mStat.transactionCount >= 0.8
      );
      const isHealthy = isLive && activeErrorsCount === 0;

      if (hasSales) salesCount += 1;
      if (isPerforming) performanceCount += 1;
      if (isHealthy) healthCount += 1;

      if (hasSales && isPerforming && isHealthy) allThree += 1;
      else if (hasSales && isPerforming) salesAndPerformance += 1;
      else if (hasSales && isHealthy) salesAndHealth += 1;
      else if (isPerforming && isHealthy) performanceAndHealth += 1;
      else if (hasSales) onlySales += 1;
      else if (isPerforming) onlyPerformance += 1;
      else if (isHealthy) onlyHealth += 1;
      else inactiveCount += 1;
    }

    return {
      topSellingProducts,
      topSellingMachines,
      paymentBreakdown,
      salesTrend: Array.from(trendBuckets.values()),
      downtimeMetrics: {
        connectedSeconds: fleetConnectedSeconds,
        disconnectedSeconds: fleetDisconnectedSeconds,
        totalSeconds: fleetTotalObservedSeconds,
        uptimeRatio: fleetUptimeRatio,
        downtimeRatio: fleetDowntimeRatio,
        machines: machineDowntimeList,
      },
      vennMetrics: {
        totalMachines: machines.length,
        salesCount,
        performanceCount,
        healthCount,
        regions: {
          onlySales,
          onlyPerformance,
          onlyHealth,
          salesAndPerformance,
          salesAndHealth,
          performanceAndHealth,
          allThree,
          inactiveCount,
        },
      },
    };
  }
}

export const transactionService = TransactionService.getInstance();
