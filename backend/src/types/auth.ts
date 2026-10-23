import { Request } from 'express';
import { User, UserSession } from '@prisma/client';

export interface UserProfileResponse {
  id: number;
  employeeId: string;
  username: string;
  fullName: string;
  email: string;
  mobileNumber?: string | null;
  profileImageUrl?: string | null;
  status: string;
  roles: string[];
  permissions: string[];
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfileResponse;
}

export interface AuthenticatedUser extends Omit<User, 'password'> {
  roles: string[];
  effectivePermissions: string[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  sessionRecord?: UserSession;
  requestId?: string;
}
