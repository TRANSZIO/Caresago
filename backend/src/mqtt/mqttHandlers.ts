import QRCode from 'qrcode';
import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { mqttService } from './mqttClient';
import { refundService } from '../services/refund.service';
import { isMachineHeartbeatOnline, getHeartbeatTimeoutMs } from '../utils/heartbeat';
import {
  parseAndNormalizePacket,
  decodePacketRecursively,
  getErrorDescription,
  getPaymentCategoryName,
} from './protocolDecoder';

export interface VendingPacket {
  vendor_id?: string;
  vend_id?: string;
  machine_id?: string;
  machineId?: string;
  machine_type?: string;
  topic_id?: string | number;
  machsts?: string | number;
  [key: string]: unknown;
}

export type MachineAckType = 'CONFIG_ACK' | 'INV_ACK';

interface PendingAckWaiter {
  resolve: (result: { ok: boolean; status?: unknown }) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pendingAckWaiters = new Map<string, PendingAckWaiter>();

/**
 * Registers a promise waiting for the hardware board's MQTT ACK (e.g. 1503: 100).
 * Always call BEFORE publishing the command to avoid ACK race conditions.
 */
export function waitForMachineAck(
  machineId: string,
  ackType: MachineAckType = 'CONFIG_ACK',
  timeoutMs = 12000
): Promise<{ ok: boolean; status?: unknown }> {
  const key = `${machineId}:${ackType}`;
  const existing = pendingAckWaiters.get(key);
  if (existing) {
    clearTimeout(existing.timer);
    existing.resolve({ ok: false, status: 'SUPERSEDED' });
    pendingAckWaiters.delete(key);
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingAckWaiters.delete(key);
      resolve({ ok: false, status: 'TIMEOUT' });
    }, timeoutMs);

    pendingAckWaiters.set(key, { resolve, timer });
  });
}

export function resolveMachineAck(
  machineId: string,
  ackType: MachineAckType,
  ok: boolean,
  status?: unknown
) {
  const key = `${machineId}:${ackType}`;
  const waiter = pendingAckWaiters.get(key);
  if (waiter) {
    clearTimeout(waiter.timer);
    pendingAckWaiters.delete(key);
    waiter.resolve({ ok, status });
  }
}

/**
 * Handles all incoming MQTT packets from caresago/vmcpub/+
 * Normalizes numeric protocol tags into human-readable text.
 */
export async function handleIncomingPacket(topic: string, rawPayload: string) {
  console.log(`\n[${new Date().toISOString()}] 📥 MQTT Topic: ${topic}`);

  const topicDeviceId = topic.split('/').pop() || 'Machine';
  let packet: VendingPacket;
  try {
    packet = JSON.parse(rawPayload);
  } catch {
    console.log(`❌ Invalid JSON received from ${topicDeviceId}:`, rawPayload);
    return;
  }

  // Parse and normalize packet using protocol dictionary
  const normalized = parseAndNormalizePacket(topic, packet);
  const { machineId, vendorId, packetType, summary } = normalized;

  console.log(`🔍 [${packetType}] Parsed JSON from ${machineId || topicDeviceId}:`, JSON.stringify(packet, null, 2));
  if (summary) {
    console.log(`📝 Summary: ${summary}\n`);
  }

  if (!machineId) {
    console.warn('[MQTT] Packet received without recognizable machine_id:', packet);
    return;
  }

  await processPacketForMachine(machineId, vendorId, packet, topic, packetType);
}

/**
 * Processes packet state changes, telemetry, and machine lifecycle
 */
async function processPacketForMachine(
  machineId: string,
  vendorId: string,
  packet: VendingPacket,
  topic: string,
  packetType: string
) {
  // Ensure machine exists in DB or create initial record
  let machine = await prisma.machine.findUnique({
    where: { machine_id: machineId },
    include: { config: true, springs: true },
  });

  if (!machine) {
    machine = await prisma.machine.create({
      data: {
        machine_id: machineId,
        vendor_id: vendorId,
        machine_name: `CareSago Vending ${machineId}`,
        machine_type: (packet.machine_type || packet['1004'] || 'VNDUPI') as string,
        status: 'OFFLINE',
        last_heartbeat: null,
      },
      include: { config: true, springs: true },
    });

    // Create default hardware configuration matching exact specs if newly registered
    await prisma.machineConfig.create({
      data: {
        machine_id: machine.id,
        vendor_id: vendorId,
        product_mode: 'SINGLE',
        item_vend_select: 1,
        spring_support: 4,
        quantity_max: 60,
        auto_vend: true,
        motor_feedback: true,
        drop_sensor: false,
        stock_visible: true,
        stock_check: true,
        error_auto: true,
        error_timeout: 1,
        heartbeat_time: 60,
        admin_flag: 200,
        user_flag: 200,
        payment_options: {
          free_vend: false,
          upi: true,
          coin: true,
          cash: false,
          rfid: false,
          upi_category: 152,
        },
      },
    });

    // Seed default 4 springs disabled until a product is configured
    await prisma.machineSpring.createMany({
      data: [
        { machine_id: machine.id, spring_number: 1, is_enabled: false, capacity: 5, current_stock: 0, item_number: 1, price: 0, status: 'DISABLED' },
        { machine_id: machine.id, spring_number: 2, is_enabled: false, capacity: 5, current_stock: 0, item_number: 2, price: 0, status: 'DISABLED' },
        { machine_id: machine.id, spring_number: 3, is_enabled: false, capacity: 5, current_stock: 0, item_number: 3, price: 0, status: 'DISABLED' },
        { machine_id: machine.id, spring_number: 4, is_enabled: false, capacity: 5, current_stock: 0, item_number: 4, price: 0, status: 'DISABLED' },
      ],
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_CREATED,
      entity: 'MACHINE',
      entity_id: machine.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: machine,
    });
  }

  // Route by packet type
  switch (packetType) {
    case 'BOOT':
      await handleBootPacket(machine.id, machineId, vendorId, packet);
      break;

    case 'HEARTBEAT':
      await handleHeartbeatPacket(machine.id, machineId, packet);
      break;

    case 'CONFIG_ACK':
      await handleConfigAckPacket(machine.id, machineId, packet);
      break;

    case 'INVENTORY':
      await handleInventoryTelemetry(machine.id, machineId, vendorId, packet);
      break;

    case 'ERROR':
      await handleErrorPacket(machine.id, machineId, vendorId, packet);
      break;

    case 'QR_REQUEST':
      await handleDynamicQrRequest(machine.id, machineId, vendorId, packet);
      break;

    case 'VENDING_FEEDBACK':
      await handleDispenseFeedback(machine.id, machineId, vendorId, packet);
      break;

    case 'ACKNOWLEDGEMENT':
      await handleGeneralAck(machine.id, machineId, packet);
      break;

    default:
      console.log(`[MQTT] Unhandled packet format for machine ${machineId}:`, Object.keys(packet));
      break;
  }
}

