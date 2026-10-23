export interface PermissionItem {
  id: number;
  permission_name: string;
  permission_code: string;
  module_name?: string | null;
  module?: string | null;
  description?: string | null;
  is_system_permission?: boolean;
  status: 'ACTIVE' | 'INACTIVE';
  created_at?: string;
  updated_at?: string;
}
