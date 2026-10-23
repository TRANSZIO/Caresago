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

  // Payment Details (User & Super Admin)
  PAYMENT_VIEW: 'PAYMENT_VIEW',
  PAYMENT_CREATE: 'PAYMENT_CREATE',
  PAYMENT_UPDATE: 'PAYMENT_UPDATE',
  PAYMENT_DELETE: 'PAYMENT_DELETE',
  PAYMENT_SECRET_VIEW: 'PAYMENT_SECRET_VIEW',

  // Machine Management
  MACHINE_VIEW: 'MACHINE_VIEW',
  MACHINE_CREATE: 'MACHINE_CREATE',
  MACHINE_UPDATE: 'MACHINE_UPDATE',
  MACHINE_DELETE: 'MACHINE_DELETE',
  MACHINE_CONFIG: 'MACHINE_CONFIG',

  // Product Management (Multiple products per machine)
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

export type PermissionCode = typeof PERMISSIONS[keyof typeof PERMISSIONS];

export interface PermissionDefinition {
  module_name: string;
  permission_name: string;
  permission_code: PermissionCode;
  description: string;
}

export const INITIAL_PERMISSIONS: PermissionDefinition[] = [
  // Auth
  { module_name: 'AUTH', permission_name: 'Login', permission_code: PERMISSIONS.AUTH_LOGIN, description: 'User login authorization' },
  { module_name: 'AUTH', permission_name: 'Logout', permission_code: PERMISSIONS.AUTH_LOGOUT, description: 'User logout authorization' },

  // User
  { module_name: 'USER', permission_name: 'View Users', permission_code: PERMISSIONS.USER_VIEW, description: 'View user profiles and lists' },
  { module_name: 'USER', permission_name: 'Create User', permission_code: PERMISSIONS.USER_CREATE, description: 'Create new user accounts' },
  { module_name: 'USER', permission_name: 'Update User', permission_code: PERMISSIONS.USER_UPDATE, description: 'Update existing user profile and settings' },
  { module_name: 'USER', permission_name: 'Delete User', permission_code: PERMISSIONS.USER_DELETE, description: 'Deactivate or soft-delete user accounts' },
  { module_name: 'USER', permission_name: 'Change User Status', permission_code: PERMISSIONS.USER_STATUS, description: 'Lock, suspend or activate user status' },

  // Role
  { module_name: 'ROLE', permission_name: 'View Roles', permission_code: PERMISSIONS.ROLE_VIEW, description: 'View system and organizational roles' },
  { module_name: 'ROLE', permission_name: 'Create Role', permission_code: PERMISSIONS.ROLE_CREATE, description: 'Define and create custom roles' },
  { module_name: 'ROLE', permission_name: 'Update Role', permission_code: PERMISSIONS.ROLE_UPDATE, description: 'Modify role definitions and assigned permissions' },
  { module_name: 'ROLE', permission_name: 'Delete Role', permission_code: PERMISSIONS.ROLE_DELETE, description: 'Delete non-system roles' },
  { module_name: 'ROLE', permission_name: 'Assign Role', permission_code: PERMISSIONS.ROLE_ASSIGN, description: 'Assign roles to target users' },

  // Permission
  { module_name: 'PERMISSION', permission_name: 'View Permissions', permission_code: PERMISSIONS.PERMISSION_VIEW, description: 'View catalog of system permissions' },
  { module_name: 'PERMISSION', permission_name: 'Create Permission', permission_code: PERMISSIONS.PERMISSION_CREATE, description: 'Register new permissions' },
  { module_name: 'PERMISSION', permission_name: 'Update Permission', permission_code: PERMISSIONS.PERMISSION_UPDATE, description: 'Update permission metadata' },
  { module_name: 'PERMISSION', permission_name: 'Delete Permission', permission_code: PERMISSIONS.PERMISSION_DELETE, description: 'Remove non-system permissions' },
  { module_name: 'PERMISSION', permission_name: 'Assign Permission', permission_code: PERMISSIONS.PERMISSION_ASSIGN, description: 'Directly override and assign permissions to users' },

  // Session
  { module_name: 'SESSION', permission_name: 'View Sessions', permission_code: PERMISSIONS.SESSION_VIEW, description: 'View active logins and session details' },
  { module_name: 'SESSION', permission_name: 'Revoke Session', permission_code: PERMISSIONS.SESSION_REVOKE, description: 'Terminate active user sessions remotely' },

  // Audit & Logs
  { module_name: 'AUDIT', permission_name: 'View Audit Logs', permission_code: PERMISSIONS.AUDIT_VIEW, description: 'Access audit logs and user login histories' },
  { module_name: 'LOG', permission_name: 'View System Logs', permission_code: PERMISSIONS.LOG_VIEW, description: 'View system technical event logs' },
  { module_name: 'HISTORY', permission_name: 'View Entity History', permission_code: PERMISSIONS.HISTORY_VIEW, description: 'View granular database mutation changelogs' },

  // Dashboard & Settings
  { module_name: 'DASHBOARD', permission_name: 'View Dashboard', permission_code: PERMISSIONS.DASHBOARD_VIEW, description: 'Access dashboard analytics and status counts' },
  { module_name: 'SETTINGS', permission_name: 'View Settings', permission_code: PERMISSIONS.SETTINGS_VIEW, description: 'View application configuration parameters' },
  { module_name: 'SETTINGS', permission_name: 'Update Settings', permission_code: PERMISSIONS.SETTINGS_UPDATE, description: 'Update platform settings' },

  // Payment Details
  { module_name: 'PAYMENT', permission_name: 'View Payment Details', permission_code: PERMISSIONS.PAYMENT_VIEW, description: 'View user payment gateway configurations' },
  { module_name: 'PAYMENT', permission_name: 'Create Payment Details', permission_code: PERMISSIONS.PAYMENT_CREATE, description: 'Configure payment gateway credentials' },
  { module_name: 'PAYMENT', permission_name: 'Update Payment Details', permission_code: PERMISSIONS.PAYMENT_UPDATE, description: 'Update payment gateway credentials' },
  { module_name: 'PAYMENT', permission_name: 'Delete Payment Details', permission_code: PERMISSIONS.PAYMENT_DELETE, description: 'Delete payment gateway credentials' },
  { module_name: 'PAYMENT', permission_name: 'Reveal Payment Secrets', permission_code: PERMISSIONS.PAYMENT_SECRET_VIEW, description: 'Verify password and view decrypted payment secrets' },

  // Machine Management
  { module_name: 'MACHINE', permission_name: 'View Machines', permission_code: PERMISSIONS.MACHINE_VIEW, description: 'View vending machine telemetry, status and inventory' },
  { module_name: 'MACHINE', permission_name: 'Create Machine', permission_code: PERMISSIONS.MACHINE_CREATE, description: 'Register new vending machine hardware' },
  { module_name: 'MACHINE', permission_name: 'Update Machine', permission_code: PERMISSIONS.MACHINE_UPDATE, description: 'Modify machine parameters and assignments' },
  { module_name: 'MACHINE', permission_name: 'Delete Machine', permission_code: PERMISSIONS.MACHINE_DELETE, description: 'Decommission or delete vending machines' },
  { module_name: 'MACHINE', permission_name: 'Configure Machine', permission_code: PERMISSIONS.MACHINE_CONFIG, description: 'Sync remote general and spring coil hardware configurations' },

  // Products
  { module_name: 'PRODUCT', permission_name: 'View Products', permission_code: PERMISSIONS.PRODUCT_VIEW, description: 'View catalog of vending products' },
  { module_name: 'PRODUCT', permission_name: 'Create Product', permission_code: PERMISSIONS.PRODUCT_CREATE, description: 'Create new vending product records' },
  { module_name: 'PRODUCT', permission_name: 'Update Product', permission_code: PERMISSIONS.PRODUCT_UPDATE, description: 'Update product prices and metadata' },
  { module_name: 'PRODUCT', permission_name: 'Delete Product', permission_code: PERMISSIONS.PRODUCT_DELETE, description: 'Remove or archive vending products' },

  // Inventory
  { module_name: 'INVENTORY', permission_name: 'View Inventory', permission_code: PERMISSIONS.INVENTORY_VIEW, description: 'View real-time spring stock levels and capacity' },
  { module_name: 'INVENTORY', permission_name: 'Update Inventory', permission_code: PERMISSIONS.INVENTORY_UPDATE, description: 'Manually adjust coil stock counts and capacity' },
  { module_name: 'INVENTORY', permission_name: 'Refill Inventory', permission_code: PERMISSIONS.INVENTORY_REFILL, description: 'Log stock replenishment and reset coil counts' },

  // Transactions
  { module_name: 'TRANSACTION', permission_name: 'View Transactions', permission_code: PERMISSIONS.TRANSACTION_VIEW, description: 'View customer purchase logs and payment records' },
  { module_name: 'TRANSACTION', permission_name: 'Refund Transaction', permission_code: PERMISSIONS.TRANSACTION_REFUND, description: 'Authorize manual or automated transaction refunds' },

  // Errors & Alarms
  { module_name: 'ERROR', permission_name: 'View Machine Errors', permission_code: PERMISSIONS.ERROR_VIEW, description: 'View hardware sensor alarms and motor errors' },
  { module_name: 'ERROR', permission_name: 'Resolve Machine Error', permission_code: PERMISSIONS.ERROR_RESOLVE, description: 'Clear alarms and resolve machine errors' },

  // MQTT & Hardware Commands
  { module_name: 'MQTT', permission_name: 'Manage MQTT IoT', permission_code: PERMISSIONS.MQTT_MANAGE, description: 'View and control MQTT broker telemetry channels' },
  { module_name: 'MQTT', permission_name: 'Trigger Dispense', permission_code: PERMISSIONS.MQTT_DISPENSE, description: 'Publish remote test vend and dispense commands to board' },
];