/**
 * Handles Boot Request:
 * Step 1: Received {"Vendor ID": "...", "Device ID": "...", "Status": 200}
 * Step 2: Automatically pushes hardware configuration (1503) back to the machine
 * (Note: Boot request does NOT set last_heartbeat. Only real Heartbeat 1502 marks online)
 */
async function handleBootPacket(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  console.log(`🚀 [MQTT] [Step 1] Boot request received from machine: ${machineId}`);

  eventPublisher.publish({
    event: REALTIME_EVENTS.MACHINE_STATUS_CHANGED,
    entity: 'MACHINE',
    entity_id: machineDbId,
    version: 1,
    timestamp: new Date().toISOString(),
    data: { machineId, bootPayload: packet },
  });

  // Step 2: Immediately send configuration to machine in response to boot request
  console.log(`📤 [MQTT] [Step 2] Responding to boot request: Publishing configuration (1503) to machine ${machineId}...`);
  await publishMachineConfiguration(machineDbId, machineId, vendorId);
}

/**
 * Handles Heartbeat Telemetry:
 * Updates ping time, ensures status is ONLINE, publishes realtime event.
 * Heartbeat (1502) is the STRICT AND ONLY packet that proves hardware is live.
 */
async function handleHeartbeatPacket(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  const decoded = decodePacketRecursively(packet);
  const statusVal = packet['1502'] && typeof packet['1502'] === 'object'
    ? (packet['1502'] as any)['1000']
    : (packet['1000'] || 200);

  console.log(`💓 [MQTT] [Heartbeat] Heartbeat received from ${machineId}: ONLINE (Status: ${statusVal})`);

  const now = new Date();
  const nowMs = now.getTime();
  const [machineRow, existingHb] = await Promise.all([
    prisma.machine.findUnique({ where: { id: machineDbId }, select: { created_at: true } }),
    prisma.machineHeartbeat.findUnique({ where: { machine_id: machineDbId } }),
  ]);

  let connectedSeconds = existingHb?.connected_seconds ?? 0;
  let disconnectedSeconds = existingHb?.disconnected_seconds ?? 0;

  if (!existingHb) {
    const baseline = machineRow?.created_at ? new Date(machineRow.created_at).getTime() : nowMs;
    disconnectedSeconds += Math.max(0, Math.floor((nowMs - baseline) / 1000));
  } else if (existingHb.live_status === 'ONLINE') {
    const prevAnchor = new Date(existingHb.status_since ?? existingHb.last_ping).getTime();
    connectedSeconds += Math.max(0, Math.floor((nowMs - prevAnchor) / 1000));
  } else {
    const prevAnchor = new Date(existingHb.status_since ?? existingHb.last_ping).getTime();
    disconnectedSeconds += Math.max(0, Math.floor((nowMs - prevAnchor) / 1000));
  }

  // ONLY HEARTBEAT marks the machine as ONLINE and updates last_heartbeat
  await prisma.machine.update({
    where: { id: machineDbId },
    data: { status: 'ONLINE', last_heartbeat: now },
  });

  await prisma.machineHeartbeat.upsert({
    where: { machine_id: machineDbId },
    update: {
      live_status: 'ONLINE',
      last_ping: now,
      status_since: now,
      connected_seconds: connectedSeconds,
      disconnected_seconds: disconnectedSeconds,
      raw_payload: decoded as any,
    },
    create: {
      machine_id: machineDbId,
      live_status: 'ONLINE',
      last_ping: now,
      status_since: now,
      connected_seconds: connectedSeconds,
      disconnected_seconds: disconnectedSeconds,
      raw_payload: decoded as any,
    },
  });

  eventPublisher.publish({
    event: REALTIME_EVENTS.HEARTBEAT_RECEIVED,
    entity: 'MACHINE',
    entity_id: machineDbId,
    version: 1,
    timestamp: now.toISOString(),
    data: { machineId, status: 'ONLINE', time: now },
  });
}

/**
 * Handles Configuration Ack:
 * Verifies that the hardware applied remote coil and payment configurations
 */
async function handleConfigAckPacket(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  const decoded = decodePacketRecursively(packet);
  const statusVal = packet['1503'] && typeof packet['1503'] === 'object'
    ? (packet['1503'] as any)['1503']
    : (packet.config_topic || packet['1503']);

  const isSuccess = statusVal === '100' || statusVal === 100 || String(statusVal).toLowerCase().includes('success');

  console.log(`📡 [MQTT] [Step 3] Configuration ACK received from ${machineId}: ${isSuccess ? 'SUCCESS (100)' : `FAILED (${statusVal})`}`);

  resolveMachineAck(machineId, 'CONFIG_ACK', isSuccess, statusVal);

  eventPublisher.publish({
    event: REALTIME_EVENTS.MACHINE_CONFIG_SYNCED,
    entity: 'MACHINE',
    entity_id: machineDbId,
    version: 1,
    timestamp: new Date().toISOString(),
    data: { machineId, isSuccess, ack: decoded },
  });
}

/**
 * Handles Real-time Inventory Telemetry (coil stock counts):
 * Step A: Received {"1002": "TRANSZIO2025", "1001": "TESTINGTZ009", "1004": "VNDUPI", "1003": "1509", "1053": [[1, 5], [2, 5]]}
 * Step B: Responds with Inventory Acknowledge {"1002": "TRANSZIO2025", "1001": "TESTINGTZ009", "1004": "VNDUPI", "1003": "1509", "1509": 100}
 */
