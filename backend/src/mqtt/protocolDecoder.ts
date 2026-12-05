/**
 * CareSago 2.0 MQTT Protocol Decoder & Encoder
 * Derived from specifications in Care_sago_Json_2.0.xlsx and JSON Document_2.0.docx
 * Converts compact numeric tags into human-readable text for Backend, DB, Logs & UI.
 */

export const PROTOCOL_KEYS: Record<string, string> = {
  '1000': 'status',
  '1001': 'device_id',
  '1002': 'vendor_id',
  '1003': 'topic_id',
  '1004': 'machine_type',
  '1005': 'payment_category',
  '1006': 'transaction_id',
  '1007': 'order_payment_value',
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
  '1020': 'stock_in_spring',
  '1021': 'item_id',
  '1022': 'spring_number',
  '1023': 'spgall',
  '1024': 'spring_config',
  '1025': 'dspsen',
  '1026': 'upi_status',
  '1027': 'coin_status',
  '1028': 'cash_status',
  '1029': 'machine_status',
  '1030': 'quantity_max',
  '1031': 'item_max',
  '1032': 'gencnf',
  '1033': 'access_id_rfid',
  '1034': 'daily_limit_rfid',
  '1035': 'monthly_limit_rfid',
  '1036': 'validity_rfid',
  '1037': 'motor_feedback_check',
  '1038': 'stock_check',
  '1039': 'stock_visible',
  '1040': 'machcnf',
  '1050': 'admin_flag',
  '1051': 'user_flag',
  '1052': 'utr_number',
  '1053': 'invcnf',
  '1054': 'data_invalidity',
  '1055': 'timestamp',
  '1056': 'upi',
  '1057': 'qr_data',
  '1058': 'drop_sensor_status',
  '1500': 'vending_feedback',
  '1501': 'vending_status_update',
  '1502': 'heartbeat',
  '1503': 'configuration',
  '1504': 'error_info',
  '1505': 'flag_only_set',
  '1506': 'id_validation_rfid',
  '1507': 'validation_response_rfid',
  '1508': 'items_dispensed_rfid',
  '1509': 'inventory_json',
  '1510': 'mcn_config',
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
  152: 'ENABLE',
  153: 'DISABLE',
  155: 'STATIC_MONO',
  156: 'DYNAMIC_M1_HEX_MONO',
  157: 'DYNAMIC_M2_STRING_COLOR',
  158: 'STATIC_COLOR',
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
  155: 'Static Mono',
  156: 'Dynamic M1 Hex/Mono',
  157: 'Dynamic M2 String/Color',
  158: 'Static Color',
};

export const ERROR_CODE_DESCRIPTIONS: Record<string | number, string> = {
  '100': 'Success',
  '101': 'Failed',
  '102': 'Spring Ready(Stock available + No Error)',
  '103': 'Motor Error',
  '104': 'Motor Error + Drop sensor Error',
  '105': 'No Stock',
  '106': 'No Stock + Drop sensor Error',
  '107': 'Access ID valid',
  '108': 'Access ID Invalid',
  '109': 'Limit over',
  '200': 'Machine on',
  '201': 'Machine off',
};

