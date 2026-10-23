/**
 * CareSago 2.0 MQTT Protocol Decoder & Encoder
 * Derived from specifications in Care_sago_Json_2.0.xlsx and JSON Document_2.0.docx
 * Converts compact numeric tags into human-readable text for Backend, DB, Logs & UI.
 */

export const PROTOCOL_KEYS: Record<string, string> = {
  '1000': 'status',
  '1001': 'machine_id',
  '1002': 'vendor_id',
  '1003': 'topic_id',
  '1004': 'machine_type',
  '1005': 'payment_category',
  '1006': 'transaction_id',
  '1007': 'amount',
  '1008': 'vending_status',
  '1009': 'current_stock',
  '1010': 'old_stock',
  '1011': 'dispensed_quantity',
  '1012': 'refund',
  '1013': 'spring_status',
  '1014': 'item_number',
  '1015': 'items_status',
  '1016': 'qty_per_vend',
  '1017': 'price',
  '1018': 'motor_status',
  '1019': 'spring_enabled',
  '1020': 'stock',
  '1021': 'item_id',
  '1022': 'spring_number',
  '1023': 'spring_all',
  '1024': 'spring_config',
  '1025': 'drop_sensor',
  '1026': 'upi_status',
  '1027': 'coin_status',
  '1028': 'cash_status',
  '1029': 'machine_status',
  '1030': 'quantity_max',
  '1031': 'item_max',
  '1032': 'general_config',
  '1033': 'access_id_rfid',
  '1034': 'daily_limit_rfid',
  '1035': 'monthly_limit_rfid',
  '1036': 'validity_rfid',
  '1037': 'auto_vend',
  '1038': 'stock_check',
  '1039': 'stock_visible',
  '1040': 'machine_config',
  '1050': 'admin_flag',
  '1051': 'user_flag',
  '1052': 'utr_number',
  '1053': 'inventory_config',
  '1054': 'access_type_rfid',
  '1055': 'timestamp',
  '1056': 'upi_category',
  '1057': 'qr_data',
  '1500': 'vending_feedback',
  '1501': 'vending_status_update',
  '1502': 'heartbeat',
  '1503': 'config_topic',
  '1504': 'error_info',
  '1505': 'machine_status_update',
  '1506': 'id_validation_rfid',
  '1507': 'validation_response_rfid',
  '1508': 'items_dispensed_rfid',
};

export const PROTOCOL_VALUES: Record<string | number, string> = {
  100: 'SUCCESS',
  101: 'FAILED',
  102: 'SPRING_READY',
  103: 'MOTOR_ERROR',
  104: 'MOTOR_DROP_SENSOR_ERROR',
  105: 'NO_STOCK',
  106: 'NO_STOCK_DROP_SENSOR_ERROR',
  107: 'ACCESS_ID_VALID',
  108: 'ACCESS_ID_INVALID',
  109: 'LIMIT_OVER',
  150: 'MULTI',
  151: 'SINGLE',
  152: 'ENABLED',
  153: 'DISABLED',
  155: 'UPI_STATIC',
  156: 'UPI_DYNAMIC_M1',
  157: 'UPI_DYNAMIC_M2',
  200: 'MACHINE_ON',
  201: 'MACHINE_OFF',
};

export const PAYMENT_TYPE_NAMES: Record<number, string> = {
  1: 'Coin',
  2: 'Cash',
  3: 'UPI',
  4: 'Coin + Cash',
  5: 'RFID',
  6: 'Barcode',
  7: 'BioMetric',
  153: 'Disabled',
  155: 'UPI Static',
  156: 'UPI Dynamic M1',
  157: 'UPI Dynamic M2',
};

export const ERROR_CODE_DESCRIPTIONS: Record<string | number, string> = {
  '100': 'Success / Normal',
  '101': 'Hardware / Sensor Failure',
  '102': 'Spring Ready (Stock available + No Error)',
  '103': 'Motor Error / Jammed Coil',
  '104': 'Motor Error + Drop Sensor Error',
  '105': 'No Stock / Spring Empty',
  '106': 'No Stock + Drop Sensor Error',
  '107': 'Access ID Valid',
  '108': 'Access ID Invalid',
  '109': 'Dispense Limit Exceeded',
  'E_HARDWARE_FAULT': 'General Hardware Fault',
};

export type PacketType =
  | 'BOOT'
  | 'HEARTBEAT'
  | 'CONFIG_ACK'
  | 'INVENTORY'
  | 'ERROR'
  | 'QR_REQUEST'
  | 'VENDING_FEEDBACK'
  | 'UNKNOWN';

export interface DecodedPacketResult {
  packetType: PacketType;
  machineId: string;
  vendorId: string;
  decoded: Record<string, unknown>;
  summary: string;
}

/**
 * Recursively decodes a raw JSON packet from the board into human-readable text fields
 */
