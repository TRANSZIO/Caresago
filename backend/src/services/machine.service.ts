import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { publishMachineConfiguration, publishDispenseCommand, publishStaticQrToMachine } from '../mqtt/mqttHandlers';
import { authorizationService } from './authorization.service';
import { auditService } from './audit.service';

export interface CreateMachineParams {
  machine_id: string;
  vendor_id?: string;
  machine_name: string;
  machine_type?: string;
  model_type?: string;
  location?: string;
  description?: string;
  image_url?: string;
  assigned_user_id?: number;
  product_mode?: 'SINGLE' | 'MULTI';
  spring_count?: number;
}

export interface UpdateMachineParams {
  machine_name?: string;
  machine_type?: string;
  model_type?: string;
  location?: string;
  description?: string;
  image_url?: string;
  status?: string;
  assigned_user_id?: number;
}

export interface UpdateMachineConfigParams {
  product_mode?: 'SINGLE' | 'MULTI';
  item_vend_select?: number;
  spring_support?: number;
  quantity_max?: number;
  auto_vend?: boolean;
  drop_sensor?: boolean;
  stock_visible?: boolean;
  stock_check?: boolean;
  error_auto?: boolean;
  error_timeout?: number;
  payment_options?: {
    free_vend?: boolean;
    upi?: boolean;
    coin?: boolean;
    cash?: boolean;
    rfid?: boolean;
    upi_category?: number;
    qr_format?: 'STRING' | 'ARRAY';
  };
}

export class MachineService {
  private static instance: MachineService;

  static getInstance(): MachineService {
    if (!MachineService.instance) {
      MachineService.instance = new MachineService();
    }
    return MachineService.instance;
  }

  /**
   * Lists machines with organizational hierarchy & scoping enforcement
   */
  async listMachines(params: {
    requestingUserId: number;
    isSuperAdmin: boolean;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      deleted_at: null,
    };

    // Scoping: If not Super Admin, user only sees machines assigned to themselves or their subordinates
    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      where.OR = [
        { assigned_user_id: { in: subordinateIds } },
        { created_by: { in: subordinateIds } },
      ];
    }

    if (params.search) {
      where.OR = [
        ...(where.OR ? (where.OR as unknown[]) : []),
        { machine_id: { contains: params.search } },
        { machine_name: { contains: params.search } },
        { location: { contains: params.search } },
      ];
    }

    if (params.status) {
      where.status = params.status;
    }

