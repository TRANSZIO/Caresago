import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import {
  publishMachineConfiguration,
  publishDispenseCommand,
  publishStaticQrToMachine,
  publishConfigModel1_Flags,
  publishConfigModel2_General,
  publishConfigModel3_Payment,
  publishConfigModel4_Springs,
} from '../mqtt/mqttHandlers';
import { authorizationService } from './authorization.service';
import { auditService } from './audit.service';
import { isMachineHeartbeatOnline } from '../utils/heartbeat';

export interface CreateMachineParams {
  machine_id: string;
  vendor_id?: string;
  machine_name: string;
  machine_type?: string;
  model_type?: string;
  location?: string;
  description?: string;
  connectivity?: string;
  image_url?: string;
  assigned_user_id?: number;
  product_mode?: 'SINGLE' | 'MULTI';
  spring_count?: number;
  spring_support?: number;
  item_vend_select?: number;
  quantity_max?: number;
  auto_vend?: boolean;
  motor_feedback?: boolean;
  drop_sensor?: boolean;
  stock_visible?: boolean;
  stock_check?: boolean;
  error_auto?: boolean;
  error_timeout?: number;
  heartbeat_time?: number;
  admin_flag?: number;
  user_flag?: number;
  payment_options?: UpdateMachineConfigParams['payment_options'];
}

export interface UpdateMachineParams {
  machine_name?: string;
  machine_type?: string;
  model_type?: string;
  location?: string | null;
  description?: string | null;
  connectivity?: string;
  image_url?: string | null;
  status?: string;
  assigned_user_id?: number | null;
}

