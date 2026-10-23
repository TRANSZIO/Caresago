export interface SessionItem {
  id: number;
  session_id: string;
  user_id: number;
  browser_id: string;
  ip_address?: string | null;
  user_agent?: string | null;
  device_info?: string | null;
  login_at: string;
  last_activity_at: string;
  expires_at: string;
  logout_at?: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'LOGGED_OUT';
  user?: {
    id: number;
    username: string;
    email: string;
    customer_id: string;
  };
}
