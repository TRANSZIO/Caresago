import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { mqttService } from '../mqtt/mqttClient';
import { isMachineHeartbeatOnline, getHeartbeatTimeoutMs } from '../utils/heartbeat';
import {
  LOW_STOCK_ERROR_CODE,
  resolveLowStockAlertForSpring,
  syncLowStockAlertForSpring,
} from '../utils/lowStockAlert';
import {
  publishConfigModel4_Springs,
  publishInventoryRefill,
  publishResetAllSpringErrors,
  publishSingleSpringConfig,
  publishSingleSpringErrorReset,
  SingleSpringMqttPayload,
  waitForMachineAck,
} from '../mqtt/mqttHandlers';
import { auditService } from './audit.service';
import { authorizationService } from './authorization.service';

export interface CreateSpringParams {
  spring_number?: number;
  is_enabled?: boolean;
  capacity?: number;
  current_stock?: number;
  low_stock?: number;
  item_number?: number;
  price?: number;
  product_id?: number | null;
}

export interface UpdateSpringParams {
  spring_number?: number;
  is_enabled?: boolean;
  capacity?: number;
  current_stock?: number;
  low_stock?: number;
  item_number?: number;
  price?: number;
  product_id?: number | null;
  status?: string;
}

export class InventoryService {
  private static instance: InventoryService;

  static getInstance(): InventoryService {
    if (!InventoryService.instance) {
      InventoryService.instance = new InventoryService();
    }
    return InventoryService.instance;
  }

  private async checkHierarchyAccessForMachine(
    machine: { assigned_user_id: number | null; created_by: number | null },
    userId: number
  ) {
    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(userId);
    if (isSuperAdmin) return true;

    const subordinateIds = await authorizationService.getSubordinateUserIds(userId);
    const hasAccess =
      (machine.assigned_user_id !== null && subordinateIds.includes(machine.assigned_user_id)) ||
      (machine.created_by !== null && subordinateIds.includes(machine.created_by));

    if (!hasAccess) {
      throw new Error('Access denied: You do not have permission to access inventory for this machine.');
    }
    return true;
  }

  private extractItemNumberFromProductCode(productCode?: string | null, fallback = 1): number {
    const digits = String(productCode || '').replace(/\D/g, '');
    if (digits) {
      const parsed = parseInt(digits, 10);
      if (!isNaN(parsed) && parsed >= 1) return parsed;
    }
    return fallback >= 1 ? fallback : 1;
  }

  /**
   * Ensures the machine is ONLINE using its configured heartbeat_time + 10s grace window
   * and MQTT broker is connected before sending any hardware command.
   */
  private assertMachineOnline(machine: {
    machine_id: string;
    status: string;
    last_heartbeat: Date | null;
    config?: { heartbeat_time?: number | null } | null;
  }) {
    if (machine.status === 'INACTIVE' || machine.status === 'DISABLED') {
      throw new Error(`Machine ${machine.machine_id} is ${machine.status}. Spiral commands are disabled.`);
    }

    if (!isMachineHeartbeatOnline(machine)) {
      const timeoutSec = Math.round(getHeartbeatTimeoutMs(machine.config?.heartbeat_time) / 1000);
      throw new Error(
        `Machine ${machine.machine_id} is currently offline (no heartbeat within ${timeoutSec}s). Connect the board before updating or refilling spirals.`
      );
    }

    if (!mqttService.isConnected()) {
      throw new Error('MQTT broker is not connected. Cannot transmit command to board.');
    }
  }

  /**
   * Sends a single-spiral configuration payload and waits for the board's 100 ACK
   * BEFORE mutating database stock/configuration state.
   */
  private async sendSingleSpringAndAwaitAck(
    machine: {
      id: number;
      machine_id: string;
      vendor_id: string;
      status: string;
      last_heartbeat: Date | null;
      config?: { heartbeat_time?: number | null } | null;
    },
    springPayload: SingleSpringMqttPayload,
    actionLabel: string
  ) {
    this.assertMachineOnline(machine);

    const ackPromise = waitForMachineAck(machine.machine_id, 'CONFIG_ACK', 12000);
    await publishSingleSpringConfig(machine.id, machine.machine_id, machine.vendor_id, springPayload);
    const ack = await ackPromise;

    if (!ack.ok) {
      throw new Error(
        `Board ACK not received for ${actionLabel} on spiral #${springPayload.spring_number} (${ack.status || 'NO_ACK'}). Changes were not saved.`
      );
    }
  }