async function handleInventoryTelemetry(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  // If this packet is an incoming Inventory ACK confirmation from machine
  if (packet['1509'] === 100 || packet['1509'] === '100') {
    console.log(`✅ [MQTT] Inventory ACK confirmed for machine ${machineId}: SUCCESS (100)`);
    resolveMachineAck(machineId, 'INV_ACK', true, 100);
    return;
  }

  const invArray = (packet['1053'] || packet.invcnf) as Array<[number, number]> | undefined;
  if (!Array.isArray(invArray)) return;

  console.log(`📦 [MQTT] Inventory Telemetry (1509) received for machine ${machineId}:`, invArray);

  for (const item of invArray) {
    if (Array.isArray(item) && item.length >= 2) {
      const springNo = Number(item[0]);
      const stock = Number(item[1]);

      // Spirals always start from 1; skip invalid/non-positive spiral numbers
      if (!Number.isInteger(springNo) || springNo < 1 || isNaN(stock) || stock < 0) {
        console.warn(`⚠️ [MQTT] Skipping invalid spiral number/stock in 1509 for ${machineId}:`, item);
        continue;
      }

      // If board pushes a wrong/unconfigured spiral number, skip updating/creating it
      const existingSpring = await prisma.machineSpring.findFirst({
        where: {
          machine_id: machineDbId,
          spring_number: springNo,
        },
      });

      if (!existingSpring) {
        console.warn(`⚠️ [MQTT] Skipping unknown spiral #${springNo} pushed by board ${machineId} (not configured on server)`);
        continue;
      }

      // Load board-sent spiral stock into spiral capacity and current_stock
      await prisma.machineSpring.update({
        where: { id: existingSpring.id },
        data: {
          current_stock: stock,
        },
      });
    }
  }

  eventPublisher.publish({
    event: REALTIME_EVENTS.INVENTORY_UPDATED,
    entity: 'INVENTORY',
    entity_id: machineDbId,
    version: 1,
    timestamp: new Date().toISOString(),
    data: { machineId, inventory: invArray },
  });

  // Automatically respond with Inventory Acknowledge matching exact spec:
  const ackPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': 'VNDUPI',
    '1003': '1509',
    '1509': 100,
  };
  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(ackPayload));
  console.log(`📤 [MQTT] Sent Inventory ACK (1509: 100) to topic: ${pubTopic}`);
}

/**
 * Handles Hardware Error & Sensor Alarms (1504):
 * Receives {"1002": "TRANSZIO2025", "1001": "TESTINGTZ001", "1004": "VNDUPI", "1003": "1504", "1504": [100, 100, 100]}
 * Code 100 = Success / Normal (No Error). Codes != 100 (103, 104, 105, 106) log active errors.
 */
async function handleErrorPacket(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  const rawCodes = packet['1504'];
  const errorCodes: number[] = Array.isArray(rawCodes)
    ? (rawCodes as number[])
    : typeof rawCodes === 'number'
    ? [rawCodes]
    : [Number(packet['1003'] || packet.error_code || '101')];

  const hasFault = errorCodes.some((code) => code !== 100 && !isNaN(code));

  if (!hasFault) {
    console.log(`✅ [MQTT] Hardware Error Info (1504) for machine ${machineId}: All sensors/motors OK [${errorCodes.join(', ')}]`);
    const resolvedResult = await prisma.machineError.updateMany({
      where: { machine_id: machineDbId, status: 'ACTIVE' },
      data: { status: 'RESOLVED', resolved_at: new Date() },
    });
    if (resolvedResult.count > 0) {
      eventPublisher.publish({
        event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
        entity: 'MACHINE_ERROR',
        entity_id: machineDbId,
        version: 1,
        timestamp: new Date().toISOString(),
        data: { machineId, resolvedCount: resolvedResult.count },
      });
    }
    return;
  }

  for (const code of errorCodes) {
    if (code === 100 || isNaN(code)) continue;

    const errorCode = String(code);
    const errorDescription = getErrorDescription(errorCode);

    const errorRecord = await prisma.machineError.create({
      data: {
        machine_id: machineDbId,
        vendor_id: vendorId,
        topic_id: 'Error Info',
        error_code: errorCode,
        error_info: errorDescription,
        status: 'ACTIVE',
      },
    });

    console.warn(`⚠️ [MQTT] Hardware Alarm logged for machine ${machineId}: [${errorCode}] ${errorDescription}`);

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_ERROR_OCCURRED,
      entity: 'MACHINE_ERROR',
      entity_id: errorRecord.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: {
        ...errorRecord,
        error_description: errorDescription,
      },
    });
  }
}

/**
 * Resolves active merchant payment credentials for a machine (Coffee Vending Multi-Tenant Pattern):
 * 1. Assigned User's active payment detail
 * 2. Creator User's active payment detail
 * 3. Any active Payment Config registered in the system
 * 4. Fallback default VPA
 */
export async function getPaymentCredentialsForMachine(machineDbId: number) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: {
      config: true,
      assigned_user: {
        include: {
          payment_details: {
            where: { status: 'ACTIVE', deleted_at: null },
            orderBy: { created_at: 'desc' },
          },
        },
      },
      creator: {
        include: {
          payment_details: {
            where: { status: 'ACTIVE', deleted_at: null },
            orderBy: { created_at: 'desc' },
          },
        },
      },
    },
  });

  if (!machine) {
    return {
      machine: null,
      paymentDetail: null,
      merchantVpa: '',
      merchantName: 'CareSago Vending',
      staticQrUrl: '',
      provider: 'PHONEPE',
      upiCategory: 155,
      qrFormat: 'ARRAY' as const,
    };
  }

  const payOpts = (machine.config?.payment_options as any) || {};

  // 1. Try explicitly assigned payment detail in config
  let paymentDetail: any = null;
  if (payOpts.payment_detail_id) {
    paymentDetail = await prisma.userPaymentDetail.findUnique({
      where: { id: Number(payOpts.payment_detail_id) },
    });
  }

  // 2. Fallback to machine's assigned user's active payment detail
  if (!paymentDetail) {
    paymentDetail = machine.assigned_user?.payment_details?.[0];
  }

  // 3. Fallback to machine creator's active payment detail
  if (!paymentDetail && machine.creator?.payment_details?.[0]) {
    paymentDetail = machine.creator.payment_details[0];
  }

  // 4. Fallback to any active payment configuration in system
  if (!paymentDetail) {
    paymentDetail = (await prisma.userPaymentDetail.findFirst({
      where: { status: 'ACTIVE', deleted_at: null },
      orderBy: { created_at: 'desc' },
    })) || undefined;
  }

  // Never fabricate a fake @okaxis VPA when customer merchant_id is not a UPI handle
  const merchantVpa = String(paymentDetail?.merchant_id || '').trim();
  const staticQrUrl = String(payOpts.static_qr_url || '').trim();
  const merchantName = machine.assigned_user?.full_name || machine.machine_name || 'CareSago Vending';

  const upiCategory = payOpts.upi_category || 155;
  const qrFormat = payOpts.qr_format === 'STRING' ? 'STRING' : 'ARRAY';

  return {
    machine,
    paymentDetail,
    merchantVpa,
    merchantName,
    staticQrUrl,
    provider: paymentDetail?.provider || 'PHONEPE',
    upiCategory,
    qrFormat,
  };
}

const QR_LCD_ACTIVE_SIZE = 57;
const QR_LCD_ROWS = 57;
const QR_LCD_BYTES_PER_ROW = 8; // 64 bits wide -> cols 0-56 active, cols 57-63 padded with 0s (8 * 57 = 456 bytes)

