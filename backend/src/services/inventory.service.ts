import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { publishMachineConfiguration } from '../mqtt/mqttHandlers';
import { auditService } from './audit.service';
import { authorizationService } from './authorization.service';

export interface UpdateSpringParams {
  is_enabled?: boolean;
  capacity?: number;
  current_stock?: number;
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
      where: { machine_id: machineId },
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

  async updateSpring(springId: number, params: UpdateSpringParams, updaterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: { machine: true },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, updaterId);
    }

    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: {
        is_enabled: params.is_enabled,
        capacity: params.capacity,
        current_stock: params.current_stock,
        item_number: params.item_number,
        price: params.price,
        product_id: params.product_id,
        status: params.status || (params.current_stock && params.current_stock > 0 ? 'READY' : 'EMPTY'),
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

    // Sync to hardware board (Model 4: Springs / Inventory Config)
    await publishMachineConfiguration(spring.machine.id, spring.machine.machine_id, spring.machine.vendor_id, 'MODEL_4');

    await auditService.recordHistory({
      entity_type: 'MACHINE_SPRING',
      entity_id: spring.id,
      action: 'CONFIG_UPDATED_MODEL_4_SPRINGS',
      new_data: {
        spring_number: spring.spring_number,
        price: updated.price,
        capacity: updated.capacity,
        current_stock: updated.current_stock,
        item_number: updated.item_number,
        is_enabled: updated.is_enabled,
      },
      changed_by: updaterId,
      message: `Spiral coil #${spring.spring_number} updated for machine ${spring.machine.machine_id}`,
    });

    return updated;
  }

  async refillSpring(springId: number, quantity?: number, updaterId?: number) {
    const spring = await prisma.machineSpring.findUnique({
      where: { id: springId },
      include: { machine: true },
    });

    if (!spring || spring.machine.deleted_at) throw new Error('Spring not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(spring.machine, updaterId);
    }

    const targetStock = quantity !== undefined ? Math.min(spring.capacity, quantity) : spring.capacity;

    const updated = await prisma.machineSpring.update({
      where: { id: springId },
      data: {
        current_stock: targetStock,
        status: 'READY',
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

    await publishMachineConfiguration(spring.machine.id, spring.machine.machine_id, spring.machine.vendor_id, 'MODEL_4');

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
      include: { springs: true },
    });

    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (updaterId) {
      await this.checkHierarchyAccessForMachine(machine, updaterId);
    }

    for (const spring of machine.springs) {
      await prisma.machineSpring.update({
        where: { id: spring.id },
        data: { current_stock: spring.capacity, status: 'READY' },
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

    await publishMachineConfiguration(machine.id, machine.machine_id, machine.vendor_id, 'MODEL_4');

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