export interface UpdateMachineConfigParams {
  product_mode?: 'SINGLE' | 'MULTI';
  item_vend_select?: number;
  spring_support?: number;
  quantity_max?: number;
  auto_vend?: boolean;
  motor_feedback?: boolean;
  drop_sensor?: boolean;
  stock_visible?: boolean;
  stock_check?: boolean;
  error_auto?: boolean;
  error_timeout?: number;
  heartbeat_time?: number;
  admin_flag?: number;
  user_flag?: number;
  model_type?: 'MODEL_1' | 'MODEL_2' | 'MODEL_3' | 'MODEL_4' | 'FULL';
  payment_options?: {
    payment_type?: string;
    free_vend?: boolean;
    upi?: boolean;
    coin?: boolean;
    cash?: boolean;
    rfid?: boolean;
    upi_category?: number;
    qr_format?: 'STRING' | 'ARRAY';
    payment_detail_id?: number | null;
    static_qr_url?: string | null;
    qr_code_id?: string | null;
    store_id?: string | null;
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
   * Validates whether a user has permission to manage a machine based on hierarchy (creator / assigned user lineage)
   */
  async checkMachineHierarchyAccess(
    machine: { assigned_user_id: number | null; created_by: number | null },
    userId: number
  ): Promise<boolean> {
    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(userId);
    if (isSuperAdmin) return true;

    const subordinateIds = await authorizationService.getSubordinateUserIds(userId);
    const isAssignedUser = machine.assigned_user_id === userId;
    const hasAccess =
      machine.assigned_user_id !== null
        ? subordinateIds.includes(machine.assigned_user_id)
        : machine.created_by !== null && subordinateIds.includes(machine.created_by);

    if (!hasAccess && !isAssignedUser) {
      throw new Error('Access denied: You do not have permission to manage this machine within your hierarchy.');
    }
    return true;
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
    connection?: string;
    productMode?: string;
    paymentType?: string;
    connectivity?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const andConditions: Record<string, unknown>[] = [{ deleted_at: null }];

    // Scoping: If not Super Admin, user sees machines assigned within their hierarchy,
    // or unassigned machines created within their hierarchy.
    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      andConditions.push({
        OR: [
          { assigned_user_id: { in: subordinateIds } },
          {
            AND: [
              { assigned_user_id: null },
              { created_by: { in: subordinateIds } },
            ],
          },
        ],
      });
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      andConditions.push({
        OR: [
          { machine_id: { contains: q } },
          { machine_name: { contains: q } },
          { location: { contains: q } },
          { vendor_id: { contains: q } },
          { assigned_user: { username: { contains: q } } },
          { assigned_user: { full_name: { contains: q } } },
        ],
      });
    }

    const normStatus = params.status ? params.status.trim().toUpperCase() : '';
    const normConnection = params.connection ? params.connection.trim().toUpperCase() : '';
    const normProductMode = params.productMode ? params.productMode.trim().toUpperCase() : '';
    const normPaymentType = params.paymentType ? params.paymentType.trim().toUpperCase() : '';
    const normConnectivity = params.connectivity ? params.connectivity.trim().toUpperCase() : '';

    // 1. Active / Inactive filter (separate from live Online / Offline heartbeat connection)
    if (normStatus === 'ACTIVE') {
      andConditions.push({ status: { notIn: ['INACTIVE', 'DISABLED'] } });
    } else if (normStatus === 'INACTIVE') {
      andConditions.push({ status: { in: ['INACTIVE', 'DISABLED'] } });
    } else if (normStatus && normStatus !== 'ONLINE' && normStatus !== 'OFFLINE') {
      andConditions.push({ status: normStatus });
    }

    // 2. Product Mode filter (Single vs Multiproduct)
    if (normProductMode === 'SINGLE') {
      andConditions.push({ config: { product_mode: 'SINGLE' } });
    } else if (normProductMode === 'MULTI') {
      andConditions.push({
        OR: [{ config: { product_mode: 'MULTI' } }, { config: null }],
      });
    }

    // 3. Hardware Connectivity filter (4G / BLE / WIFI / LAN)
    if (['4G', 'BLE', 'WIFI', 'LAN'].includes(normConnectivity)) {
      andConditions.push({ connectivity: normConnectivity });
    }

    // Backwards-compatible support if status=ONLINE/OFFLINE is passed, or explicit connection=ONLINE/OFFLINE
    const effectiveConnection =
      normConnection === 'ONLINE' || normConnection === 'OFFLINE'
        ? normConnection
        : normStatus === 'ONLINE' || normStatus === 'OFFLINE'
          ? normStatus
          : '';
    const isDynamicHeartbeatStatus = effectiveConnection === 'ONLINE' || effectiveConnection === 'OFFLINE';
    const isPaymentFilterActive = normPaymentType === 'FREE' || normPaymentType === 'PAYMENT';

    const where = { AND: andConditions };

    const includeClause = {
      assigned_user: {
        select: { id: true, username: true, full_name: true, employee_id: true, email: true },
      },
      config: true,
      springs: {
        where: { spring_number: { gte: 1 } },
        orderBy: { spring_number: 'asc' as const },
        select: {
          id: true,
          machine_id: true,
          spring_number: true,
          is_enabled: true,
          capacity: true,
          current_stock: true,
          low_stock: true,
          item_number: true,
          price: true,
          product_id: true,
          status: true,
        },
      },
      _count: { select: { springs: true, transactions: true, errors: true } },
    };

    if (isDynamicHeartbeatStatus || isPaymentFilterActive) {
      const nowMs = Date.now();
      const allMatched = await prisma.machine.findMany({
        where,
        orderBy: { created_at: 'desc' },
        include: includeClause,
      });

      const filtered = allMatched.filter((m) => {
        if (isDynamicHeartbeatStatus) {
          const isLive = isMachineHeartbeatOnline(m, nowMs);
          if (effectiveConnection === 'ONLINE' && !isLive) return false;
          if (effectiveConnection === 'OFFLINE' && isLive) return false;
        }
        if (isPaymentFilterActive) {
          const po = (m.config?.payment_options as Record<string, unknown> | null) || null;
          const isFreeEnabled = po?.free_vend === true;
          if (normPaymentType === 'FREE' && !isFreeEnabled) return false;
          if (normPaymentType === 'PAYMENT' && isFreeEnabled) return false;
        }
        return true;
      });

      return {
        items: filtered.slice(skip, skip + limit),
        pagination: {
          page,
          limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / limit),
        },
      };
    }