/**
 * Encodes a QR link/string into a 64 x 57 (57 x 57 active) 1-bit monochrome LCD bitmap array (456 integers)
 * matching vendsago_lite's working 1:1 module placement (view_machine.php primary path):
 * - ERROR_CORRECT_L, crisp 1:1 pixel per module centered via border = Math.floor((57 - size) / 2) for size <= 57
 *   (falls back to nearest-neighbor scaling only when size > 57 so finder/separator patterns never warp).
 * - Pack MSB-first (1 = black, 0 = white) into 8 bytes/row x 57 rows = 456 bytes with cols 57-63 padded with 0s.
 */
export function encodeQrToLcdBitmap(qrText: string): number[] {
  const qr = QRCode.create(qrText, { errorCorrectionLevel: 'L' });
  const size = qr.modules.size;
  const data = qr.modules.data;

  const grid: number[][] = Array.from({ length: QR_LCD_ROWS }, () =>
    new Array<number>(QR_LCD_ACTIVE_SIZE).fill(0)
  );

  if (size <= QR_LCD_ACTIVE_SIZE) {
    const border = Math.floor((QR_LCD_ACTIVE_SIZE - size) / 2);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (data[r * size + c]) {
          grid[border + r][border + c] = 1;
        }
      }
    }
  } else {
    for (let y = 0; y < QR_LCD_ROWS; y++) {
      const srcR = Math.floor((y * size) / QR_LCD_ACTIVE_SIZE);
      for (let x = 0; x < QR_LCD_ACTIVE_SIZE; x++) {
        const srcC = Math.floor((x * size) / QR_LCD_ACTIVE_SIZE);
        if (data[srcR * size + srcC]) {
          grid[y][x] = 1;
        }
      }
    }
  }

  const bytes: number[] = [];
  for (let y = 0; y < QR_LCD_ROWS; y++) {
    for (let b = 0; b < QR_LCD_BYTES_PER_ROW; b++) {
      let val = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = b * 8 + bit;
        const p = x < QR_LCD_ACTIVE_SIZE ? grid[y][x] : 0;
        val = (val << 1) | p;
      }
      bytes.push(val);
    }
  }

  return bytes;
}

/**
 * Formats 1056 QR payload by protocol mode:
 * - 157 (Dynamic M2 String/Color) & 158 (Static Color): sends UPI string (no pixels)
 * - 155 (Static Mono) & 156 (Dynamic M1 Hex/Mono): sends 57x57 (456-byte) vendsago_lite monochrome bitmap array
 */
function buildQr1056Payload(upiUrl: string, upiCode: number): {
  isStringType: boolean;
  qrDataPayload: string | number[];
} {
  const isStringType = upiCode === 157 || upiCode === 158;
  return {
    isStringType,
    qrDataPayload: isStringType ? upiUrl : encodeQrToLcdBitmap(upiUrl),
  };
}

/**
 * Handles Dynamic QR Request (1510: MCN_CONFIG):
 * Modes:
 * - 155: Static Mono (57x57 monochrome bitmap, 456-byte array)
 * - 156: Dynamic M1 Hex/Mono (57x57 monochrome bitmap, 456-byte array)
 * - 157: Dynamic M2 String/Color (UPI string, no pixels)
 * - 158: Static Color (UPI string, no pixels)
 *
 * Payment JSON output:
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ001",
 *   "1004": "VNDUPI",
 *   "1003": "1510",
 *   "1017": 5,
 *   "1056": [0, ...] (456 bytes) or "upi://pay?..."
 * }
 */
async function handleDynamicQrRequest(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  // Ignore ACK packets or echoed outgoing 1510 payloads
  if (
    packet['1510'] === 100 ||
    packet['1510'] === '100' ||
    Array.isArray(packet['1056']) ||
    (typeof packet['1056'] === 'string' && packet['1056'].startsWith('upi://'))
  ) {
    return;
  }

  const price = Number(packet.price || packet['1017'] || 5);
  const { merchantVpa, merchantName, staticQrUrl, upiCategory } = await getPaymentCredentialsForMachine(machineDbId);
  const upiCode = Number(packet.UPI || packet['1056'] || packet['1005'] || upiCategory || 156);

  // Encode machineDbId in the UPI transaction reference so payment webhook can resolve it
  // without inserting an unpaid PENDING transaction into machine_transactions prematurely.
  const txnId = `CS_${machineDbId}_${Date.now()}`;

  // Build dynamic UPI deep-link URL using ONLY real customer VPA or customer Static QR URL (no fake @okaxis defaults)
  let upiUrl = '';
  if (merchantVpa.includes('@')) {
    upiUrl = `upi://pay?pa=${merchantVpa}&pn=${encodeURIComponent(
      merchantName
    )}&am=${price.toFixed(2)}&cu=INR&tr=${txnId}`;
  } else if (staticQrUrl) {
    try {
      const parsed = new URL(staticQrUrl);
      parsed.searchParams.set('am', price.toFixed(2));
      parsed.searchParams.set('tr', txnId);
      upiUrl = parsed.toString();
    } catch {
      const sep = staticQrUrl.includes('?') ? '&' : '?';
      upiUrl = `${staticQrUrl}${sep}am=${price.toFixed(2)}&tr=${txnId}`;
    }
  } else {
    console.error(`❌ [MQTT] Cannot build dynamic QR for ${machineId}: no valid UPI VPA (@handle) or customer Static QR URL configured.`);
    return;
  }

  // 157 (Dynamic M2 String/Color) & 158 (Static Color) send UPI string;
  // 155 (Static Mono) & 156 (Dynamic M1 Mono) send 57x57 (456-byte) monochrome bitmap array
  const { isStringType, qrDataPayload } = buildQr1056Payload(upiUrl, upiCode);

  const paymentPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': 'VNDUPI',
    '1003': '1510',
    '1017': price,
    '1056': qrDataPayload,
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(paymentPayload));
  console.log(`📤 [MQTT] Dynamic Payment JSON (1510) published to ${pubTopic} for txn ${txnId} (Mode: ${upiCode}, Format: ${isStringType ? 'STRING' : 'HEX_ARRAY'})`);
}

/**
 * Updates & verifies Static QR on the machine (1510: MCN_CONFIG):
 * Modes:
 * - 155: Static Mono (Hex array)
 * - 158: Static Color (String)
 */
