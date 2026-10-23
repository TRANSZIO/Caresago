export interface SafeUser {
  id: number;
  employee_id: string;
  full_name: string;
  username: string;
  email: string;
  mobile_number: string | null;
  profile_image_url: string | null;
  status: string;
  failed_login_attempts: number;
  account_locked: boolean;
  force_password_change: boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  roles?: {
    id: number;
    role_name: string;
    role_code: string;
  }[];
}