export function decodePacketRecursively(val: unknown): unknown {
  if (val === null || val === undefined) return val;

  if (Array.isArray(val)) {
    return val.map((item) => decodePacketRecursively(item));
  }

  if (typeof val === 'object') {
    const res: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const textKey = PROTOCOL_KEYS[k] || k;
      res[textKey] = decodePacketRecursively(v);
    }
    return res;
  }

  // Value translation
  if (typeof val === 'number' || (typeof val === 'string' && /^\d+$/.test(val))) {
    const num = Number(val);
    if (PROTOCOL_VALUES[num]) {
      return PROTOCOL_VALUES[num];
    }
  }

  return val;
}

/**
 * Normalizes any incoming packet (numeric or text) into standard CareSago format
 */
export function parseAndNormalizePacket(topic: string, rawJson: Record<string, unknown>): DecodedPacketResult {
  const decoded = decodePacketRecursively(rawJson) as Record<string, unknown>;

  // Extract machineId and vendorId from packet or topic
  const vendorId = String(
    rawJson.vendor_id ||
      rawJson.vend_id ||
      rawJson['1002'] ||
      rawJson['Vendor ID'] ||
      rawJson['Vendor_id'] ||
      'TRANSZIO2025'
  );

  let machineId = String(
    rawJson.machine_id ||
      rawJson.machineId ||
      rawJson['1001'] ||
      rawJson['Machine ID'] ||
      rawJson['machineid'] ||
      ''
  );

  if (!machineId) {
    const parts = topic.split('/');
    const last = parts[parts.length - 1];
    if (last && last !== '+' && last !== 'vmcpub') {
      machineId = last;
    }
  }

  let packetType: PacketType = 'UNKNOWN';
  let summary = 'Generic Telemetry Packet';

  // 1. Boot Request
  if (
    rawJson.machsts ||
    rawJson['1029'] === 100 ||
    rawJson['1029'] === 200 ||
    rawJson['mach_sts'] === 1 ||
    decoded.machine_status === 'MACHINE_ON' ||
    decoded.machine_status === 'SUCCESS'
  ) {
    packetType = 'BOOT';
    summary = `Machine ${machineId} boot request received. Hardware online.`;
  }
  // 2. Heartbeat
  else if (
    rawJson['Topic sub id'] === 'Heartbeat' ||
    rawJson.topic_id === 'heartbeat' ||
    rawJson['1003'] === 1502 ||
    rawJson['1003'] === '1502' ||
    rawJson['1502'] ||
    rawJson.Heartbeat
  ) {
    packetType = 'HEARTBEAT';
    summary = `Machine ${machineId} periodic heartbeat received.`;
  }
  // 3. Configuration Acknowledgement
  else if (
    rawJson.topic_id === 'config_topic' ||
    rawJson['1003'] === '1503' ||
    rawJson['1003'] === 1503 ||
    rawJson.config_topic
  ) {
    packetType = 'CONFIG_ACK';
    summary = `Machine ${machineId} acknowledged remote configuration update.`;
  }
  // 4. Inventory Telemetry
  else if (rawJson.invcnf || rawJson['1053']) {
    packetType = 'INVENTORY';
    summary = `Machine ${machineId} stock coil counts reported.`;
  }
  // 5. Error Alarm
  else if (
    rawJson['Topic sub id'] === 'Error Info' ||
    rawJson['1003'] === 'Error Info' ||
    rawJson['1003'] === 1504 ||
    rawJson.error
  ) {
    packetType = 'ERROR';
    summary = `Machine ${machineId} hardware fault or sensor alarm detected.`;
  }
  // 6. Dynamic QR Request
  else if (
    rawJson['Topic sub id'] === 'MCN_CONFIG' ||
    rawJson['1003'] === 'MCN_CONFIG' ||
    rawJson.price ||
    rawJson['1017']
  ) {
    packetType = 'QR_REQUEST';
    summary = `Machine ${machineId} requested dynamic UPI QR code for vend.`;
  }
  // 7. Dispense / Vending Feedback
  else if (
    rawJson['Topic sub id'] === 'Vending feedback' ||
    rawJson['1003'] === 1500 ||
    rawJson['1003'] === '1500' ||
    rawJson['1500']
  ) {
    packetType = 'VENDING_FEEDBACK';
    summary = `Machine ${machineId} dispense feedback reported.`;
  }

  return {
    packetType,
    machineId,
    vendorId,
    decoded,
    summary,
  };
}

/**
 * Translates numeric payment category (e.g. 155, 156, 1) to human-readable string
 */
export function getPaymentCategoryName(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'UPI';
  return PAYMENT_TYPE_NAMES[code] || PROTOCOL_VALUES[code] || `Payment Mode (${code})`;
}

/**
 * Translates numeric error code (e.g. 103, 104) to human-readable description
 */
export function getErrorDescription(code: string | number | null | undefined): string {
  if (!code) return 'General Hardware Fault';
  const str = String(code);
  return ERROR_CODE_DESCRIPTIONS[str] || PROTOCOL_VALUES[code] || `Alarm Code ${code}`;
}