export async function publishStaticQrToMachine(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  forcedMode?: number
) {
  const { machine, upiCategory } = await getPaymentCredentialsForMachine(machineDbId);
  if (!machine) return;

  const payOpts = (machine.config?.payment_options as any) || {};
  const upiCode = forcedMode || payOpts.upi_category || upiCategory || 155; // 155 (Static Mono) or 158 (Static Color)

  // Always use ONLY payment_options.static_qr_url (never fall back to default URL or stale qr_data)
  const upiUrl = String(payOpts.static_qr_url || '').trim();
  if (!upiUrl) {
    throw new Error('Static QR String URL is required inside payment_options.static_qr_url before generating or pushing QR.');
  }

  // 157 / 158 send UPI string (no pixels); 155 / 156 send 57x57 (456-byte) monochrome bitmap array
  const { isStringType, qrDataPayload } = buildQr1056Payload(upiUrl, upiCode);

  const paymentPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1510',
    '1017': 0,
    '1056': qrDataPayload,
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(paymentPayload));

  // Verify and store static QR in database record
  await prisma.machine.update({
    where: { id: machineDbId },
    data: { qr_data: upiUrl },
  });

  console.log(`📤 [MQTT] Static Payment JSON (1510) published to ${pubTopic} for machine ${machineId} (Mode: ${upiCode}, Format: ${isStringType ? 'STRING' : 'HEX_ARRAY'})`);
  return { success: true, qr_url: upiUrl, machine_id: machineId };
}

/**
 * Publishes direct Payment JSON (1510: MCN_CONFIG) over MQTT:
 * 155: Static Mono (Hex array)
 * 156: Dynamic M1 Hex/Mono (Hex array)
 * 157: Dynamic M2 String/Color (String)
 * 158: Static Color (String)
 */
export async function publishPaymentQrCommand(
  machineId: string,
  vendorId: string,
  price: number,
  qrString: string,
  upiMode: number = 156
) {
  const { isStringType, qrDataPayload } = buildQr1056Payload(qrString, upiMode);

  const paymentPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': 'VNDUPI',
    '1003': '1510',
    '1017': price,
    '1056': qrDataPayload,
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(paymentPayload));
  console.log(`📤 [MQTT] Payment JSON (1510) published to ${pubTopic} (Mode: ${upiMode}, Format: ${isStringType ? 'STRING' : 'HEX_ARRAY'})`);
}

/**
 * Handles Dispense Completion Feedback (1500):
 * Receives:
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ009",
 *   "1004": "VNDUPI",
 *   "1003": 1500,
 *   "1005": 1,
 *   "1006": "TESTINGTZ009COIN261031150922",
 *   "1055": "261031150922",
 *   "1007": 5,
 *   "1008": 102,
 *   "1012": 4,
 *   "1013": [{ "1011": 0, "1022": 1, "1009": 1, "1010": 1 }, ...]
 * }
 */
