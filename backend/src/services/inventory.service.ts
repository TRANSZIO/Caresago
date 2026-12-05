import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { mqttService } from '../mqtt/mqttClient';
import { isMachineHeartbeatOnline, getHeartbeatTimeoutMs } from '../utils/heartbeat';
import {
  publishConfigModel4_Springs,
  publishSingleSpringConfig,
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
      select: { id: true, assigned_user_id: true, created_by: true, deleted_at: true },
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
    const itemNumber = Math.max(1, Number(params.item_number ?? springNumber));
    const price = Math.max(0, Number(params.price ?? 5));
    const isEnabled = params.is_enabled ?? true;

    // 1. Send single spiral JSON to board and wait for ACK before inserting into DB
    await this.sendSingleSpringAndAwaitAck(
      machine,
      {
        spring_number: springNumber,
        is_enabled: isEnabled,
        current_stock: currentStock,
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
        product_id: params.product_id ?? null,
        status: currentStock > 0 ? 'READY' : 'EMPTY',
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
      include: { machine: { include: { config: { select: { heartbeat_time: true } } } } },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, updaterId);
    }

    const targetSpringNumber = params.spring_number !== undefined
      ? Number(params.spring_number)
      : spring.spring_number;

    if (!Number.isInteger(targetSpringNumber) || targetSpringNumber < 1) {
      throw new Error('Spiral number must always be an integer starting from 1.');
    }

    if (targetSpringNumber !== spring.spring_number) {
      const conflict = await prisma.machineSpring.findFirst({
        where: {
          machine_id: spring.machine_id,
          spring_number: targetSpringNumber,
          id: { not: springId },
        },
      });
      if (conflict) {
        throw new Error(`Spiral #${targetSpringNumber} already exists on this machine.`);
      }
    }

    const targetCapacity = params.capacity !== undefined ? Math.max(1, Number(params.capacity)) : spring.capacity;
    const targetStock = params.current_stock !== undefined
      ? Math.min(targetCapacity, Math.max(0, Number(params.current_stock)))
      : Math.min(targetCapacity, spring.current_stock);
    const targetLowStock = params.low_stock !== undefined ? Math.max(0, Number(params.low_stock)) : spring.low_stock;
    const targetEnabled = params.is_enabled !== undefined ? Boolean(params.is_enabled) : spring.is_enabled;
    const targetItemNumber = params.item_number !== undefined ? Math.max(1, Number(params.item_number)) : spring.item_number;
    const targetPrice = params.price !== undefined ? Math.max(0, Number(params.price)) : Number(spring.price);

    // 1. Send ONLY this single updated spiral JSON and verify board ACK BEFORE saving DB changes
    await this.sendSingleSpringAndAwaitAck(
      spring.machine,
      {
        spring_number: targetSpringNumber,
        is_enabled: targetEnabled,
        current_stock: targetStock,
        item_number: targetItemNumber,
        price: targetPrice,
      },
      'Save Spiral Config'
    );

    // 2. Persist changes only after ACK confirmed
    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: {
        spring_number: targetSpringNumber,
        is_enabled: targetEnabled,
        capacity: targetCapacity,
        current_stock: targetStock,
        low_stock: targetLowStock,
        item_number: targetItemNumber,
        price: targetPrice,
        product_id: params.product_id !== undefined ? params.product_id : spring.product_id,
        status: params.status || (targetStock > 0 ? 'READY' : 'EMPTY'),
      },
      include: { product: true },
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
        current_stock: 0,
        item_number: spring.item_number,
        price: Number(spring.price),
      },
      'Delete Spiral'
    );

    // 2. Delete from DB after ACK
    await prisma.machineSpring.delete({ where: { id: springId } });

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

    const targetStock = quantity !== undefined ? Math.min(spring.capacity, Math.max(0, quantity)) : spring.capacity;

    // 1. Send single spiral refill JSON and wait for board ACK BEFORE updating DB stock
    await this.sendSingleSpringAndAwaitAck(
      spring.machine,
      {
        spring_number: spring.spring_number,
        is_enabled: spring.is_enabled,
        current_stock: targetStock,
        item_number: spring.item_number,
        price: Number(spring.price),
      },
      'Refill Spiral'
    );

    // 2. Update DB stock ONLY after board ACK confirmed
    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: {
        current_stock: targetStock,
        status: targetStock > 0 ? 'READY' : 'EMPTY',
      },
      include: { product: true },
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

  async refillAllMachineSprings(machineId: number, updaterId?: number) {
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

    this.assertMachineOnline(machine);

    const refilledPayload: SingleSpringMqttPayload[] = machine.springs.map((s) => ({
      spring_number: s.spring_number,
      is_enabled: s.is_enabled,
      current_stock: s.capacity,
      item_number: s.item_number,
      price: Number(s.price),
    }));

    // 1. Send all springs refill JSON to board and verify ACK BEFORE updating stock in DB
    const ackPromise = waitForMachineAck(machine.machine_id, 'CONFIG_ACK', 12000);
    await publishConfigModel4_Springs(machine.id, machine.machine_id, machine.vendor_id, refilledPayload);
    const ack = await ackPromise;

    if (!ack.ok) {
      throw new Error(
        `Board ACK not received for Refill All (${ack.status || 'NO_ACK'}). Stock was not updated.`
      );
    }

    // 2. Commit DB stock update only after board ACK confirmed
    await prisma.$transaction(
      machine.springs.map((spring) =>
        prisma.machineSpring.update({
          where: { id: spring.id },
          data: { current_stock: spring.capacity, status: spring.capacity > 0 ? 'READY' : 'EMPTY' },
        })
      )
    );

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
        new_data: { machine_id: machine.machine_id, springs_count: machine.springs.length },
        changed_by: updaterId,
        message: `All springs refilled for machine ${machine.machine_name} (${machine.machine_id})`,
      });
    }

    return { success: true, message: 'All machine springs refilled to maximum capacity.' };
  }
}

export const inventoryService = InventoryService.getInstance();
