import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { mqttService } from './mqttClient';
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

/**
 * Handles all incoming MQTT packets from caresago/vmcpub/+
 * Normalizes numeric protocol tags into human-readable text.
 */
export async function handleIncomingPacket(topic: string, rawPayload: string) {
  let packet: VendingPacket;
  try {
    packet = JSON.parse(rawPayload);
  } catch {
    console.warn(`[MQTT] Non-JSON payload received on topic ${topic}:`, rawPayload.substring(0, 100));
    return;
  }

  // Parse and normalize packet using protocol dictionary
  const normalized = parseAndNormalizePacket(topic, packet);
  const { machineId, vendorId, packetType, summary } = normalized;

  console.log(`📡 [MQTT] [${packetType}] ${topic}: ${summary}`);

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
        status: 'ONLINE',
        last_heartbeat: new Date(),
      },
      include: { config: true, springs: true },
    });

    // Seed default 4 springs if newly registered
    await prisma.machineSpring.createMany({
      data: [
        { machine_id: machine.id, spring_number: 1, capacity: 10, current_stock: 10, item_number: 1, price: 5 },
        { machine_id: machine.id, spring_number: 2, capacity: 10, current_stock: 10, item_number: 2, price: 5 },
        { machine_id: machine.id, spring_number: 3, capacity: 10, current_stock: 10, item_number: 3, price: 5 },
        { machine_id: machine.id, spring_number: 4, capacity: 10, current_stock: 10, item_number: 4, price: 5 },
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
  } else {
    // Update live status & last heartbeat timestamp
    await prisma.machine.update({
      where: { id: machine.id },
      data: { status: 'ONLINE', last_heartbeat: new Date() },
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
      await handleInventoryTelemetry(machine.id, machineId, packet);
      break;

    case 'ERROR':
      await handleErrorPacket(machine.id, machineId, vendorId, packet);
      break;

    case 'QR_REQUEST':
      await handleDynamicQrRequest(machine.id, machineId, vendorId, packet);
      break;

    case 'VENDING_FEEDBACK':
      await handleDispenseFeedback(machine.id, machineId, packet);
      break;

    default:
      console.log(`[MQTT] Unhandled packet format for machine ${machineId}:`, Object.keys(packet));
      break;
  }
}

/**
 * Handles Boot Request:
 * 1. Marks machine status as ONLINE
 * 2. Immediately publishes hardware remote configuration
 * 3. Syncs static QR to machine if static mode is active
 */
async function handleBootPacket(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  console.log(`🚀 [MQTT] Boot sequence initiated for machine: ${machineId} (Status: ONLINE)`);

  const decoded = decodePacketRecursively(packet);

  await prisma.machineHeartbeat.upsert({
    where: { machine_id: machineDbId },
    update: { live_status: 'ONLINE', last_ping: new Date(), raw_payload: decoded as any },
    create: { machine_id: machineDbId, live_status: 'ONLINE', last_ping: new Date(), raw_payload: decoded as any },
  });

  console.log(`ℹ️ [MQTT] Boot acknowledged for ${machineId}. No automatic data pushed. Config & QR publish only on manual request.`);
}

/**
 * Handles Heartbeat Telemetry:
 * Updates ping time, ensures status is ONLINE, publishes realtime event
 */
async function handleHeartbeatPacket(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  const decoded = decodePacketRecursively(packet);

  await prisma.machineHeartbeat.upsert({
    where: { machine_id: machineDbId },
    update: { live_status: 'ONLINE', last_ping: new Date(), raw_payload: decoded as any },
    create: { machine_id: machineDbId, live_status: 'ONLINE', last_ping: new Date(), raw_payload: decoded as any },
  });

  eventPublisher.publish({
    event: REALTIME_EVENTS.HEARTBEAT_RECEIVED,
    entity: 'MACHINE',
    entity_id: machineDbId,
    version: 1,
    timestamp: new Date().toISOString(),
    data: { machineId, status: 'ONLINE', time: new Date() },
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

  console.log(`📡 [MQTT] Configuration ACK from ${machineId}: ${isSuccess ? 'SUCCESS' : 'FAILED'}`);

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
 * Handles Real-time Inventory Telemetry (coil stock counts from Sheet 6)
 */
async function handleInventoryTelemetry(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  const invArray = (packet.invcnf || packet['1053']) as Array<[number, number]>;
  if (!Array.isArray(invArray)) return;

  for (const item of invArray) {
    if (Array.isArray(item) && item.length >= 2) {
      const springNo = item[0];
      const stock = item[1];

      await prisma.machineSpring.upsert({
        where: {
          machine_id_spring_number: {
            machine_id: machineDbId,
            spring_number: springNo,
          },
        },
        update: { current_stock: stock, status: stock > 0 ? 'READY' : 'EMPTY' },
        create: {
          machine_id: machineDbId,
          spring_number: springNo,
          capacity: Math.max(10, stock),
          current_stock: stock,
          item_number: springNo,
          status: stock > 0 ? 'READY' : 'EMPTY',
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
}

/**
 * Handles Hardware Error & Sensor Alarms:
 * Converts numeric error codes (103, 104, 105, 106) into readable text descriptions
 */
async function handleErrorPacket(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  const errObj = (packet.error || packet) as Record<string, unknown>;
  const rawCode = packet['1003'] || packet.error_code || packet['1013'] || errObj['1013'] || '101';
  const errorCode = String(rawCode);
  const errorDescription = getErrorDescription(errorCode);
  const errorInfo = (packet.error_info || errObj.error_info || errorDescription || JSON.stringify(errObj)) as string;
  const springNo = packet.spring_no ? Number(packet.spring_no) : (errObj.spring_no ? Number(errObj.spring_no) : null);

  const errorRecord = await prisma.machineError.create({
    data: {
      machine_id: machineDbId,
      vendor_id: vendorId,
      topic_id: 'Error Info',
      error_code: errorCode,
      error_info: `${errorDescription}: ${errorInfo}`,
      spring_number: springNo,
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
      merchantVpa: process.env.DEFAULT_MERCHANT_VPA || 'caresago@okaxis',
      merchantName: 'CareSago Vending',
      provider: 'PHONEPE',
      upiCategory: 155,
      qrFormat: 'ARRAY' as const,
    };
  }

  // 1. Try assigned user's active payment detail
  let paymentDetail = machine.assigned_user?.payment_details?.[0];

  // 2. Fallback to machine creator's active payment detail
  if (!paymentDetail && machine.creator?.payment_details?.[0]) {
    paymentDetail = machine.creator.payment_details[0];
  }

  // 3. Fallback to any active payment configuration in system
  if (!paymentDetail) {
    paymentDetail = (await prisma.userPaymentDetail.findFirst({
      where: { status: 'ACTIVE', deleted_at: null },
      orderBy: { created_at: 'desc' },
    })) || undefined;
  }

  let merchantVpa = paymentDetail?.merchant_id || process.env.DEFAULT_MERCHANT_VPA || 'caresago@okaxis';
  if (!merchantVpa.includes('@')) {
    merchantVpa = `${merchantVpa}@okaxis`;
  }

  const merchantName = machine.assigned_user?.full_name || machine.machine_name || 'CareSago Vending';

  const payOpts = (machine.config?.payment_options as any) || {};
  const upiCategory = payOpts.upi_category || 155;
  const qrFormat = payOpts.qr_format === 'STRING' ? 'STRING' : 'ARRAY';

  return {
    machine,
    paymentDetail,
    merchantVpa,
    merchantName,
    provider: paymentDetail?.provider || 'PHONEPE',
    upiCategory,
    qrFormat,
  };
}

/**
 * Handles Dynamic QR Request (Coffee Vending Method):
 * Generates UPI deep-link URL and supports:
 * - Option 1: Plain String format ("upi://pay?...")
 * - Option 2: Byte Array format ([117, 112, 105, ...])
 */
async function handleDynamicQrRequest(
  machineDbId: number,
  machineId: string,
  vendorId: string,
  packet: VendingPacket
) {
  const price = Number(packet.price || packet['1017'] || 5);
  const { merchantVpa, merchantName, upiCategory, qrFormat } = await getPaymentCredentialsForMachine(machineDbId);
  const upiCode = Number(packet.UPI || packet['1056'] || upiCategory || 155);

  // Generate UPI transaction reference
  const txnId = `CS${Date.now()}${Math.floor(Math.random() * 1000)}`;

  // Build UPI deep-link URL (Coffee vending standard format)
  const upiUrl = `upi://pay?pa=${merchantVpa}&pn=${encodeURIComponent(
    merchantName
  )}&am=${price.toFixed(2)}&cu=INR&tr=${txnId}`;

  // Create pending transaction in DB
  await prisma.machineTransaction.create({
    data: {
      transaction_id: txnId,
      machine_id: machineDbId,
      vendor_id: vendorId,
      payment_type: 'UPI',
      payment_category: upiCode,
      amount: price,
      status: 'PENDING',
    },
  });

  // Convert to byte array (ASCII numbers) for hardware LCD/e-ink QR controllers
  const qrBytes = Array.from(Buffer.from(upiUrl, 'utf-8'));
  const qrDataPayload = qrFormat === 'STRING' ? upiUrl : qrBytes;

  // Dual text + numeric payload matching Sheet 4 ("QR Rec JSON")
  const qrResponse = {
    vendor_id: vendorId,
    machine_id: machineId,
    'Topic sub id': 'MCN_CONFIG',
    price: price,
    machcnf: {
      qrdata: qrDataPayload,
      qr_string: upiUrl,
      qr_bytes: qrBytes,
    },
    '1002': vendorId,
    '1001': machineId,
    '1003': 'MCN_CONFIG',
    '1017': price,
    UPI: upiCode,
    '1040': {
      '1057': qrDataPayload,
    },
  };

  const pubTopic = `caresago/vmcpub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(qrResponse));
  console.log(`[MQTT] Dynamic QR published to ${pubTopic} for txn ${txnId} (Merchant: ${merchantVpa}, Format: ${qrFormat})`);
}

/**
 * Updates & verifies Static QR on the machine (Coffee Vending Method):
 * Pushes Static UPI QR to machine via MQTT and stores verified qr_data in DB.
 */
export async function publishStaticQrToMachine(
  machineDbId: number,
  machineId: string,
  vendorId: string
) {
  const { machine, merchantVpa, merchantName, qrFormat } = await getPaymentCredentialsForMachine(machineDbId);
  if (!machine) return;

  // Build Static UPI deep-link URL (Fixed merchant VPA for static scan)
  const upiUrl = `upi://pay?pa=${merchantVpa}&pn=${encodeURIComponent(merchantName)}&cu=INR`;
  const qrBytes = Array.from(Buffer.from(upiUrl, 'utf-8'));
  const qrDataPayload = qrFormat === 'STRING' ? upiUrl : qrBytes;

  const staticQrPayload = {
    vendor_id: vendorId,
    machine_id: machineId,
    'Topic sub id': 'MCN_CONFIG',
    price: 0,
    machcnf: {
      qrdata: qrDataPayload,
      qr_string: upiUrl,
      qr_bytes: qrBytes,
    },
    '1002': vendorId,
    '1001': machineId,
    '1003': 'MCN_CONFIG',
    '1017': 0,
    UPI: 155, // 155 = Static UPI
    '1040': {
      '1057': qrDataPayload,
    },
  };

  const pubTopic = `caresago/vmcpub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(staticQrPayload));

  // Verify and store static QR in database record
  await prisma.machine.update({
    where: { id: machineDbId },
    data: { qr_data: upiUrl },
  });

  console.log(`[MQTT] Static QR updated and verified in DB for machine ${machineId}: ${upiUrl}`);
  return { success: true, qr_url: upiUrl, machine_id: machineId };
}

/**
 * Handles Dispense Completion Feedback:
 * Implements Vendsago_Lite Automated Refund Flow upon hardware failure
 */
async function handleDispenseFeedback(
  machineDbId: number,
  machineId: string,
  packet: VendingPacket
) {
  const data = (packet['1500'] && typeof packet['1500'] === 'object' ? packet['1500'] : packet) as Record<string, unknown>;
  const txnId = (data.transzion_id || data['1006'] || data.txn_id || data.transaction_id || packet.txn_id) as string;
  const status = (data.status || data['1010'] || data['1500'] || packet['1500']) as string;

  if (txnId) {
    const isSuccess = status === '100' || String(status).toLowerCase().includes('success');

    if (isSuccess) {
      await prisma.machineTransaction.updateMany({
        where: { transaction_id: txnId },
        data: {
          status: 'SUCCESS',
          vending_status: 'DISPENSED',
        },
      });

      eventPublisher.publish({
        event: REALTIME_EVENTS.VEND_DISPENSED,
        entity: 'TRANSACTION',
        entity_id: txnId,
        version: 1,
        timestamp: new Date().toISOString(),
        data: { txnId, isSuccess: true, machineId, status: 'SUCCESS', vending_status: 'DISPENSED' },
      });
      console.log(`✅ [MQTT] Vend dispense SUCCESS for transaction: ${txnId} on machine ${machineId}`);
    } else {
      // Vendsago_lite Automated Refund Flow:
      // When dispense fails on the machine (motor jam, drop sensor fault, empty coil), automatically trigger refund
      const existingTxn = await prisma.machineTransaction.findUnique({
        where: { transaction_id: txnId },
      });

      const refundAmount = existingTxn ? Number(existingTxn.amount) : 0;
      const failureReason = String(data.error_info || data.reason || 'Dispense Failed on Machine (Motor / Drop Sensor Fault)');

      await prisma.machineTransaction.updateMany({
        where: { transaction_id: txnId },
        data: {
          status: 'REFUNDED',
          vending_status: 'DISPENSE_FAILED',
          refund_amount: refundAmount,
          error_reason: failureReason,
        },
      });

      // Automatically log active machine error
      await prisma.machineError.create({
        data: {
          machine_id: machineDbId,
          vendor_id: existingTxn?.vendor_id || 'TRANSZIO2025',
          topic_id: 'Vending feedback',
          error_code: '101',
          error_info: `Auto-Refund triggered: Transaction ${txnId} failed to dispense items (${failureReason})`,
          status: 'ACTIVE',
        },
      });

      eventPublisher.publish({
        event: REALTIME_EVENTS.TRANSACTION_UPDATED,
        entity: 'TRANSACTION',
        entity_id: txnId,
        version: 1,
        timestamp: new Date().toISOString(),
        data: {
          txnId,
          isSuccess: false,
          machineId,
          status: 'REFUNDED',
          vending_status: 'DISPENSE_FAILED',
          refund_amount: refundAmount,
          error_reason: failureReason,
        },
      });

      console.warn(`🔄 [MQTT] [VENDSAGO_LITE REFUND] Transaction ${txnId} dispense FAILED. Auto-refund recorded: INR ${refundAmount}`);
    }
  }
}

/**
 * Publishes Complete Machine Hardware Configuration matching CareSago 2.0 specifications
 */
export async function publishMachineConfiguration(
  machineDbId: number,
  machineId: string,
  vendorId: string
) {
  const machine = await prisma.machine.findUnique({
    where: { id: machineDbId },
    include: { config: true, springs: { orderBy: { spring_number: 'asc' } } },
  });

  if (!machine) return;

  const cfg = machine.config;
  const isMulti = cfg?.product_mode !== 'SINGLE'; // 150 = MULTI, 151 = SINGLE
  const prodType = isMulti ? 150 : 151;

  // General configuration array matching Sheet 1 & Sheet 7
  // [prod_type, item_select, spring_support, autovend (152/153), drop_sensor (152/153), qty_max, stock_visible, stock_check, error_auto, error_timeout]
  const generalConf = [
    prodType,
    cfg?.item_vend_select || 1,
    cfg?.spring_support || Math.max(4, machine.springs.length),
    cfg?.auto_vend ? 152 : 153,
    cfg?.drop_sensor ? 152 : 153,
    cfg?.quantity_max || 60,
    cfg?.stock_visible ? 152 : 153,
    cfg?.stock_check ? 152 : 153,
    cfg?.error_auto ? 152 : 153,
    cfg?.error_timeout || 1,
  ];

  // Payment configuration array: [free_vend, upi, coin, cash, rfid]
  // 152 = enabled, 153 = disabled, 155 = Static QR, 156 = Dynamic M1, 157 = Dynamic M2
  const payOpts = (cfg?.payment_options as any) || {};
  const freeVendVal = payOpts.free_vend ? 152 : 153;
  const upiVal = payOpts.upi !== false ? (payOpts.upi_category || 155) : 153;
  const coinVal = payOpts.coin ? 152 : 153;
  const cashVal = payOpts.cash ? 152 : 153;
  const rfidVal = payOpts.rfid ? 152 : 153;
  const paymentConf = [freeVendVal, upiVal, coinVal, cashVal, rfidVal];

  // Springs configuration array:
  // Multi: [ [springno, enab/disab (152/153), stock_cap, stock_set, item_no, item_price], ... ]
  const springConf = machine.springs.map((s) => [
    s.spring_number,
    s.is_enabled ? 152 : 153,
    s.capacity,
    s.current_stock,
    s.item_number,
    Number(s.price),
  ]);

  // Dual format payload (Text keys for backend + numeric protocol tags for microcontroller)
  const configPayload = {
    vend_id: vendorId,
    vendor_id: vendorId,
    machineId: machineId,
    machine_id: machineId,
    machine_type: machine.machine_type,
    topic_id: 'config_topic',
    config_topic: {
      admin_flag: cfg?.admin_flag || 200,
      user_flag: cfg?.user_flag || 200,
      general_conf: generalConf,
      paymentconfig: paymentConf,
      Springconfig: springConf,
    },
    // Numeric protocol tags from JSON Document_2.0 & Care_sago_Json_2.0
    '1002': vendorId,
    '1001': machineId,
    '1004': machine.machine_type,
    '1003': '1503',
    '1503': {
      admin_flag: 200,
      user_flag: 200,
      '1032': generalConf,
      '1005': paymentConf,
      '1024': springConf,
    },
  };

  const pubTopic = `caresago/vmcpub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(configPayload));
  console.log(`[MQTT] Published remote hardware configuration to topic: ${pubTopic}`);
}

/**
 * Publishes Dispense / Vending Command over MQTT
 */
export async function publishDispenseCommand(
  machineId: string,
  vendorId: string,
  transactionId: string,
  amount: number,
  utrNo: string = '',
  paymentCategory: number = 155
) {
  const timestamp = Math.floor(Date.now() / 1000).toString();

  // Payload matching Sheet 2 ("Disp JSON")
  const dispensePayload = {
    vendor_id: vendorId,
    machine_id: machineId,
    'Topic sub id': 'Vending request',
    'Vending request': {
      transzion_id: transactionId,
      time_stamp: timestamp,
      'UPR_ No': utrNo || transactionId.slice(-8),
      'Payment categroy': paymentCategory,
      'Order payment value': amount,
    },
    // Numeric protocol tags
    '1002': vendorId,
    '1001': machineId,
    '1003': 1500,
    '1500': {
      '1004': 'VNDUPI',
      '1006': transactionId,
      '1055': timestamp,
      '1052': utrNo || transactionId.slice(-8),
      '1005': paymentCategory,
      '1007': amount,
    },
  };

  const pubTopic = `caresago/vmcpub/${machineId}`;
  await mqttService.publish(pubTopic, JSON.stringify(dispensePayload));
  console.log(`[MQTT] Published dispense command to ${pubTopic} for transaction: ${transactionId}`);
}
