export interface AuthUser {
  id: number;
  employeeId: string;
  customerId?: string; // backwards compatibility alias
  username: string;
  fullName?: string;
  email: string;
  mobileNumber?: string | null;
  phone?: string | null; // alias
  profileImageUrl?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'SUSPENDED';
  roles: string[];
  permissions: string[];
  currentSessionId?: string;
}

export interface AuthSession {
  sessionId: string;
  browser?: string;
  browserId?: string;
  expiresAt: string;
  loginAt?: string;
}

export interface LoginResponseData {
  accessToken: string;
  refreshToken?: string;
  tokenType?: string;
  expiresIn?: number;
  token?: string; // alias
  user: AuthUser;
  session?: AuthSession;
}
