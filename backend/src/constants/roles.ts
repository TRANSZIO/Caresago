export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  OPERATOR: 'OPERATOR',
  TECHNICIAN: 'TECHNICIAN',
} as const;

export const DEFAULT_ROLES = [
  {
    role_name: 'Super Administrator',
    role_code: 'SUPER_ADMIN',
    description: 'Unrestricted system-wide authority across all modules and tenants',
    is_system_role: true,
  },
];