    const [items, total] = await Promise.all([
      prisma.machine.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: includeClause,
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
          where: { spring_number: { gte: 1 } },
          orderBy: { spring_number: 'asc' },
          include: { product: true },
        },
        errors: {
          where: { status: 'ACTIVE' },
          orderBy: { created_at: 'desc' },
          take: 60,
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

    const springCount = Math.min(
      60,
      Math.max(1, Number(params.spring_support ?? params.spring_count) || 4)
    );
    const productMode = params.product_mode || 'MULTI';
    const itemVendSelect = Math.min(60, Math.max(1, Number(params.item_vend_select) || 1));
    const quantityMax = Math.min(60, Math.max(1, Number(params.quantity_max) || 60));
    const errorTimeout = Math.min(60, Math.max(1, Number(params.error_timeout) || 1));
    const heartbeatTime = Math.min(3600, Math.max(5, Number(params.heartbeat_time) || 60));

    const creator = await prisma.user.findUnique({
      where: { id: creatorId },
      select: { employee_id: true },
    });
    const resolvedVendorId =
      params.vendor_id?.trim() || creator?.employee_id?.trim() || 'TRANSZIO2025';

    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(creatorId);
    const hasConfigPerm = await authorizationService.hasPermission(creatorId, 'MACHINE_CONFIG');
    const resolvedAssignedUserId = params.assigned_user_id || creatorId;
    const canSetAdminFlag = isSuperAdmin || hasConfigPerm;
    const canSetUserFlag = isSuperAdmin || hasConfigPerm || resolvedAssignedUserId === creatorId;

    const adminFlag = canSetAdminFlag && params.admin_flag !== undefined ? Number(params.admin_flag) : 200;
    const userFlag = canSetUserFlag && params.user_flag !== undefined ? Number(params.user_flag) : 200;

    const incomingPay = params.payment_options || {};
    const hasAnyPayFlag = Boolean(
      incomingPay.free_vend || incomingPay.upi || incomingPay.coin || incomingPay.cash || incomingPay.rfid
    );
    const isFreeVend = Boolean(incomingPay.free_vend);
    const isUpi = isFreeVend ? false : hasAnyPayFlag ? Boolean(incomingPay.upi) : true;
    const isCoin = isFreeVend ? false : Boolean(incomingPay.coin);
    const isCash = isFreeVend ? false : Boolean(incomingPay.cash);
    const isRfid = isFreeVend ? false : Boolean(incomingPay.rfid);
    const upiCategory = isUpi ? Number(incomingPay.upi_category) || 155 : 155;
    const qrFormat: 'STRING' | 'ARRAY' = upiCategory === 157 || upiCategory === 158 ? 'STRING' : 'ARRAY';
    const paymentNames = [
      ...(isFreeVend ? ['Free Vend'] : []),
      ...(isUpi ? ['UPI'] : []),
      ...(isCoin ? ['Coin'] : []),
      ...(isCash ? ['Cash'] : []),
      ...(isRfid ? ['RFID'] : []),
    ];

    const resolvedPaymentOptions = {
      payment_type: incomingPay.payment_type || (paymentNames.length > 0 ? paymentNames.join('+') : 'UPI'),
      free_vend: isFreeVend,
      upi: isUpi,
      coin: isCoin,
      cash: isCash,
      rfid: isRfid,
      upi_category: upiCategory,
      qr_format: qrFormat,
      payment_detail_id:
        isUpi && incomingPay.payment_detail_id ? Number(incomingPay.payment_detail_id) : null,
      static_qr_url: isUpi ? incomingPay.static_qr_url?.trim() || null : null,
      qr_code_id: isUpi ? incomingPay.qr_code_id?.trim() || null : null,
      store_id: isUpi ? incomingPay.store_id?.trim() || null : null,
    };

    const allowedConnectivity = ['4G', 'BLE', 'WIFI', 'LAN'];
    const rawConnectivity = params.connectivity ? params.connectivity.trim().toUpperCase() : 'WIFI';
    const resolvedConnectivity = allowedConnectivity.includes(rawConnectivity) ? rawConnectivity : 'WIFI';

    const machine = await prisma.machine.create({
      data: {
        machine_id: params.machine_id,
        vendor_id: resolvedVendorId,
        machine_name: params.machine_name,
        machine_type: params.machine_type?.trim() || 'VNDUPI',
        model_type: params.model_type || 'rental',
        location: params.location,
        description: params.description,
        connectivity: resolvedConnectivity,
        image_url: params.image_url,
        assigned_user_id: resolvedAssignedUserId,
        created_by: creatorId,
        qr_data: resolvedPaymentOptions.static_qr_url,
        status: 'OFFLINE',
        last_heartbeat: null,
      },
    });

    // Create default/initial hardware configuration (General Config + Payment Options + Flags)
    await prisma.machineConfig.create({
      data: {
        machine_id: machine.id,
        vendor_id: machine.vendor_id,
        product_mode: productMode,
        item_vend_select: itemVendSelect,
        spring_support: springCount,
        quantity_max: quantityMax,
        auto_vend: params.auto_vend ?? params.motor_feedback ?? true,
        motor_feedback: params.motor_feedback ?? true,
        drop_sensor: params.drop_sensor ?? true,
        stock_visible: params.stock_visible ?? true,
        stock_check: params.stock_check ?? true,
        error_auto: params.error_auto ?? true,
        error_timeout: errorTimeout,
        heartbeat_time: heartbeatTime,
        admin_flag: adminFlag,
        user_flag: userFlag,
        payment_options: resolvedPaymentOptions,
      },
    });

    // Provision physical spring coils as DISABLED until configured with a product
    const springsData = [];
    for (let i = 1; i <= springCount; i++) {
      springsData.push({
        machine_id: machine.id,
        spring_number: i,
        is_enabled: false,
        capacity: 10,
        current_stock: 0,
        item_number: i,
        price: 0.0,
        status: 'DISABLED',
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

    await this.checkMachineHierarchyAccess(machine, updaterId);

    const allowedConnectivity = ['4G', 'BLE', 'WIFI', 'LAN'];
    const nextConnectivity =
      params.connectivity !== undefined
        ? allowedConnectivity.includes(params.connectivity.trim().toUpperCase())
          ? params.connectivity.trim().toUpperCase()
          : undefined
        : undefined;

    const updateData = {
      ...(params.machine_name !== undefined ? { machine_name: params.machine_name.trim() } : {}),
      ...(params.machine_type !== undefined ? { machine_type: params.machine_type.trim() || 'VNDUPI' } : {}),
      ...(params.model_type !== undefined ? { model_type: params.model_type } : {}),
      ...(params.location !== undefined ? { location: params.location?.trim() || null } : {}),
      ...(params.description !== undefined ? { description: params.description?.trim() || null } : {}),
      ...(nextConnectivity !== undefined ? { connectivity: nextConnectivity } : {}),
      ...(params.image_url !== undefined ? { image_url: params.image_url?.trim() || null } : {}),
      ...(params.status !== undefined ? { status: params.status } : {}),
      ...(params.assigned_user_id !== undefined
        ? { assigned_user_id: params.assigned_user_id ? Number(params.assigned_user_id) : null }
        : {}),
      updated_by: updaterId,
    };

    const updated = await prisma.machine.update({
      where: { id },
      data: updateData,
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

    // When machine status changes, send Model 1 (Flags: 1050/1051)
    if (params.status) {
      const flagVal = params.status === 'ONLINE' ? 200 : 201;
      await publishConfigModel1_Flags(id, machine.machine_id, machine.vendor_id, flagVal, flagVal);
    }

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
    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    await this.checkMachineHierarchyAccess(machine, deleterId);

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
  async syncConfigurationOverMqtt(machineDbId: number, requestingUserId?: number) {
    const machine = await prisma.machine.findUnique({ where: { id: machineDbId } });
    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (requestingUserId) {
      await this.checkMachineHierarchyAccess(machine, requestingUserId);
    }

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

    await this.checkMachineHierarchyAccess(machine, updaterId);

    // Permission enforcement for Model 1 status flags:
    // Super Admin controls both flags; Assigned User controls User Status (1051);
    // Users with MACHINE_CONFIG in hierarchy control Admin Status (1050).
    const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(updaterId);
    const hasConfigPerm = await authorizationService.hasPermission(updaterId, 'MACHINE_CONFIG');
    const isAssigned = machine.assigned_user_id === updaterId;

    if (params.admin_flag !== undefined && !isSuperAdmin && !hasConfigPerm) {
      throw new Error('Permission denied: Only administrators with MACHINE_CONFIG permission can modify Admin Status flag (1050).');
    }

    if (params.user_flag !== undefined && !isSuperAdmin && !isAssigned && !hasConfigPerm) {
      throw new Error('Permission denied: You do not have permission to modify the User Status flag (1051).');
    }

    const existingConfig = machine.config;
    const rawPayMerged = {
      ...(existingConfig?.payment_options as Record<string, unknown> || {}),
      ...(params.payment_options || {}),
    } as Record<string, any>;
    const normalizedStaticUrl =
      rawPayMerged.upi && !rawPayMerged.free_vend && typeof rawPayMerged.static_qr_url === 'string'
        ? rawPayMerged.static_qr_url.trim() || null
        : rawPayMerged.upi && !rawPayMerged.free_vend
          ? (rawPayMerged.static_qr_url ?? null)
          : null;
    const paymentOptionsMerged = {
      ...rawPayMerged,
      static_qr_url: normalizedStaticUrl,
    };

    if (
      params.payment_options?.static_qr_url !== undefined ||
      params.payment_options?.free_vend === true ||
      params.payment_options?.upi === false
    ) {
      await prisma.machine.update({
        where: { id },
        data: { qr_data: normalizedStaticUrl },
      });
    }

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
          motor_feedback: params.motor_feedback ?? existingConfig.motor_feedback,
          drop_sensor: params.drop_sensor ?? existingConfig.drop_sensor,
          stock_visible: params.stock_visible ?? existingConfig.stock_visible,
          stock_check: params.stock_check ?? existingConfig.stock_check,
          error_auto: params.error_auto ?? existingConfig.error_auto,
          error_timeout: params.error_timeout ?? existingConfig.error_timeout,
          heartbeat_time: params.heartbeat_time ?? existingConfig.heartbeat_time,
          admin_flag: params.admin_flag ?? existingConfig.admin_flag,
          user_flag: params.user_flag ?? existingConfig.user_flag,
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
          motor_feedback: params.motor_feedback ?? true,
          drop_sensor: params.drop_sensor ?? true,
          stock_visible: params.stock_visible ?? true,
          stock_check: params.stock_check ?? true,
          error_auto: params.error_auto ?? true,
          error_timeout: params.error_timeout ?? 1,
          heartbeat_time: params.heartbeat_time ?? 60,
          admin_flag: params.admin_flag ?? 200,
          user_flag: params.user_flag ?? 200,
          payment_options: paymentOptionsMerged,
        },
      });
    }

    // Sync physical spring slots if spring_support count was changed in General Config
    if (params.spring_support !== undefined && params.spring_support > 0) {
      const targetSpringCount = Math.min(60, Math.max(1, Number(params.spring_support)));
      const existingSprings = await prisma.machineSpring.findMany({
        where: { machine_id: id },
        orderBy: { spring_number: 'asc' },
      });
      const existingNums = new Set(existingSprings.map((s) => s.spring_number));
      const missingSprings = [];
      for (let i = 1; i <= targetSpringCount; i++) {
        if (!existingNums.has(i)) {
          missingSprings.push({
            machine_id: id,
            spring_number: i,
            is_enabled: false,
            capacity: 10,
            current_stock: 0,
            item_number: i,
            price: 0.0,
            status: 'DISABLED',
          });
        }
      }
      if (missingSprings.length > 0) {
        await prisma.machineSpring.createMany({ data: missingSprings });
      }
      if (existingSprings.some((s) => s.spring_number > targetSpringCount)) {
        await prisma.machineSpring.deleteMany({
          where: {
            machine_id: id,
            spring_number: { gt: targetSpringCount },
          },
        });
      }
    }

    // In SINGLE product mode, sync all spirals from Spiral #1 whenever mode switches to SINGLE or new slots are added
    let singleModeSyncedSprings = false;
    if (updatedConfig.product_mode === 'SINGLE') {
      const firstSpring = await prisma.machineSpring.findFirst({
        where: { machine_id: id, spring_number: 1 },
      });
      if (firstSpring) {
        const otherSprings = await prisma.machineSpring.findMany({
          where: { machine_id: id, spring_number: { gt: 1 } },
        });
        const updatesToSync = otherSprings.filter(
          (s) =>
            (s.product_id ?? null) !== (firstSpring.product_id ?? null) ||
            (firstSpring.product_id && (s.item_number !== firstSpring.item_number || Number(s.price) !== Number(firstSpring.price)))
        );
        if (updatesToSync.length > 0) {
          await prisma.$transaction(
            updatesToSync.map((s) => {
              const nextEnabled = firstSpring.product_id ? (s.product_id ? s.is_enabled : true) : false;
              const nextStatus = !nextEnabled ? 'DISABLED' : s.current_stock > 0 ? 'READY' : 'EMPTY';
              return prisma.machineSpring.update({
                where: { id: s.id },
                data: {
                  product_id: firstSpring.product_id ?? null,
                  item_number: firstSpring.product_id ? firstSpring.item_number : s.spring_number,
                  price: firstSpring.product_id ? firstSpring.price : 0,
                  is_enabled: nextEnabled,
                  status: nextStatus,
                },
              });
            })
          );
          singleModeSyncedSprings = true;
        }
      }
    }

    // Sync to hardware over MQTT based on individual changes:
    const hasFlagsChanges = Boolean(params.admin_flag !== undefined || params.user_flag !== undefined);
    const hasPaymentChanges = Boolean(params.payment_options !== undefined);
    const hasGeneralChanges = Boolean(
      params.product_mode !== undefined ||
      params.item_vend_select !== undefined ||
      params.spring_support !== undefined ||
      params.quantity_max !== undefined ||
      params.auto_vend !== undefined ||
      params.motor_feedback !== undefined ||
      params.drop_sensor !== undefined ||
      params.stock_visible !== undefined ||
      params.stock_check !== undefined ||
      params.error_auto !== undefined ||
      params.error_timeout !== undefined ||
      params.heartbeat_time !== undefined
    );

    let updatedModelName = 'FULL';
    let updatedPayloadForLog: Record<string, unknown> = {};

    if (params.model_type === 'MODEL_1' || (hasFlagsChanges && !hasPaymentChanges && !hasGeneralChanges)) {
      // Model 1: Admin / User Flags only (1050 / 1051)
      updatedModelName = 'MODEL_1_FLAGS';
      updatedPayloadForLog = {
        admin_flag: updatedConfig.admin_flag,
        user_flag: updatedConfig.user_flag,
      };
      await publishConfigModel1_Flags(
        machine.id,
        machine.machine_id,
        machine.vendor_id,
        updatedConfig.admin_flag,
        updatedConfig.user_flag
      );
    } else if (params.model_type === 'MODEL_3' || (hasPaymentChanges && !hasGeneralChanges && !hasFlagsChanges)) {
      // Model 3: Payment Configuration only (1005) - QR code (1510) is pushed separately via Push & Verify to Board
      updatedModelName = 'MODEL_3_PAYMENT';
      updatedPayloadForLog = {
        payment_options: params.payment_options || paymentOptionsMerged,
      };
      await publishConfigModel3_Payment(machine.id, machine.machine_id, machine.vendor_id);
    } else if (params.model_type === 'MODEL_2' || (hasGeneralChanges && !hasPaymentChanges && !hasFlagsChanges)) {
      // Model 2: General Configuration only (1032)
      updatedModelName = 'MODEL_2_GENERAL';
      updatedPayloadForLog = {
        product_mode: updatedConfig.product_mode,
        item_vend_select: updatedConfig.item_vend_select,
        spring_support: updatedConfig.spring_support,
        quantity_max: updatedConfig.quantity_max,
        motor_feedback: updatedConfig.motor_feedback,
        drop_sensor: updatedConfig.drop_sensor,
        stock_visible: updatedConfig.stock_visible,
        stock_check: updatedConfig.stock_check,
        error_auto: updatedConfig.error_auto,
        error_timeout: updatedConfig.error_timeout,
        heartbeat_time: updatedConfig.heartbeat_time,
      };
      await publishConfigModel2_General(machine.id, machine.machine_id, machine.vendor_id);
      if (singleModeSyncedSprings) {
        await publishConfigModel4_Springs(machine.id, machine.machine_id, machine.vendor_id);
      }
    } else {
      // Full Configuration
      updatedModelName = 'FULL';
      updatedPayloadForLog = {
        admin_flag: updatedConfig.admin_flag,
        user_flag: updatedConfig.user_flag,
        product_mode: updatedConfig.product_mode,
        payment_options: paymentOptionsMerged,
      };
      await publishMachineConfiguration(machine.id, machine.machine_id, machine.vendor_id);
    }

    await auditService.recordHistory({
      entity_type: 'MACHINE_CONFIG',
      entity_id: machine.id,
      action: `CONFIG_UPDATED_${updatedModelName}`,
      new_data: updatedPayloadForLog,
      changed_by: updaterId,
      message: `Hardware configuration (${updatedModelName}) updated for machine '${machine.machine_name}' (${machine.machine_id})`,
    });

    return updatedConfig;
  }

  /**
   * Triggers test vend / remote dispense command over MQTT
   */
  async triggerTestVend(machineDbId: number, springNumber: number = 1, amount: number = 5, requestingUserId?: number) {
    const machine = await prisma.machine.findUnique({ where: { id: machineDbId } });
    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (requestingUserId) {
      await this.checkMachineHierarchyAccess(machine, requestingUserId);
    }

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
   * Pushes static QR update (1510) to hardware and updates verified qr_data in DB
   */
  async updateStaticQr(
    machineDbId: number,
    requestingUserId?: number,
    overrides?: {
      static_qr_url?: string;
      qr_code_id?: string;
      store_id?: string;
      upi_category?: number;
      payment_detail_id?: number | null;
    }
  ) {
    const machine = await prisma.machine.findUnique({
      where: { id: machineDbId },
      include: { config: true },
    });
    if (!machine || machine.deleted_at) throw new Error('Machine not found');

    if (requestingUserId) {
      await this.checkMachineHierarchyAccess(machine, requestingUserId);
    }

    const existingPayOpts = (machine.config?.payment_options as any) || {};
    const upiCategory = Number(overrides?.upi_category ?? existingPayOpts.upi_category ?? 155);
    const isStatic = upiCategory === 155 || upiCategory === 158;

    if (!isStatic) {
      return {
        success: false,
        qr_url: '',
        machine_id: machine.machine_id,
        message: `Machine is configured for Dynamic UPI (${upiCategory === 156 ? '156 - Dynamic Mono' : '157 - Dynamic Color'}). Static QR is only pushed when Static UPI (155 Static Mono / 158 Static Color) is enabled.`,
      };
    }

    const rawOverrideUrl =
      overrides?.static_qr_url !== undefined
        ? overrides.static_qr_url.trim()
        : String(existingPayOpts.static_qr_url || '').trim();

    if (!rawOverrideUrl) {
      throw new Error('Static QR String URL is required inside payment_options.static_qr_url before pushing QR to the machine.');
    }

    const mergedPayOpts = {
      ...existingPayOpts,
      static_qr_url: rawOverrideUrl,
      ...(overrides?.qr_code_id !== undefined ? { qr_code_id: overrides.qr_code_id.trim() || null } : {}),
      ...(overrides?.store_id !== undefined ? { store_id: overrides.store_id.trim() || null } : {}),
    };

    if (machine.config) {
      await prisma.machineConfig.update({
        where: { machine_id: machineDbId },
        data: { payment_options: mergedPayOpts },
      });
    }

    const result = await publishStaticQrToMachine(machine.id, machine.machine_id, machine.vendor_id, upiCategory);
    return {
      success: true,
      ...result,
      message: `Static QR pushed to machine ${machine.machine_id} and verified in database.`,
    };
  }
}

export const machineService = MachineService.getInstance();
