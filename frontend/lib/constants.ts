export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
export const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:5000/ws';

export const PERMISSIONS = {
  // Auth
  AUTH_LOGIN: 'AUTH_LOGIN',
  AUTH_LOGOUT: 'AUTH_LOGOUT',

  // User Management
  USER_VIEW: 'USER_VIEW',
  USER_CREATE: 'USER_CREATE',
  USER_UPDATE: 'USER_UPDATE',
  USER_DELETE: 'USER_DELETE',
  USER_STATUS: 'USER_STATUS',

  // Role Management
  ROLE_VIEW: 'ROLE_VIEW',
  ROLE_CREATE: 'ROLE_CREATE',
  ROLE_UPDATE: 'ROLE_UPDATE',
  ROLE_DELETE: 'ROLE_DELETE',
  ROLE_ASSIGN: 'ROLE_ASSIGN',

  // Permission Management
  PERMISSION_VIEW: 'PERMISSION_VIEW',
  PERMISSION_CREATE: 'PERMISSION_CREATE',
  PERMISSION_UPDATE: 'PERMISSION_UPDATE',
  PERMISSION_DELETE: 'PERMISSION_DELETE',
  PERMISSION_ASSIGN: 'PERMISSION_ASSIGN',

  // Session Management
  SESSION_VIEW: 'SESSION_VIEW',
  SESSION_REVOKE: 'SESSION_REVOKE',

  // Audit & Logs
  AUDIT_VIEW: 'AUDIT_VIEW',
  LOG_VIEW: 'LOG_VIEW',
  HISTORY_VIEW: 'HISTORY_VIEW',

  // Dashboard & Settings
  DASHBOARD_VIEW: 'DASHBOARD_VIEW',
  SETTINGS_VIEW: 'SETTINGS_VIEW',
  SETTINGS_UPDATE: 'SETTINGS_UPDATE',

  // Payment Details
  PAYMENT_VIEW: 'PAYMENT_VIEW',
  PAYMENT_CREATE: 'PAYMENT_CREATE',
  PAYMENT_UPDATE: 'PAYMENT_UPDATE',
  PAYMENT_DELETE: 'PAYMENT_DELETE',
  PAYMENT_SECRET_VIEW: 'PAYMENT_SECRET_VIEW',
  PAYMENT_CONFIG_VIEW: 'PAYMENT_VIEW',
  PAYMENT_CONFIG_CREATE: 'PAYMENT_CREATE',
  PAYMENT_CONFIG_UPDATE: 'PAYMENT_UPDATE',
  PAYMENT_CONFIG_DELETE: 'PAYMENT_DELETE',
  PAYMENT_CONFIG_SECRET_VIEW: 'PAYMENT_SECRET_VIEW',

  // Machine Management
  MACHINE_VIEW: 'MACHINE_VIEW',
  MACHINE_CREATE: 'MACHINE_CREATE',
  MACHINE_UPDATE: 'MACHINE_UPDATE',
  MACHINE_DELETE: 'MACHINE_DELETE',
  MACHINE_CONFIG: 'MACHINE_CONFIG',

  // Product Management
  PRODUCT_VIEW: 'PRODUCT_VIEW',
  PRODUCT_CREATE: 'PRODUCT_CREATE',
  PRODUCT_UPDATE: 'PRODUCT_UPDATE',
  PRODUCT_DELETE: 'PRODUCT_DELETE',

  // Inventory & Spring Slots
  INVENTORY_VIEW: 'INVENTORY_VIEW',
  INVENTORY_UPDATE: 'INVENTORY_UPDATE',
  INVENTORY_REFILL: 'INVENTORY_REFILL',

  // Transactions & Vending Logs
  TRANSACTION_VIEW: 'TRANSACTION_VIEW',
  TRANSACTION_REFUND: 'TRANSACTION_REFUND',

  // Errors & Alarms
  ERROR_VIEW: 'ERROR_VIEW',
  ERROR_RESOLVE: 'ERROR_RESOLVE',

  // MQTT & Hardware Commands
  MQTT_MANAGE: 'MQTT_MANAGE',
  MQTT_DISPENSE: 'MQTT_DISPENSE',
} as const;

export const SESSION_STORAGE_KEYS = {
  TOKEN: 'caresago_auth_token',
  BROWSER_ID: 'caresago_browser_id',
  USER: 'caresago_user_profile',
};

export const SESSION_CHANNEL_NAME = 'caresago_session_channel';
export const AUTH_COOKIE_NAME = 'caresago_auth_token';

export const DEFAULT_HEARTBEAT_SECONDS = 60;
export const HEARTBEAT_GRACE_SECONDS = 10;

/**
 * Dynamic machine online threshold based on General Config heartbeat_time:
 * (heartbeat_time + 10) seconds in milliseconds.
 * Example: 30s heartbeat -> 40s online window.
 */
export function getHeartbeatTimeoutMs(heartbeatTimeSeconds?: number | null): number {
  const hbSeconds =
    heartbeatTimeSeconds !== undefined && heartbeatTimeSeconds !== null && heartbeatTimeSeconds > 0
      ? heartbeatTimeSeconds
      : DEFAULT_HEARTBEAT_SECONDS;
  return (hbSeconds + HEARTBEAT_GRACE_SECONDS) * 1000;
}

export function isMachineHeartbeatLive(
  lastHeartbeat?: string | Date | null,
  status?: string | null,
  heartbeatTimeSeconds?: number | null,
  nowMs: number = Date.now()
): boolean {
  if (status === 'INACTIVE' || status === 'DISABLED' || status === 'OFFLINE') return false;
  if (!lastHeartbeat) return false;
  return nowMs - new Date(lastHeartbeat).getTime() < getHeartbeatTimeoutMs(heartbeatTimeSeconds);
}

const SPRING_ERROR_LABELS: Record<string, string> = {
  MOTOR_ERROR: 'Motor Error',
  MOTOR_DROP_SENSOR_ERROR: 'Motor & Sensor Error',
  DROP_SENSOR_ERROR: 'Drop Sensor Error',
  FAULT: 'Fault',
};

export function isSpringErrorStatus(status?: string | null): boolean {
  if (!status) return false;
  return Object.prototype.hasOwnProperty.call(SPRING_ERROR_LABELS, status.toUpperCase());
}

export function getSpringErrorLabel(status?: string | null): string {
  if (!status) return 'Fault';
  return SPRING_ERROR_LABELS[status.toUpperCase()] || 'Motor Error';
}