export type PacketType =
  | 'BOOT'
  | 'HEARTBEAT'
  | 'CONFIG_ACK'
  | 'INVENTORY'
  | 'ERROR'
  | 'QR_REQUEST'
  | 'VENDING_FEEDBACK'
  | 'VENDING_STATUS_UPDATE'
  | 'RFID_VALIDATION'
  | 'RFID_DISPENSE'
  | 'FLAG_UPDATE'
  | 'ACKNOWLEDGEMENT'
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
    rawJson['Vendor ID'] ||
      rawJson['Vendor_id'] ||
      rawJson['vendor_id'] ||
      rawJson.vendor_id ||
      rawJson.vend_id ||
      rawJson['1002'] ||
      'TRANSZIO2025'
  );

  let machineId = String(
    rawJson['Device ID'] ||
      rawJson['device_id'] ||
      rawJson['Device_id'] ||
      rawJson['DeviceID'] ||
      rawJson['deviceid'] ||
      rawJson['Machine ID'] ||
      rawJson.machine_id ||
      rawJson.machineId ||
      rawJson['1001'] ||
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

  // 1. Heartbeat (1502) - Check first so heartbeat with Status: 200 is not misidentified as BOOT
  if (
    rawJson['1003'] === 1502 ||
    rawJson['1003'] === '1502' ||
    rawJson['Topic sub id'] === 'Heartbeat' ||
    rawJson.topic_id === 'heartbeat' ||
    rawJson['1502'] ||
    rawJson.Heartbeat
  ) {
    packetType = 'HEARTBEAT';
    summary = `Machine ${machineId} periodic heartbeat received.`;
  }
  // 2. Configuration Acknowledgement (1503)
  else if (
    rawJson['1003'] === '1503' ||
    rawJson['1003'] === 1503 ||
    rawJson.topic_id === 'config_topic' ||
    rawJson['Topic sub id'] === 'Configuration' ||
    rawJson.config_topic ||
    rawJson['1503']
  ) {
    packetType = 'CONFIG_ACK';
    summary = `Machine ${machineId} acknowledged remote configuration update.`;
  }
  // 3. Boot Request (e.g. {"Vendor ID": "TRANSZIO2025", "Device ID": "TESTINGTZ009", "Status": 200})
  else if (
    rawJson.Status === 200 ||
    rawJson.Status === '200' ||
    rawJson['Status'] === 200 ||
    rawJson['Status'] === '200' ||
    rawJson.status === 200 ||
    rawJson.status === '200' ||
    rawJson['1000'] === 200 ||
    rawJson['1000'] === '200' ||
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
  // 4. Inventory Telemetry (1509 or 1053)
  else if (
    rawJson['Topic sub id'] === 'Inventry Json' ||
    rawJson['1003'] === 1509 ||
    rawJson['1003'] === '1509' ||
    rawJson.invcnf ||
    rawJson['1053'] ||
    rawJson['1509']
  ) {
    packetType = 'INVENTORY';
    summary = `Machine ${machineId} stock coil counts reported.`;
  }
  // 5. Error Alarm (1504)
  else if (
    rawJson['Topic sub id'] === 'Error Info' ||
    rawJson['1003'] === 'Error Info' ||
    rawJson['1003'] === 1504 ||
    rawJson['1003'] === '1504' ||
    rawJson.error ||
    rawJson['1504']
  ) {
    packetType = 'ERROR';
    summary = `Machine ${machineId} hardware fault or sensor alarm detected.`;
  }
  // 6. Payment QR ACK (1510: 100) or General Board Acknowledgement (TP008 / 1008)
  else if (
    rawJson['1510'] === 100 ||
    rawJson['1510'] === '100' ||
    rawJson['1003'] === 'TP008' ||
    rawJson['1003'] === '1008' ||
    rawJson['1003'] === 1008 ||
    rawJson['CF004'] === 'TP008' ||
    rawJson['TP008'] !== undefined ||
    rawJson.Acknowledgement !== undefined
  ) {
    packetType = 'ACKNOWLEDGEMENT';
    summary = `Machine ${machineId} board acknowledgement received.`;
  }
  // 7. Dynamic QR Request (1510: MCN_CONFIG) - ignore echoed server QR responses containing 1056 upi:// or byte array
  else if (
    (rawJson['Topic sub id'] === 'MCN_CONFIG' ||
      rawJson['1003'] === 'MCN_CONFIG' ||
      rawJson['1003'] === 1510 ||
      rawJson['1003'] === '1510' ||
      (rawJson['1510'] && typeof rawJson['1510'] === 'object') ||
      rawJson.price !== undefined ||
      rawJson['1017'] !== undefined) &&
    !Array.isArray(rawJson['1056']) &&
    !(typeof rawJson['1056'] === 'string' && rawJson['1056'].startsWith('upi://'))
  ) {
    packetType = 'QR_REQUEST';
    summary = `Machine ${machineId} requested dynamic UPI QR code for vend.`;
  }
  // 8. Dispense / Vending Feedback (1500)
  else if (
    rawJson['Topic sub id'] === 'Vending feedback' ||
    rawJson['1003'] === 1500 ||
    rawJson['1003'] === '1500' ||
    rawJson['1500'] ||
    rawJson['1008'] !== undefined ||
    rawJson['1013'] !== undefined
  ) {
    packetType = 'VENDING_FEEDBACK';
    summary = `Machine ${machineId} dispense feedback reported.`;
  }
  // 9. Vending Status Update (1501)
  else if (
    rawJson['Topic sub id'] === 'Vending status update' ||
    rawJson['1003'] === 1501 ||
    rawJson['1003'] === '1501' ||
    rawJson['1501']
  ) {
    packetType = 'VENDING_STATUS_UPDATE';
    summary = `Machine ${machineId} vending status progress update.`;
  }
  // 10. Admin/User Flag Set (1505)
  else if (
    rawJson['Topic sub id'] === 'admin/user flag only set' ||
    rawJson['1003'] === 1505 ||
    rawJson['1003'] === '1505' ||
    rawJson['1505']
  ) {
    packetType = 'FLAG_UPDATE';
    summary = `Machine ${machineId} admin/user flag update received.`;
  }
  // 11. RFID ID Validation (1506)
  else if (
    rawJson['Topic sub id'] === 'id validation (RFID)' ||
    rawJson['1003'] === 1506 ||
    rawJson['1003'] === '1506' ||
    rawJson['1506']
  ) {
    packetType = 'RFID_VALIDATION';
    summary = `Machine ${machineId} RFID card ID validation request.`;
  }
  // 12. RFID Items Dispensed (1508)
  else if (
    rawJson['Topic sub id'] === 'items dispensed (RFID)' ||
    rawJson['1003'] === 1508 ||
    rawJson['1003'] === '1508' ||
    rawJson['1508']
  ) {
    packetType = 'RFID_DISPENSE';
    summary = `Machine ${machineId} RFID item dispensed confirmation.`;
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
