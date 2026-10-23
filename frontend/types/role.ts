export interface RoleItem {
  id: number;
  role_id?: string;
  role_name: string;
  role_code?: string;
  is_system_role?: boolean;
  description?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  created_by?: number | null;
  created_at: string;
  is_super_admin_created?: boolean;
  creator?: {
    id: number;
    username: string;
    roles: string[];
  } | null;
  permissions: {
    permission_id: number;
    permission: {
      id: number;
      permission_code: string;
      module: string;
      description?: string | null;
    };
  }[];
  _count?: {
    user_roles: number;
  };
}