async function handleDispenseFeedback(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  if (packet['1500'] === 100 || packet['1500'] === '100') {
    console.log(`✅ [MQTT] Vending Feedback ACK (1500: 100) confirmed for machine ${machineId}`);
    return;
  }

  const data = (packet['1500'] && typeof packet['1500'] === 'object' ? packet['1500'] : packet) as Record<string, unknown>;
  const txnId = String(packet['1006'] || data['1006'] || data.transzion_id || data.txn_id || data.transaction_id || packet.txn_id || '').trim();
  const rawStatus = packet['1008'] ?? data['1008'] ?? data.status ?? data['1010'] ?? packet['1500'] ?? '101';
  // Status: 100 = Success, 102 = Spring Ready / Dispensed Success
  const isSuccess = rawStatus === 100 || rawStatus === 102 || rawStatus === '100' || rawStatus === '102' || String(rawStatus).toLowerCase().includes('success');

  // Update coil inventory in real time from 1013 array (skip invalid/unknown spirals)
  const springFeedbackList = (packet['1013'] || data['1013']) as Array<Record<string, unknown>> | undefined;
  let dispensedSpringNo: number | undefined =
    packet['1022'] !== undefined ? Number(packet['1022']) : data['1022'] !== undefined ? Number(data['1022']) : undefined;
  let updatedAnySpring = false;

  if (Array.isArray(springFeedbackList)) {
    for (const item of springFeedbackList) {
      if (item['1022'] !== undefined && item['1009'] !== undefined) {
        const springNo = Number(item['1022']);
        const currentStock = Number(item['1009']);
        const oldStock = item['1010'] !== undefined ? Number(item['1010']) : currentStock;
        const dispQty = item['1011'] !== undefined ? Number(item['1011']) : 0;

        if (!Number.isInteger(springNo) || springNo < 1 || isNaN(currentStock) || currentStock < 0) {
          console.warn(`⚠️ [MQTT] Skipping invalid spiral number/stock in 1013 for ${machineId}:`, item);
          continue;
        }

        if (dispQty > 0 || oldStock > currentStock || dispensedSpringNo === undefined) {
          dispensedSpringNo = springNo;
        }

        const res = await prisma.machineSpring.updateMany({
          where: { machine_id: machineDbId, spring_number: springNo },
          data: {
            current_stock: currentStock,
            status: currentStock > 0 ? 'READY' : 'EMPTY',
          },
        });
        if (res.count > 0) updatedAnySpring = true;
      }
    }
  }

  if (updatedAnySpring) {
    eventPublisher.publish({
      event: REALTIME_EVENTS.INVENTORY_UPDATED,
      entity: 'INVENTORY',
      entity_id: machineDbId,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { machineId, springNumber: dispensedSpringNo },
    });
  }

  // Resolve product & item_number via MachineSpring (by spring_number or item_number)
  const rawItemNo = packet['1014'] ?? data['1014'] ?? packet['1021'] ?? data['1021'];
  const parsedItemNo = rawItemNo !== undefined && !isNaN(Number(rawItemNo)) ? Number(rawItemNo) : undefined;
  const resolvedSpring = await prisma.machineSpring.findFirst({
    where: {
      machine_id: machineDbId,
      ...(dispensedSpringNo && Number.isInteger(dispensedSpringNo) && dispensedSpringNo >= 1
        ? { spring_number: dispensedSpringNo }
        : parsedItemNo !== undefined
          ? { item_number: parsedItemNo }
          : { spring_number: 1 }),
    },
    select: {
      spring_number: true,
      item_number: true,
      product_id: true,
    },
  });

  if (txnId) {
    if (isSuccess) {
      const existing = await prisma.machineTransaction.findUnique({
        where: { transaction_id: txnId },
      });

      if (existing) {
        await prisma.machineTransaction.update({
          where: { transaction_id: txnId },
          data: {
            status: 'SUCCESS',
            vending_status: 'DISPENSED',
            ...(existing.spring_number ? {} : { spring_number: resolvedSpring?.spring_number ?? dispensedSpringNo ?? null }),
            ...(existing.item_number ? {} : { item_number: resolvedSpring?.item_number ?? parsedItemNo ?? null }),
            ...(existing.product_id ? {} : { product_id: resolvedSpring?.product_id ?? null }),
          },
        });
      } else {
        const orderVal = Number(packet['1007'] ?? data['1007'] ?? 5);
        const payCat = Number(packet['1005'] ?? data['1005'] ?? 1);
        const method =
          payCat === 1
            ? 'COIN'
            : payCat === 2
              ? 'CASH'
              : payCat === 5
                ? 'RFID'
                : payCat === 152 || payCat === 153 || payCat === 0
                  ? 'FREE'
                  : 'UPI';
        await prisma.machineTransaction.create({
          data: {
            machine_id: machineDbId,
            vendor_id: vendorId,
            transaction_id: txnId,
            amount: orderVal,
            payment_type: method,
            payment_category: payCat,
            spring_number: resolvedSpring?.spring_number ?? (dispensedSpringNo && dispensedSpringNo >= 1 ? dispensedSpringNo : null),
            item_number: resolvedSpring?.item_number ?? parsedItemNo ?? null,
            product_id: resolvedSpring?.product_id ?? null,
            vending_status: 'DISPENSED',
            status: 'SUCCESS',
            timestamp: new Date(),
          },
        });
      }

      eventPublisher.publish({
        event: REALTIME_EVENTS.VEND_DISPENSED,
        entity: 'TRANSACTION',
        entity_id: txnId,
        version: 1,
        timestamp: new Date().toISOString(),
        data: { txnId, isSuccess: true, machineId, status: 'SUCCESS', vending_status: 'DISPENSED' },
      });
      console.log(`✅ [MQTT] Vend dispense SUCCESS (Status: ${rawStatus}) for transaction: ${txnId} on machine ${machineId}`);
    } else {
      // Automated Refund Engine (CPIP / PhonePe backToSource) identical to vendsago_lite and coffee_vending
      const existingTxn = await prisma.machineTransaction.findUnique({
        where: { transaction_id: txnId },
      });

      const orderVal = Number(packet['1007'] ?? data['1007'] ?? 0);
      const payCat = Number(packet['1005'] ?? data['1005'] ?? 1);
      const fallbackMethod =
        payCat === 1
          ? 'COIN'
          : payCat === 2
            ? 'CASH'
            : payCat === 5
              ? 'RFID'
              : payCat === 152 || payCat === 153 || payCat === 0
                ? 'FREE'
                : 'UPI';
      const resolvedPayType = existingTxn?.payment_type || fallbackMethod;
      const refundAmount = existingTxn ? Number(existingTxn.amount) : orderVal;
      const failureReason = String(data.error_info || data.reason || `Dispense Failed on Machine (Status Code: ${rawStatus})`);

      if (!existingTxn) {
        await prisma.machineTransaction.create({
          data: {
            machine_id: machineDbId,
            vendor_id: vendorId,
            transaction_id: txnId,
            amount: refundAmount,
            payment_type: resolvedPayType,
            payment_category: payCat,
            spring_number: resolvedSpring?.spring_number ?? (dispensedSpringNo && dispensedSpringNo >= 1 ? dispensedSpringNo : null),
            item_number: resolvedSpring?.item_number ?? parsedItemNo ?? null,
            product_id: resolvedSpring?.product_id ?? null,
            vending_status: 'DISPENSE_FAILED',
            status: 'FAILED',
            error_reason: failureReason,
            timestamp: new Date(),
          },
        });
      }

      if (resolvedPayType.toUpperCase().includes('UPI') && refundAmount > 0) {
        // Trigger multi-tenant automated refund via gateway for paid UPI transactions
        refundService.triggerPhonePeRefund(txnId, refundAmount, failureReason).catch((err: any) => {
          console.error(`[AUTO REFUND TRIGGER ERROR] for ${txnId}:`, err.message);
        });
      } else if (existingTxn) {
        await prisma.machineTransaction.update({
          where: { transaction_id: txnId },
          data: {
            status: 'FAILED',
            vending_status: 'DISPENSE_FAILED',
            error_reason: failureReason,
          },
        });
      }

      // Automatically log active machine error
      const errRecord = await prisma.machineError.create({
        data: {
          machine_id: machineDbId,
          vendor_id: existingTxn?.vendor_id || vendorId,
          topic_id: 'Vending feedback',
          error_code: String(rawStatus),
          error_info: `Auto-Refund triggered: Transaction ${txnId} failed to dispense items (${failureReason})`,
          spring_number: resolvedSpring?.spring_number ?? (dispensedSpringNo && dispensedSpringNo >= 1 ? dispensedSpringNo : null),
          status: 'ACTIVE',
        },
      });

      eventPublisher.publish({
        event: REALTIME_EVENTS.MACHINE_ERROR_OCCURRED,
        entity: 'MACHINE_ERROR',
        entity_id: errRecord.id,
        version: 1,
        timestamp: new Date().toISOString(),
        data: errRecord,
      });

      console.warn(`🔄 [MQTT] [VENDSAGO AUTO-REFUND] Transaction ${txnId} dispense FAILED (${rawStatus}). Auto-refund initiated: INR ${refundAmount}`);
    }
  }

  // Automatically respond with Vending Feedback Acknowledgement (1500: 100) to machine
  const ackPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': 'VNDUPI',
    '1003': '1500',
    '1500': 100,
  };
  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(ackPayload));
  console.log(`📤 [MQTT] Sent Vending Feedback ACK (1500: 100) to topic: ${pubTopic}`);
}

/**
 * Handles General Board Acknowledgement (TP008 / 1008)
 */
async function handleGeneralAck(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  console.log(`✅ [MQTT] Board Acknowledgement confirmed from machine ${machineId}: SUCCESS (100)`);
}

export type ConfigModelType = 'FULL' | 'MODEL_1' | 'MODEL_2' | 'MODEL_3' | 'MODEL_4';

/**
 * Model 1: Admin / User Flags only (e.g. when changing machine status / enable / disable)
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ009",
 *   "1004": "VNDUPI",
 *   "1003": "1503",
 *   "1503": {
 *     "1050": 200,
 *     "1051": 200
 *   }
 * }
 */
export async function publishConfigModel1_Flags(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  adminFlag: number = 200,
  userFlag: number = 200
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: { config: true },
  });

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine?.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1050': machine?.config?.admin_flag ?? adminFlag,
      '1051': machine?.config?.user_flag ?? userFlag,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(`📤 [MQTT] [Model 1] Published Flags Config (1050/1051) to ${pubTopic}`);
}

/**
 * Model 2: General Configuration only
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ009",
 *   "1004": "VNDUPI",
 *   "1003": "1503",
 *   "1503": {
 *     "1032": [151, 1, 4, 152, 153, 60, 152, 152, 152, 1, 60]
 *   }
 * }
 */