    const [items, total] = await Promise.all([
      prisma.machine.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          assigned_user: {
            select: { id: true, username: true, full_name: true, employee_id: true, email: true },
          },
          config: true,
          _count: { select: { springs: true, transactions: true, errors: true } },
        },
      }),
      prisma.machine.count({ where }),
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

  /**
   * Retrieves single machine by ID with full details (springs, config, errors)
   */
  async getMachineById(id: number, requestingUserId: number, isSuperAdmin: boolean) {
    const machine = await prisma.machine.findUnique({
      where: { id },
      include: {
        assigned_user: {
          select: { id: true, username: true, full_name: true, employee_id: true, email: true },
        },
        config: true,
        springs: {
          orderBy: { spring_number: 'asc' },
          include: { product: true },
        },
        errors: {
          where: { status: 'ACTIVE' },
          orderBy: { created_at: 'desc' },
          take: 5,
        },
        heartbeats: true,
      },
    });

    if (!machine || machine.deleted_at) {
      throw new Error('Machine not found');
    }

    // Permission check
    if (!isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(requestingUserId);
      const hasAccess =
        (machine.assigned_user_id && subordinateIds.includes(machine.assigned_user_id)) ||
        (machine.created_by && subordinateIds.includes(machine.created_by));

      if (!hasAccess) {
        throw new Error('Access denied: You are not authorized to view this machine.');
      }
    }

    return machine;
  }

  /**
   * Creates new machine, default config, and spring coils
   */
  async createMachine(params: CreateMachineParams, creatorId: number) {
    const existing = await prisma.machine.findUnique({
      where: { machine_id: params.machine_id },
    });

    if (existing) {
      throw new Error(`Machine with ID '${params.machine_id}' already exists.`);
    }

    const springCount = params.spring_count || 4;
    const productMode = params.product_mode || 'MULTI';

    const machine = await prisma.machine.create({
      data: {
        machine_id: params.machine_id,
        vendor_id: params.vendor_id || 'TRANSZIO2025',
        machine_name: params.machine_name,
        machine_type: params.machine_type || 'VNDUPI',
        model_type: params.model_type || 'rental',
        location: params.location,
        description: params.description,
        image_url: params.image_url,
        assigned_user_id: params.assigned_user_id || creatorId,
        created_by: creatorId,
        status: 'ACTIVE',
      },
    });

    // Create default hardware configuration
    await prisma.machineConfig.create({
      data: {
        machine_id: machine.id,
        vendor_id: machine.vendor_id,
        product_mode: productMode,
        spring_support: springCount,
        quantity_max: 60,
        auto_vend: true,
        drop_sensor: true,
        stock_visible: true,
        stock_check: true,
        error_auto: true,
        error_timeout: 1,
        admin_flag: 200,
        user_flag: 200,
        payment_options: {
          free_vend: false,
          upi: true,
          coin: false,
          cash: false,
          rfid: false,
          upi_category: 155,
        },
      },
    });

    // Provision physical spring coils (Inventory slots)
    const springsData = [];
    for (let i = 1; i <= springCount; i++) {
      springsData.push({
        machine_id: machine.id,
        spring_number: i,
        capacity: 10,
        current_stock: 10,
        item_number: i,
        price: 5.0,
        status: 'READY',
      });
    }

    await prisma.machineSpring.createMany({ data: springsData });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_CREATED,
      entity: 'MACHINE',
      entity_id: machine.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: machine,
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE',
      entity_id: machine.id,
      action: 'MACHINE_CREATED',
      new_data: { machine_id: machine.machine_id, machine_name: machine.machine_name, location: machine.location },
      changed_by: creatorId,
      message: `Machine '${machine.machine_name}' (${machine.machine_id}) created`,
    });

    return machine;
  }

  /**
   * Updates machine details
   */
  async updateMachine(id: number, params: UpdateMachineParams, updaterId: number) {
    const machine = await prisma.machine.findUnique({ where: { id } });
    if (!machine || machine.deleted_at) {
      throw new Error('Machine not found');
    }

    const updated = await prisma.machine.update({
      where: { id },
      data: {
        ...params,
        updated_by: updaterId,
      },
      include: { config: true, springs: true },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_UPDATED,
      entity: 'MACHINE',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE',
      entity_id: id,
      action: 'MACHINE_UPDATED',
      old_data: { machine_name: machine.machine_name, status: machine.status, location: machine.location },
      new_data: params,
      changed_by: updaterId,
      message: `Machine '${machine.machine_name}' (${machine.machine_id}) updated`,
    });

    return updated;
  }

  /**
   * Soft deletes machine
   */
  async deleteMachine(id: number, deleterId: number) {
    const machine = await prisma.machine.findUnique({ where: { id } });
    if (!machine) throw new Error('Machine not found');

    await prisma.machine.update({
      where: { id },
      data: { deleted_at: new Date(), updated_by: deleterId, status: 'INACTIVE' },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_DELETED,
      entity: 'MACHINE',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { id },
    });

    await auditService.recordHistory({
      entity_type: 'MACHINE',
      entity_id: id,
      action: 'MACHINE_DELETED',
      old_data: { machine_id: machine.machine_id, machine_name: machine.machine_name },
      changed_by: deleterId,
      message: `Machine '${machine.machine_name}' (${machine.machine_id}) deleted`,
    });

    return { success: true, message: 'Machine deleted successfully' };
  }

  /**
   * Pushes remote configuration to the vending machine over MQTT
   */
  async syncConfigurationOverMqtt(machineDbId: number) {
    const machine = await prisma.machine.findUnique({ where: { id: machineDbId } });
    if (!machine) throw new Error('Machine not found');

    await publishMachineConfiguration(machine.id, machine.machine_id, machine.vendor_id);
    return { success: true, message: `Configuration published to machine ${machine.machine_id}` };
  }

  /**
   * Updates machine hardware configuration and syncs to MQTT
   */
  async updateMachineConfig(id: number, params: UpdateMachineConfigParams, updaterId: number) {
    const machine = await prisma.machine.findUnique({
      where: { id },
      include: { config: true },
    });
    if (!machine || machine.deleted_at) {
      throw new Error('Machine not found');
    }

    const existingConfig = machine.config;
    const paymentOptionsMerged = {
      ...(existingConfig?.payment_options as Record<string, unknown> || {}),
      ...(params.payment_options || {}),
    };

    let updatedConfig;
    if (existingConfig) {
      updatedConfig = await prisma.machineConfig.update({
        where: { machine_id: id },
        data: {
          product_mode: params.product_mode ?? existingConfig.product_mode,
          item_vend_select: params.item_vend_select ?? existingConfig.item_vend_select,
          spring_support: params.spring_support ?? existingConfig.spring_support,
          quantity_max: params.quantity_max ?? existingConfig.quantity_max,
          auto_vend: params.auto_vend ?? existingConfig.auto_vend,
          drop_sensor: params.drop_sensor ?? existingConfig.drop_sensor,
          stock_visible: params.stock_visible ?? existingConfig.stock_visible,
          stock_check: params.stock_check ?? existingConfig.stock_check,
          error_auto: params.error_auto ?? existingConfig.error_auto,
          error_timeout: params.error_timeout ?? existingConfig.error_timeout,
          payment_options: paymentOptionsMerged,
        },
      });
    } else {
      updatedConfig = await prisma.machineConfig.create({
        data: {
          machine_id: id,
          vendor_id: machine.vendor_id,
          product_mode: params.product_mode || 'MULTI',
          item_vend_select: params.item_vend_select || 1,
          spring_support: params.spring_support || 4,
          quantity_max: params.quantity_max || 60,
          auto_vend: params.auto_vend ?? true,
          drop_sensor: params.drop_sensor ?? true,
          stock_visible: params.stock_visible ?? true,
          stock_check: params.stock_check ?? true,
          error_auto: params.error_auto ?? true,
          error_timeout: params.error_timeout ?? 1,
          payment_options: paymentOptionsMerged,
        },
      });
    }

    // Auto-sync configuration to hardware over MQTT
    await publishMachineConfiguration(machine.id, machine.machine_id, machine.vendor_id);

    await auditService.recordHistory({
      entity_type: 'MACHINE_CONFIG',
      entity_id: machine.id,
      action: 'MACHINE_CONFIG_UPDATED',
      old_data: existingConfig,
      new_data: updatedConfig,
      changed_by: updaterId,
      message: `Hardware configuration updated for machine '${machine.machine_name}' (${machine.machine_id})`,
    });

    return updatedConfig;
  }

  /**
   * Triggers test vend / remote dispense command over MQTT
   */
  async triggerTestVend(machineDbId: number, springNumber: number = 1, amount: number = 5) {
    const machine = await prisma.machine.findUnique({ where: { id: machineDbId } });
    if (!machine) throw new Error('Machine not found');

    const txnId = `TEST${Date.now()}`;
    await prisma.machineTransaction.create({
      data: {
        transaction_id: txnId,
        machine_id: machine.id,
        vendor_id: machine.vendor_id,
        payment_type: 'FREE',
        payment_category: 153, // free / test
        amount: amount,
        spring_number: springNumber,
        status: 'PENDING',
      },
    });

    await publishDispenseCommand(machine.machine_id, machine.vendor_id, txnId, amount);

    return {
      success: true,
      transaction_id: txnId,
      message: `Dispense command dispatched for machine ${machine.machine_id}`,
    };
  }

  /**
   * Pushes static QR update to hardware and updates verified qr_data in DB
   */
  async updateStaticQr(machineDbId: number) {
    const machine = await prisma.machine.findUnique({ where: { id: machineDbId } });
    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    const result = await publishStaticQrToMachine(machine.id, machine.machine_id, machine.vendor_id);
    return {
      success: true,
      ...result,
      message: `Static QR pushed to machine ${machine.machine_id} and verified in database.`,
    };
  }
}

export const machineService = MachineService.getInstance();