  async getMachineInventory(machineId: number, requestingUserId?: number) {
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      select: {
        id: true,
        machine_id: true,
        assigned_user_id: true,
        created_by: true,
        deleted_at: true,
        config: { select: { product_mode: true } },
      },
    });

    if (!machine || machine.deleted_at) {
      throw new Error('Machine not found');
    }

    if (requestingUserId) {
      await this.checkHierarchyAccessForMachine(machine, requestingUserId);
    }

    const springs = await prisma.machineSpring.findMany({
      where: { machine_id: machineId, spring_number: { gte: 1 } },
      orderBy: { spring_number: 'asc' },
      include: {
        product: true,
      },
    });

    const totalCapacity = springs.reduce((sum, s) => sum + s.capacity, 0);
    const totalCurrentStock = springs.reduce((sum, s) => sum + s.current_stock, 0);

    return {
      machine: {
        id: machine.id,
        machine_id: machine.machine_id,
        product_mode: machine.config?.product_mode || 'MULTI',
      },
      springs,
      summary: {
        springCount: springs.length,
        totalCapacity,
        totalCurrentStock,
        stockPercentage: totalCapacity > 0 ? Math.round((totalCurrentStock / totalCapacity) * 100) : 0,
      },
    };
  }

  async createSpring(machineId: number, params: CreateSpringParams, creatorId?: number) {
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      include: { springs: { orderBy: { spring_number: 'asc' } }, config: true },
    });

    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (creatorId) {
      await this.checkHierarchyAccessForMachine(machine, creatorId);
    }

    const existingNumbers = new Set(machine.springs.map((s) => s.spring_number));
    const nextSequential = Math.max(0, ...machine.springs.map((s) => s.spring_number)) + 1;
    const springNumber = params.spring_number !== undefined ? Number(params.spring_number) : nextSequential;

    if (!Number.isInteger(springNumber) || springNumber < 1) {
      throw new Error('Spiral number must always be an integer starting from 1.');
    }

    if (existingNumbers.has(springNumber)) {
      throw new Error(`Spiral #${springNumber} already exists on this machine.`);
    }

    const capacity = Math.max(1, Number(params.capacity ?? 10));
    const currentStock = Math.min(capacity, Math.max(0, Number(params.current_stock ?? 0)));
    const lowStock = Math.max(0, Number(params.low_stock ?? 2));
    const isSingleMode = machine.config?.product_mode === 'SINGLE';
    const firstSpring = machine.springs.find((s) => s.spring_number === 1);

    // In Single Product mode, spirals #2..N always inherit product from Spiral #1
    const assignedProductId =
      isSingleMode && springNumber > 1
        ? (firstSpring?.product_id ?? null)
        : params.product_id
          ? Number(params.product_id)
          : null;

    if (!assignedProductId && params.is_enabled === true) {
      throw new Error('Assign a product to this spiral before enabling it.');
    }
    const isEnabled = Boolean(assignedProductId) && (params.is_enabled ?? true);

    let itemNumber = Math.max(1, Number(params.item_number ?? springNumber));
    let price = Math.max(0, Number(params.price ?? 0));
    if (assignedProductId) {
      const assignedProduct = await prisma.product.findUnique({
        where: { id: assignedProductId },
        select: { product_code: true, price: true },
      });
      if (assignedProduct) {
        itemNumber = this.extractItemNumberFromProductCode(assignedProduct.product_code, springNumber);
        price = Math.max(0, Number(assignedProduct.price));
      }
    }

    // 1. Send single spiral JSON to board and wait for ACK before inserting into DB
    await this.sendSingleSpringAndAwaitAck(
      machine,
      {
        spring_number: springNumber,
        is_enabled: isEnabled,
        capacity,
        low_stock: lowStock,
        item_number: itemNumber,
        price,
      },
      'Create Spiral'
    );

    // 2. Persist spiral only after board ACK confirmed
    const created = await prisma.machineSpring.create({
      data: {
        machine_id: machine.id,
        spring_number: springNumber,
        is_enabled: isEnabled,
        capacity,
        current_stock: currentStock,
        low_stock: lowStock,
        item_number: itemNumber,
        price,
        product_id: assignedProductId,
        status: !isEnabled ? 'DISABLED' : currentStock > 0 ? 'READY' : 'EMPTY',
      },
      include: { product: true },
    });

    if (machine.config) {
      const totalSprings = await prisma.machineSpring.count({
        where: { machine_id: machine.id, spring_number: { gte: 1 } },
      });
      await prisma.machineConfig.update({
        where: { machine_id: machine.id },
        data: { spring_support: totalSprings },
      });
    }

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: machine.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: created,
    });

    await syncLowStockAlertForSpring({
      machineDbId: machine.id,
      machineId: machine.machine_id,
      machineName: machine.machine_name,
      vendorId: machine.vendor_id,
      spring: created,
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE_SPRING',
      entity_id: created.id,
      action: 'SPRING_CREATED',
      new_data: {
        spring_number: created.spring_number,
        capacity: created.capacity,
        current_stock: created.current_stock,
        low_stock: created.low_stock,
        item_number: created.item_number,
        price: created.price,
      },
      changed_by: creatorId,
      message: `Spiral #${created.spring_number} created for machine ${machine.machine_id}`,
    });

    return created;
  }

  async updateSpring(springId: number, params: UpdateSpringParams, updaterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: {
        machine: { include: { config: { select: { heartbeat_time: true, product_mode: true } } } },
        product: { select: { product_code: true, price: true } },
      },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, updaterId);
    }

    const targetSpringNumber = spring.spring_number;

    if (params.spring_number !== undefined && Number(params.spring_number) !== spring.spring_number) {
      throw new Error('Spring number cannot be modified.');
    }

    const isSingleMode = spring.machine.config?.product_mode === 'SINGLE';
    const targetCapacity = params.capacity !== undefined ? Math.max(1, Number(params.capacity)) : spring.capacity;
    const targetStock = params.current_stock !== undefined
      ? Math.min(targetCapacity, Math.max(0, Number(params.current_stock)))
      : Math.min(targetCapacity, spring.current_stock);
    const targetLowStock = params.low_stock !== undefined ? Math.max(0, Number(params.low_stock)) : spring.low_stock;

    let targetProductId = params.product_id !== undefined ? params.product_id : spring.product_id;

    // In Single Product mode, product assignment is exclusive to Spiral #1
    if (isSingleMode && targetSpringNumber > 1) {
      const firstSpring = await prisma.machineSpring.findFirst({
        where: { machine_id: spring.machine_id, spring_number: 1 },
      });
      if (!firstSpring?.product_id) {
        throw new Error('Configure a product on Spiral #1 first in Single Product mode.');
      }
      targetProductId = firstSpring.product_id;
    }

    if (!targetProductId && params.is_enabled === true) {
      throw new Error('Assign a product to this spiral before enabling it.');
    }

    // Spirals without an assigned product stay disabled; assigning a product enables by default unless explicitly unchecked
    const targetEnabled = targetProductId
      ? params.is_enabled !== undefined
        ? Boolean(params.is_enabled)
        : !spring.product_id
          ? true
          : spring.is_enabled
      : false;

    let targetItemNumber = params.item_number !== undefined ? Math.max(1, Number(params.item_number)) : spring.item_number;
    let targetPrice =
      params.price !== undefined && !isNaN(Number(params.price))
        ? Math.max(0, Number(params.price))
        : Number(spring.price ?? 0);
    if (targetProductId) {
      const assignedProduct = await prisma.product.findUnique({
        where: { id: Number(targetProductId) },
        select: { product_code: true, price: true },
      });
      if (assignedProduct) {
        targetItemNumber = this.extractItemNumberFromProductCode(
          assignedProduct.product_code,
          targetSpringNumber
        );
        const rawProdPrice = Number(assignedProduct.price);
        targetPrice = !isNaN(rawProdPrice) ? Math.max(0, rawProdPrice) : 0;
      }
    } else if (params.product_id === null) {
      targetItemNumber = targetSpringNumber;
      targetPrice = 0;
    }

    const singleModeProductChanged =
      isSingleMode &&
      targetSpringNumber === 1 &&
      (targetProductId ?? null) !== (spring.product_id ?? null);

    let updated;
    if (singleModeProductChanged) {
      // Single Product mode: Spiral #1 product add/change/clear propagates across all spirals
      this.assertMachineOnline(spring.machine);

      const allSprings = await prisma.machineSpring.findMany({
        where: { machine_id: spring.machine_id, spring_number: { gte: 1 } },
        orderBy: { spring_number: 'asc' },
      });

      const syncedUpdates = allSprings.map((s) => {
        if (s.id === springId) {
          return {
            id: s.id,
            spring_number: targetSpringNumber,
            is_enabled: targetEnabled,
            capacity: targetCapacity,
            current_stock: targetStock,
            low_stock: targetLowStock,
            item_number: targetItemNumber,
            price: targetPrice,
            product_id: targetProductId,
            status: params.status || (!targetEnabled ? 'DISABLED' : targetStock > 0 ? 'READY' : 'EMPTY'),
          };
        }

        const nextEnabled = !targetProductId
          ? false
          : !spring.product_id
            ? true
            : s.is_enabled;
        const nextItemNumber = targetProductId ? targetItemNumber : s.spring_number;
        const nextPrice = targetProductId ? targetPrice : 0;
        const nextStatus = !nextEnabled ? 'DISABLED' : s.current_stock > 0 ? 'READY' : 'EMPTY';

        return {
          id: s.id,
          spring_number: s.spring_number,
          is_enabled: nextEnabled,
          capacity: s.capacity,
          current_stock: s.current_stock,
          low_stock: s.low_stock,
          item_number: nextItemNumber,
          price: nextPrice,
          product_id: targetProductId ?? null,
          status: nextStatus,
        };
      });

      const ackPromise = waitForMachineAck(spring.machine.machine_id, 'CONFIG_ACK', 12000);
      await publishConfigModel4_Springs(
        spring.machine.id,
        spring.machine.machine_id,
        spring.machine.vendor_id,
        syncedUpdates.map((u) => ({
          spring_number: u.spring_number,
          is_enabled: u.is_enabled,
          capacity: u.capacity,
          low_stock: u.low_stock,
          item_number: u.item_number,
          price: u.price,
        }))
      );
      const ack = await ackPromise;
      if (!ack.ok) {
        throw new Error(
          `Board ACK not received for Single Product sync on spiral #1 (${ack.status || 'NO_ACK'}). Changes were not saved.`
        );
      }

      const persisted = await prisma.$transaction(
        syncedUpdates.map((u) =>
          prisma.machineSpring.update({
            where: { id: u.id },
            data: {
              is_enabled: u.is_enabled,
              capacity: u.capacity,
              current_stock: u.current_stock,
              low_stock: u.low_stock,
              item_number: u.item_number,
              price: u.price,
              product_id: u.product_id,
              status: u.status,
            },
            include: { product: true },
          })
        )
      );

      for (const sp of persisted) {
        await syncLowStockAlertForSpring({
          machineDbId: spring.machine.id,
          machineId: spring.machine.machine_id,
          machineName: spring.machine.machine_name,
          vendorId: spring.machine.vendor_id,
          spring: sp,
        });
      }

      updated = persisted.find((p) => p.id === springId) ?? persisted[0];
    } else {
      // 1. Send ONLY this single updated spiral JSON and verify board ACK BEFORE saving DB changes
      await this.sendSingleSpringAndAwaitAck(
        spring.machine,
        {
          spring_number: targetSpringNumber,
          is_enabled: targetEnabled,
          capacity: targetCapacity,
          low_stock: targetLowStock,
          item_number: targetItemNumber,
          price: targetPrice,
        },
        'Save Spiral Config'
      );

      // 2. Persist changes only after ACK confirmed
      updated = await prisma.machineSpring.update({
        where: { id: springId },
        data: {
          spring_number: targetSpringNumber,
          is_enabled: targetEnabled,
          capacity: targetCapacity,
          current_stock: targetStock,
          low_stock: targetLowStock,
          item_number: targetItemNumber,
          price: targetPrice,
          product_id: targetProductId,
          status: params.status || (!targetEnabled ? 'DISABLED' : targetStock > 0 ? 'READY' : 'EMPTY'),
        },
        include: { product: true },
      });

      await syncLowStockAlertForSpring({
        machineDbId: spring.machine.id,
        machineId: spring.machine.machine_id,
        machineName: spring.machine.machine_name,
        vendorId: spring.machine.vendor_id,
        spring: updated,
      });
    }

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: spring.machine_id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE_SPRING',
      entity_id: spring.id,
      action: 'CONFIG_UPDATED_MODEL_4_SPRINGS',
      new_data: {
        spring_number: updated.spring_number,
        price: updated.price,
        capacity: updated.capacity,
        current_stock: updated.current_stock,
        low_stock: updated.low_stock,
        item_number: updated.item_number,
        is_enabled: updated.is_enabled,
      },
      changed_by: updaterId,
      message: `Spiral coil #${updated.spring_number} updated for machine ${spring.machine.machine_id}`,
    });

    return updated;
  }

  async deleteSpring(springId: number, deleterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: { machine: { include: { config: true } } },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (deleterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, deleterId);
    }

    // 1. Send disable packet for this single spiral and wait for board ACK before deleting
    await this.sendSingleSpringAndAwaitAck(
      spring.machine,
      {
        spring_number: spring.spring_number,
        is_enabled: false,
        capacity: spring.capacity,
        low_stock: spring.low_stock,
        item_number: spring.item_number,
        price: Number(spring.price ?? 0),
      },
      'Delete Spiral'
    );

    // 2. Delete from DB after ACK
    await prisma.machineSpring.delete({ where: { id: springId } });
    await resolveLowStockAlertForSpring(
      spring.machine_id,
      spring.machine.machine_id,
      spring.spring_number
    );

    if (spring.machine.config) {
      const remainingCount = await prisma.machineSpring.count({
        where: { machine_id: spring.machine_id, spring_number: { gte: 1 } },
      });
      await prisma.machineConfig.update({
        where: { machine_id: spring.machine_id },
        data: { spring_support: Math.max(1, remainingCount) },
      });
    }

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: spring.machine_id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { deletedSpringId: springId, springNumber: spring.spring_number },
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE_SPRING',
      entity_id: springId,
      action: 'SPRING_DELETED',
      old_data: { spring_number: spring.spring_number, machine_id: spring.machine.machine_id },
      changed_by: deleterId,
      message: `Spiral #${spring.spring_number} deleted from machine ${spring.machine.machine_id}`,
    });

    return { success: true, message: `Spiral #${spring.spring_number} deleted.` };
  }

  async refillSpring(springId: number, quantity?: number, updaterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: { machine: { include: { config: { select: { heartbeat_time: true } } } } },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, updaterId);
    }

    if (!spring.is_enabled || !spring.product_id) {
      throw new Error(`Spiral #${spring.spring_number} is disabled or has no product assigned and cannot be refilled.`);
    }

    if (spring.current_stock >= spring.capacity) {
      throw new Error(`Spiral #${spring.spring_number} stock is already full (${spring.current_stock}/${spring.capacity}).`);
    }

    const targetStock =
      quantity !== undefined ? Math.min(spring.capacity, Math.max(0, Number(quantity))) : spring.capacity;

    this.assertMachineOnline(spring.machine);

    // 1. Send single spiral Inventory JSON (1509 / 1053) and wait for board INV_ACK BEFORE updating DB stock
    const ackPromise = waitForMachineAck(spring.machine.machine_id, 'INV_ACK', 12000);
    await publishInventoryRefill(spring.machine.id, spring.machine.machine_id, spring.machine.vendor_id, [
      { spring_number: spring.spring_number, current_stock: targetStock },
    ]);
    const ack = await ackPromise;

    if (!ack.ok) {
      throw new Error(
        `Board Inventory ACK not received for Refill on spiral #${spring.spring_number} (${ack.status || 'NO_ACK'}). Stock was not updated.`
      );
    }

    // 2. Update DB stock ONLY after board ACK confirmed
    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: {
        current_stock: targetStock,
        status: targetStock > 0 ? 'READY' : 'EMPTY',
      },
      include: { product: true },
    });

    await syncLowStockAlertForSpring({
      machineDbId: spring.machine.id,
      machineId: spring.machine.machine_id,
      machineName: spring.machine.machine_name,
      vendorId: spring.machine.vendor_id,
      spring: updated,
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_REFILLED,
      entity: 'INVENTORY',
      entity_id: spring.machine_id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { springId, newStock: targetStock },
    });

    if (updaterId) {
      await auditService.recordHistory({
        entity_type: 'MACHINE_SPRING',
        entity_id: spring.id,
        action: 'INVENTORY_REFILLED',
        new_data: {
          spring_number: spring.spring_number,
          new_stock: targetStock,
        },
        changed_by: updaterId,
        message: `Spiral coil #${spring.spring_number} refilled to ${targetStock} for machine ${spring.machine.machine_id}`,
      });
    }

    return updated;
  }

  async refillAllMachineSprings(
    machineId: number,
    items?: Array<{ spring_id?: number; spring_number?: number; current_stock: number }>,
    updaterId?: number
  ) {
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      include: {
        config: { select: { heartbeat_time: true } },
        springs: { where: { spring_number: { gte: 1 } }, orderBy: { spring_number: 'asc' } },
      },
    });

    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(machine, updaterId);
    }

    const enabledSprings = machine.springs.filter((s) => s.is_enabled && Boolean(s.product_id));
    if (enabledSprings.length === 0) {
      throw new Error('No configured & enabled spirals available to refill.');
    }

    const stockBySpringId = new Map<number, number>();
    const stockBySpringNo = new Map<number, number>();
    if (Array.isArray(items)) {
      for (const item of items) {
        if (item.spring_id !== undefined) {
          stockBySpringId.set(Number(item.spring_id), Number(item.current_stock));
        }
        if (item.spring_number !== undefined) {
          stockBySpringNo.set(Number(item.spring_number), Number(item.current_stock));
        }
      }
    }

    const targetSprings =
      Array.isArray(items) && items.length > 0
        ? enabledSprings.filter(
            (s) =>
              (stockBySpringId.has(s.id) || stockBySpringNo.has(s.spring_number)) &&
              s.current_stock < s.capacity
          )
        : enabledSprings.filter((s) => s.current_stock < s.capacity);

    if (targetSprings.length === 0) {
      throw new Error('All enabled spirals are already at full stock.');
    }

    this.assertMachineOnline(machine);

    const updates = targetSprings.map((s) => {
      const requested =
        stockBySpringId.has(s.id)
          ? stockBySpringId.get(s.id)!
          : stockBySpringNo.has(s.spring_number)
            ? stockBySpringNo.get(s.spring_number)!
            : s.capacity;
      const clampedStock = Math.min(s.capacity, Math.max(0, Math.round(requested)));
      return {
        spring: s,
        current_stock: clampedStock,
      };
    });

    // 1. Send Inventory JSON (1509 / 1053) with target spiral [spring_number, stock] tuples & await INV_ACK
    const ackPromise = waitForMachineAck(machine.machine_id, 'INV_ACK', 12000);
    await publishInventoryRefill(
      machine.id,
      machine.machine_id,
      machine.vendor_id,
      updates.map((u) => ({ spring_number: u.spring.spring_number, current_stock: u.current_stock }))
    );
    const ack = await ackPromise;

    if (!ack.ok) {
      throw new Error(
        `Board Inventory ACK not received for Refill All (${ack.status || 'NO_ACK'}). Stock was not updated.`
      );
    }

    // 2. Commit DB stock update only after board ACK confirmed
    const committedSprings = await prisma.$transaction(
      updates.map((u) =>
        prisma.machineSpring.update({
          where: { id: u.spring.id },
          data: {
            current_stock: u.current_stock,
            status: u.current_stock > 0 ? 'READY' : 'EMPTY',
          },
          include: { product: { select: { name: true } } },
        })
      )
    );

    for (const sp of committedSprings) {
      await syncLowStockAlertForSpring({
        machineDbId: machine.id,
        machineId: machine.machine_id,
        machineName: machine.machine_name,
        vendorId: machine.vendor_id,
        spring: sp,
      });
    }

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_REFILLED,
      entity: 'INVENTORY',
      entity_id: machineId,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { machineId, allRefilled: true },
    });

    if (updaterId) {
      await auditService.recordHistory({
        entity_type: 'MACHINE',
        entity_id: machineId,
        action: 'INVENTORY_REFILLED_ALL',
        new_data: {
          machine_id: machine.machine_id,
          springs_count: updates.length,
          items: updates.map((u) => ({ spring_number: u.spring.spring_number, stock: u.current_stock })),
        },
        changed_by: updaterId,
        message: `Enabled springs refilled for machine ${machine.machine_name} (${machine.machine_id})`,
      });
    }

    return { success: true, message: 'Spirals refilled after board Inventory ACK.' };
  }

  /**
   * Resets a single error spring back to Ready (102) by sending 1504 / 1022: [[springNumber, 102]].
   */
  async resetSpringError(springId: number, requesterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: { machine: { include: { config: { select: { heartbeat_time: true } } } } },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (requesterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, requesterId);
    }

    this.assertMachineOnline(spring.machine);

    await publishSingleSpringErrorReset(
      spring.machine.id,
      spring.machine.machine_id,
      spring.machine.vendor_id,
      spring.spring_number
    );

    const readyStatus = !spring.is_enabled ? 'DISABLED' : spring.current_stock > 0 ? 'READY' : 'EMPTY';

    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: { status: readyStatus },
      include: { product: true },
    });

    await prisma.machineError.updateMany({
      where: {
        machine_id: spring.machine_id,
        spring_number: spring.spring_number,
        status: 'ACTIVE',
        error_code: { not: LOW_STOCK_ERROR_CODE },
      },
      data: { status: 'RESOLVED', resolved_at: new Date(), is_read: true },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
      entity: 'MACHINE_ERROR',
      entity_id: spring.machine_id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { machineId: spring.machine.machine_id, springNumber: spring.spring_number },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: spring.machine_id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE_SPRING',
      entity_id: spring.id,
      action: 'SPRING_ERROR_RESET',
      new_data: { spring_number: spring.spring_number, status: readyStatus },
      changed_by: requesterId,
      message: `Reset spiral #${spring.spring_number} error on machine ${spring.machine.machine_id}`,
    });

    return updated;
  }

  /**
   * Resets all error springs on a machine back to Ready by sending 1504 / 1022: 0.
   */
  async resetAllSpringErrors(machineId: number, requesterId?: number) {
    const machine = await prisma.machine.findUnique({
      where: { id: machineId },
      include: {
        config: { select: { heartbeat_time: true } },
        springs: { where: { spring_number: { gte: 1 } }, orderBy: { spring_number: 'asc' } },
      },
    });

    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (requesterId) {
      await this.checkHierarchyAccessForMachine(machine, requesterId);
    }

    this.assertMachineOnline(machine);

    await publishResetAllSpringErrors(machine.id, machine.machine_id, machine.vendor_id);

    await prisma.$transaction(
      machine.springs.map((s) =>
        prisma.machineSpring.update({
          where: { id: s.id },
          data: { status: !s.is_enabled ? 'DISABLED' : s.current_stock > 0 ? 'READY' : 'EMPTY' },
        })
      )
    );

    const resolvedResult = await prisma.machineError.updateMany({
      where: {
        machine_id: machine.id,
        status: 'ACTIVE',
        error_code: { not: LOW_STOCK_ERROR_CODE },
      },
      data: { status: 'RESOLVED', resolved_at: new Date(), is_read: true },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
      entity: 'MACHINE_ERROR',
      entity_id: machine.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { machineId: machine.machine_id, allSpringsReset: true, resolvedCount: resolvedResult.count },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: machine.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { machineId: machine.machine_id, allSpringsReset: true },
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE',
      entity_id: machine.id,
      action: 'ALL_SPRING_ERRORS_RESET',
      new_data: { machine_id: machine.machine_id, resolved_errors: resolvedResult.count },
      changed_by: requesterId,
      message: `Reset all spiral errors (1022: 0) on machine ${machine.machine_name} (${machine.machine_id})`,
    });

    return { success: true, message: 'All spiral errors reset to ready.' };
  }
}

export const inventoryService = InventoryService.getInstance();