export async function publishConfigModel2_General(
  machineDbId: number,
  machineId: string,
  vendorId: string
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: { config: true, springs: true },
  });
  if (!machine) return;

  const cfg = machine.config;
  const isMulti = cfg?.product_mode !== 'SINGLE';
  const prodType = isMulti ? 150 : 151;

  const generalConf = [
    prodType,
    cfg?.item_vend_select ?? 1,
    cfg?.spring_support ?? (machine.springs.length > 0 ? machine.springs.length : 4),
    (cfg?.motor_feedback ?? cfg?.auto_vend ?? true) ? 152 : 153,
    cfg?.drop_sensor ? 152 : 153,
    cfg?.quantity_max ?? 60,
    cfg?.stock_visible ? 152 : 153,
    cfg?.stock_check ? 152 : 153,
    cfg?.error_auto ? 152 : 153,
    cfg?.error_timeout ?? 1,
    cfg?.heartbeat_time ?? 60,
  ];

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1032': generalConf,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(`📤 [MQTT] [Model 2] Published General Config (1032) to ${pubTopic}`);
}

/**
 * Model 3: Payment Configuration only
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ009",
 *   "1004": "VNDUPI",
 *   "1003": "1503",
 *   "1503": {
 *     "1005": [153, 152, 152, 153, 153]
 *   }
 * }
 */
export async function publishConfigModel3_Payment(
  machineDbId: number,
  machineId: string,
  vendorId: string
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: { config: true },
  });
  if (!machine) return;

  const cfg = machine.config;
  const payOpts = (cfg?.payment_options as any) || {};
  const paymentConf: number[] = payOpts.free_vend
    ? [152, 153, 153, 153, 153]
    : [
        153,
        payOpts.upi ? (Number(payOpts.upi_category) || 155) : 153,
        payOpts.coin ? 152 : 153,
        payOpts.cash ? 152 : 153,
        payOpts.rfid ? 152 : 153,
      ];

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1005': paymentConf,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(`📤 [MQTT] [Model 3] Published Payment Config (1005) to ${pubTopic}`);
}

/**
 * Model 4: Springs / Inventory Configuration only
 * {
 *   "1002": "TRANSZIO2025",
 *   "1001": "TESTINGTZ009",
 *   "1004": "VNDUPI",
 *   "1003": "1503",
 *   "1503": {
 *     "1024": [
 *       [1, 152, 5, 1, 5],
 *       [2, 152, 5, 1, 5],
 *       [3, 152, 5, 1, 5],
 *       [4, 152, 5, 1, 5]
 *     ]
 *   }
 * }
 */
export interface SingleSpringMqttPayload {
  spring_number: number;
  is_enabled: boolean;
  capacity: number;
  low_stock?: number;
  item_number: number;
  price: number | string;
}

type SpringConfigSource = {
  spring_number: number;
  is_enabled: boolean;
  capacity?: number | null;
  item_number?: number | null;
  price?: any;
  low_stock?: number | null;
  product?: { price?: any } | null;
};

/**
 * Formats a spiral record into the 6-element MQTT 1024 tuple:
 * [spring_number, enable (152/153), stock_capacity, item_number, price, low_stock].
 */
function formatSpringTuple(s: SpringConfigSource): [number, number, number, number, number, number] {
  const rawPrice = s.product?.price ?? s.price;
  const resolvedPrice =
    rawPrice !== undefined && rawPrice !== null && !isNaN(Number(rawPrice))
      ? Number(rawPrice)
      : 0;

  return [
    s.spring_number,
    s.is_enabled ? 152 : 153,
    s.capacity ?? 10,
    s.item_number ?? s.spring_number,
    resolvedPrice,
    s.low_stock ?? 2,
  ];
}

const DEFAULT_FALLBACK_SPRINGS: [number, number, number, number, number, number][] = [
  [1, 153, 10, 1, 0, 2],
  [2, 153, 10, 2, 0, 2],
  [3, 153, 10, 3, 0, 2],
  [4, 153, 10, 4, 0, 2],
];

/**
 * Publishes ONLY ONE updated spiral's configuration (Model 4 / Tag 1024) as its own JSON message.
 * Used when saving/creating/deleting a single spiral so the entire spring array is NOT sent.
 */
export async function publishSingleSpringConfig(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  spring: SingleSpringMqttPayload
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    select: { machine_type: true },
  });
  if (!machine) return;

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1024': [formatSpringTuple(spring)],
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(`📤 [MQTT] [Model 4] Published Single Spiral #${spring.spring_number} Config (1024) to ${pubTopic}`);
}

/**
 * Publishes Inventory Refill JSON (Topic 1509 / Tag 1053) containing only [spring_number, target_stock] pairs.
 * Single spiral refill sends 1 tuple; Refill All sends all enabled/requested spiral tuples.
 */
export async function publishInventoryRefill(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  items: Array<{ spring_number: number; current_stock: number }>
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    select: { machine_type: true },
  });
  if (!machine) return;

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1509',
    '1053': items.map((item) => [item.spring_number, item.current_stock]),
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(
    `📤 [MQTT] Published Inventory Refill (1509 / 1053) to ${pubTopic}:`,
    JSON.stringify(payload['1053'])
  );
}

export async function publishConfigModel4_Springs(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  springsOverride?: SingleSpringMqttPayload[]
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: {
      springs: {
        orderBy: { spring_number: 'asc' },
        include: { product: { select: { price: true } } },
      },
    },
  });
  if (!machine) return;

  const sourceSprings = (springsOverride ?? machine.springs).filter(
    (s) => s.spring_number >= 1
  );

  const springConf =
    sourceSprings.length > 0
      ? sourceSprings.map(formatSpringTuple)
      : DEFAULT_FALLBACK_SPRINGS;

  const payload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1024': springConf,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(payload));
  console.log(`📤 [MQTT] [Model 4] Published All Springs Config (1024) to ${pubTopic}`);
}

/**
 * Publishes Machine Hardware Configuration over MQTT:
 * Supports FULL (Boot) or individual models based on changes:
 * - 'MODEL_1': Admin/User Flags only (1050, 1051)
 * - 'MODEL_2': General Config only (1032)
 * - 'MODEL_3': Payment Config only (1005)
 * - 'MODEL_4': Springs Config only (1024)
 * - 'FULL' (default): All parameters combined
 */
