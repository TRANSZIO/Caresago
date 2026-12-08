export interface UserItem {
  id: number;
  employee_id: string;
  customer_id?: string; // alias
  full_name: string;
  username: string;
  email: string;
  mobile_number?: string | null;
  phone?: string | null; // alias
  profile_image_url?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'SUSPENDED';
  last_login_at?: string | null;
  created_at: string;
  updated_at: string;
  roles: string[];
  role_names?: string[];
  permissions?: string[];
  address?: string | null;
  parent?: { id: number; username: string; full_name?: string; employee_id?: string } | null;
  created_by?: number | null;
  can_create_users?: boolean;
  can_create_roles?: boolean;
  subordinates_count?: number;
}