export async function publishMachineConfiguration(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  modelType: ConfigModelType = 'FULL'
) {
  if (modelType === 'MODEL_1') {
    return publishConfigModel1_Flags(machineDbId, machineId, vendorId);
  }
  if (modelType === 'MODEL_2') {
    return publishConfigModel2_General(machineDbId, machineId, vendorId);
  }
  if (modelType === 'MODEL_3') {
    return publishConfigModel3_Payment(machineDbId, machineId, vendorId);
  }
  if (modelType === 'MODEL_4') {
    return publishConfigModel4_Springs(machineDbId, machineId, vendorId);
  }

  // Otherwise, FULL Combined Config (for Boot / initial synchronization)
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: {
      config: true,
      springs: {
        orderBy: { spring_number: 'asc' },
        include: { product: { select: { price: true } } },
      },
    },
  });

  if (!machine) return;

  const cfg = machine.config;
  const isMulti = cfg?.product_mode !== 'SINGLE';
  const prodType = isMulti ? 150 : 151;

  const generalConf = [
    prodType,
    cfg?.item_vend_select ?? 1,
    cfg?.spring_support ?? (machine.springs.length > 0 ? machine.springs.length : 4),
    (cfg?.motor_feedback ?? cfg?.auto_vend ?? true) ? 152 : 153,
    cfg?.drop_sensor ? 152 : 153,
    cfg?.quantity_max ?? 60,
    cfg?.stock_visible ? 152 : 153,
    cfg?.stock_check ? 152 : 153,
    cfg?.error_auto ? 152 : 153,
    cfg?.error_timeout ?? 1,
    cfg?.heartbeat_time ?? 60,
  ];

  const payOpts = (cfg?.payment_options as any) || {};
  const paymentConf: number[] = payOpts.free_vend
    ? [152, 153, 153, 153, 153]
    : [
        153,
        payOpts.upi ? (Number(payOpts.upi_category) || 155) : 153,
        payOpts.coin ? 152 : 153,
        payOpts.cash ? 152 : 153,
        payOpts.rfid ? 152 : 153,
      ];

  const validSprings = machine.springs.filter((s) => s.spring_number >= 1);
  const springConf =
    validSprings.length > 0
      ? validSprings.map(formatSpringTuple)
      : DEFAULT_FALLBACK_SPRINGS;

  const configPayload = {
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type || 'VNDUPI',
    '1003': '1503',
    '1503': {
      '1050': cfg?.admin_flag ?? 200,
      '1051': cfg?.user_flag ?? 200,
      '1032': generalConf,
      '1005': paymentConf,
      '1024': springConf,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(configPayload));
  console.log(`📤 [MQTT] [Step 2] Published Full hardware configuration (1503) to topic: ${pubTopic}`);
}

/**
 * Publishes Dispense / Vending Command over MQTT:
 * Exact Dispense Request Payload:
 * {
 *   "1001": "TESTINGTZ009",
 *   "1002": "TRANSZIO2025",
 *   "1004": "VNDUPI",
 *   "1003": "1500",
 *   "1500": {
 *     "1006": "TXN-20261102-0001",
 *     "1055": "02112026",
 *     "1052": "UTR123456789",
 *     "1005": 1,
 *     "1007": 1
 *   }
 * }
 */
export async function publishDispenseCommand(
  machineId: string,
  vendorId: string,
  transactionId: string,
  amount: number,
  utrNo: string = '',
  paymentCategory: number = 1
) {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear());
  const timestamp = `${day}${month}${year}`;

  const dispensePayload = {
    '1001': machineId,
    '1002': vendorId,
    '1004': 'VNDUPI',
    '1003': '1500',
    '1500': {
      '1006': transactionId,
      '1055': timestamp,
      '1052': utrNo || `UTR${Date.now().toString().slice(-9)}`,
      '1005': paymentCategory, // 1 (Coin), 2 (Cash), 3 (UPI), or 155, 156, 157
      '1007': amount,
    },
  };

  const pubTopic = `caresago/vmcsub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(dispensePayload));
  console.log(`📤 [MQTT] Dispense request (1500) published to ${pubTopic} for transaction: ${transactionId}`);
}

let heartbeatWatchdogTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Periodically checks ONLINE machines against their configured (heartbeat_time + 10s) timeout.
 * Marks stale machines OFFLINE in DB and broadcasts MACHINE_STATUS_CHANGED in real time.
 */
export function startHeartbeatWatchdog(checkIntervalMs = 5000) {
  if (heartbeatWatchdogTimer) return;

  heartbeatWatchdogTimer = setInterval(async () => {
    try {
      const onlineMachines = await prisma.machine.findMany({
        where: { deleted_at: null, status: 'ONLINE' },
        select: {
          id: true,
          machine_id: true,
          status: true,
          last_heartbeat: true,
          config: { select: { heartbeat_time: true } },
          heartbeats: {
            select: {
              id: true,
              last_ping: true,
              status_since: true,
              connected_seconds: true,
              disconnected_seconds: true,
            },
          },
        },
      });

      const now = new Date();
      const nowMs = now.getTime();
      for (const m of onlineMachines) {
        if (!isMachineHeartbeatOnline(m, nowMs)) {
          const timeoutSec = Math.round(getHeartbeatTimeoutMs(m.config?.heartbeat_time) / 1000);
          const prevAnchor = m.heartbeats?.status_since
            ? new Date(m.heartbeats.status_since).getTime()
            : m.heartbeats?.last_ping
              ? new Date(m.heartbeats.last_ping).getTime()
              : nowMs;
          const elapsedConnected = Math.max(0, Math.floor((nowMs - prevAnchor) / 1000));
          const nextConnected = (m.heartbeats?.connected_seconds ?? 0) + elapsedConnected;

          await prisma.machine.update({
            where: { id: m.id },
            data: { status: 'OFFLINE' },
          });
          await prisma.machineHeartbeat.upsert({
            where: { machine_id: m.id },
            update: {
              live_status: 'OFFLINE',
              status_since: now,
              connected_seconds: nextConnected,
            },
            create: {
              machine_id: m.id,
              live_status: 'OFFLINE',
              last_ping: m.last_heartbeat ?? now,
              status_since: now,
              connected_seconds: nextConnected,
              disconnected_seconds: 0,
            },
          });
          eventPublisher.publish({
            event: REALTIME_EVENTS.MACHINE_STATUS_CHANGED,
            entity: 'MACHINE',
            entity_id: m.id,
            version: 1,
            timestamp: now.toISOString(),
            data: { machineId: m.machine_id, status: 'OFFLINE', reason: `No heartbeat within ${timeoutSec}s` },
          });
          console.log(`⏱️ [Heartbeat Watchdog] Machine ${m.machine_id} marked OFFLINE (exceeded ${timeoutSec}s window).`);
        }
      }
    } catch (err: any) {
      console.warn('[Heartbeat Watchdog] Check error:', err?.message || err);
    }
  }, checkIntervalMs);
}

export function stopHeartbeatWatchdog() {
  if (heartbeatWatchdogTimer) {
    clearInterval(heartbeatWatchdogTimer);
    heartbeatWatchdogTimer = null;
  }
}
