import { prisma } from '../config/database';
import { PasswordUtil } from '../utils/password';
import { TokenUtil } from '../utils/token';
import { authorizationService } from './authorization.service';
import { logService } from './log.service';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { SessionStatus, UserStatus, LoginStatus, LoginMethod, LogoutReason } from '@prisma/client';
import { redis } from '../config/redis';
import { UserProfileResponse, AuthResponse } from '../types/auth';

export class AuthService {
  private static instance: AuthService;

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  async login(params: {
    username: string;
    password: string;
    browser?: string;
    device?: string;
    operatingSystem?: string;
    userAgent?: string;
    ipAddress?: string;
    requestId?: string;
  }): Promise<{ success: boolean; code?: string; message?: string; data?: AuthResponse }> {
    const trimmedUsername = params.username.trim();

    // 1. Find user by username or email
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ username: trimmedUsername }, { email: trimmedUsername }],
        deleted_at: null,
      },
      include: {
        user_roles: {
          include: { role: true },
        },
      },
    });

    const now = new Date();

    if (!user) {
      await prisma.loginHistory.create({
        data: {
          login_time: now,
          login_status: LoginStatus.FAILED,
          login_method: LoginMethod.PASSWORD,
          remarks: `User not found: ${trimmedUsername}`,
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
          browser: params.browser,
          device: params.device,
          operating_system: params.operatingSystem,
        },
      });

      await logService.log({
        level: 'WARN',
        module: 'AUTH',
        event_type: 'LOGIN_FAILED',
        ip_address: params.ipAddress,
        message: `Login failed: User '${trimmedUsername}' not found`,
      });

      return { success: false, code: 'AUTH_REQUIRED', message: 'Invalid username or password' };
    }

    // 2. Check user account lock / status
    if (user.account_locked || user.status === UserStatus.LOCKED) {
      await prisma.loginHistory.create({
        data: {
          user_id: user.id,
          login_time: now,
          login_status: LoginStatus.FAILED,
          login_method: LoginMethod.PASSWORD,
          remarks: 'Account is locked',
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
          browser: params.browser,
          device: params.device,
          operating_system: params.operatingSystem,
        },
      });

      await logService.log({
        level: 'SECURITY',
        module: 'AUTH',
        event_type: 'ACCOUNT_LOCKED',
        user_id: user.id,
        ip_address: params.ipAddress,
        message: `Login attempt rejected: Account for '${user.username}' is locked`,
      });

      return { success: false, code: 'ACCOUNT_LOCKED', message: 'Account is locked due to multiple failed login attempts. Contact administrator.' };
    }

    if (user.status !== UserStatus.ACTIVE) {
      await prisma.loginHistory.create({
        data: {
          user_id: user.id,
          login_time: now,
          login_status: LoginStatus.FAILED,
          login_method: LoginMethod.PASSWORD,
          remarks: `Account is ${user.status}`,
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
          browser: params.browser,
          device: params.device,
          operating_system: params.operatingSystem,
        },
      });
      return { success: false, code: 'ACCOUNT_DISABLED', message: `Account is ${user.status.toLowerCase()}` };
    }

    // 3. Verify password
    const isPasswordValid = await PasswordUtil.compare(params.password, user.password);
    if (!isPasswordValid) {
      const failedAttempts = (user.failed_login_attempts || 0) + 1;
      const isLocked = failedAttempts >= 5;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failed_login_attempts: failedAttempts,
          account_locked: isLocked,
          status: isLocked ? UserStatus.LOCKED : user.status,
          account_locked_at: isLocked ? now : user.account_locked_at,
        },
      });

      await prisma.loginHistory.create({
        data: {
          user_id: user.id,
          login_time: now,
          login_status: LoginStatus.FAILED,
          login_method: LoginMethod.PASSWORD,
          remarks: isLocked ? 'Account locked after 5 failed attempts' : `Invalid password (attempt ${failedAttempts}/5)`,
          ip_address: params.ipAddress,
          user_agent: params.userAgent,
          browser: params.browser,
          device: params.device,
          operating_system: params.operatingSystem,
        },
      });

      if (isLocked) {
        return { success: false, code: 'ACCOUNT_LOCKED', message: 'Account locked due to 5 consecutive failed login attempts.' };
      }

      return { success: false, code: 'AUTH_REQUIRED', message: 'Invalid username or password' };
    }

    // 4. Reset failed attempts & update last login
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failed_login_attempts: 0,
        last_login_at: now,
      },
    });

    // 5. Generate tokens
    const { accessToken, jwtId, expiresIn } = TokenUtil.generateAccessToken({
      userId: user.id,
      username: user.username,
    });
    const { refreshToken } = TokenUtil.generateRefreshToken({
      userId: user.id,
      username: user.username,
      jwtId,
    });

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // 6. Record UserSession
    const session = await prisma.userSession.create({
      data: {
        user_id: user.id,
        jwt_id: jwtId,
        refresh_token: refreshToken,
        login_time: now,
        last_access_time: now,
        expires_at: expiresAt,
        ip_address: params.ipAddress,
        browser: params.browser,
        device: params.device,
        operating_system: params.operatingSystem,
        user_agent: params.userAgent,
        status: SessionStatus.ACTIVE,
      },
    });

    // 7. Record LoginHistory
    await prisma.loginHistory.create({
      data: {
        user_id: user.id,
        login_time: now,
        login_status: LoginStatus.SUCCESS,
        login_method: LoginMethod.PASSWORD,
        ip_address: params.ipAddress,
        browser: params.browser,
        device: params.device,
        operating_system: params.operatingSystem,
        user_agent: params.userAgent,
        jwt_id: jwtId,
        refresh_token_id: refreshToken.slice(0, 50),
      },
    });

    await logService.log({
      level: 'INFO',
      module: 'AUTH',
      event_type: 'LOGIN_SUCCESS',
      user_id: user.id,
      session_id: jwtId,
      ip_address: params.ipAddress,
      message: `User '${user.username}' logged in successfully`,
      metadata: {
        browser: params.browser,
        device: params.device,
        operating_system: params.operatingSystem,
      },
    });

    // 8. Build User Profile with roles and effective permissions
    const effective = await authorizationService.getEffectivePermissions(user.id);
    const roles = user.user_roles.map((ur) => ur.role.role_code);

    const userProfile: UserProfileResponse = {
      id: user.id,
      employeeId: user.employee_id,
      username: user.username,
      fullName: user.full_name,
      email: user.email,
      mobileNumber: user.mobile_number,
      profileImageUrl: user.profile_image_url,
      status: user.status,
      roles,
      permissions: effective.effectiveList,
    };

    // 9. Publish event
    await eventPublisher.publish({
      event: REALTIME_EVENTS.SESSION_CREATED,
      entity: 'SESSION',
      entity_id: session.jwt_id,
      data: {
        jwtId,
        userId: user.id,
      },
    });

    return {
      success: true,
      data: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn,
        user: userProfile,
      },
    };
  }

  async refreshToken(refreshTokenString: string): Promise<AuthResponse> {
    const payload = TokenUtil.verifyToken(refreshTokenString);
    if (!payload || payload.type !== 'REFRESH') {
      throw new Error('Refresh token is invalid or expired.');
    }

    const session = await prisma.userSession.findFirst({
      where: {
        refresh_token: refreshTokenString,
        status: SessionStatus.ACTIVE,
      },
      include: {
        user: {
          include: {
            user_roles: {
              include: { role: true },
            },
          },
        },
      },
    });

    if (!session || !session.user || session.user.status !== UserStatus.ACTIVE) {
      throw new Error('Session has been terminated or expired.');
    }

    const now = new Date();
    const { accessToken, jwtId, expiresIn } = TokenUtil.generateAccessToken({
      userId: session.user.id,
      username: session.user.username,
    });

    // Rotate jwtId on session
    await prisma.userSession.update({
      where: { id: session.id },
      data: {
        jwt_id: jwtId,
        last_access_time: now,
      },
    });

    const effective = await authorizationService.getEffectivePermissions(session.user.id);
    const roles = session.user.user_roles.map((ur) => ur.role.role_code);

    const userProfile: UserProfileResponse = {
      id: session.user.id,
      employeeId: session.user.employee_id,
      username: session.user.username,
      fullName: session.user.full_name,
      email: session.user.email,
      mobileNumber: session.user.mobile_number,
      profileImageUrl: session.user.profile_image_url,
      status: session.user.status,
      roles,
      permissions: effective.effectiveList,
    };

    return {
      accessToken,
      refreshToken: refreshTokenString,
      tokenType: 'Bearer',
      expiresIn,
      user: userProfile,
    };
  }

  async logout(tokenOrJwtId: string, userId?: number, ipAddress?: string): Promise<boolean> {
    const jwtId = TokenUtil.extractJwtId(tokenOrJwtId) || tokenOrJwtId;
    const now = new Date();

    const session = await prisma.userSession.findFirst({
      where: { jwt_id: jwtId },
    });

    if (session) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: {
          status: SessionStatus.LOGGED_OUT,
          logout_time: now,
        },
      });

      // Update login history
      const history = await prisma.loginHistory.findFirst({
        where: { jwt_id: jwtId },
        orderBy: { login_time: 'desc' },
      });

      if (history) {
        await prisma.loginHistory.update({
          where: { id: history.id },
          data: {
            logout_time: now,
            login_status: LoginStatus.LOGOUT,
            logout_reason: LogoutReason.MANUAL,
          },
        });
      } else {
        await prisma.loginHistory.create({
          data: {
            user_id: session.user_id,
            login_time: session.login_time,
            logout_time: now,
            login_status: LoginStatus.LOGOUT,
            logout_reason: LogoutReason.MANUAL,
            jwt_id: jwtId,
            ip_address: ipAddress,
          },
        });
      }

      await redis.set(
        `session:${jwtId}`,
        JSON.stringify({ jwtId, status: 'LOGGED_OUT' }),
        60
      );

      await eventPublisher.publish({
        event: REALTIME_EVENTS.SESSION_LOGGED_OUT,
        entity: 'SESSION',
        entity_id: jwtId,
        targetSessionId: jwtId,
        data: { jwtId },
      });

      await logService.log({
        level: 'INFO',
        module: 'AUTH',
        event_type: 'LOGOUT',
        user_id: session.user_id,
        session_id: jwtId,
        ip_address: ipAddress,
        message: `User logged out`,
      });
    }

    return true;
  }

  async getCurrentUser(userId: number): Promise<UserProfileResponse> {
    const user = await prisma.user.findUnique({
      where: { id: userId, deleted_at: null },
      include: {
        user_roles: {
          include: { role: true },
        },
      },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new Error('User not found or account is not active.');
    }

    const effective = await authorizationService.getEffectivePermissions(user.id);
    const roles = user.user_roles.map((ur) => ur.role.role_code);

    return {
      id: user.id,
      employeeId: user.employee_id,
      username: user.username,
      fullName: user.full_name,
      email: user.email,
      mobileNumber: user.mobile_number,
      profileImageUrl: user.profile_image_url,
      status: user.status,
      roles,
      permissions: effective.effectiveList,
    };
  }

  async checkEmail(email: string): Promise<{ exists: boolean; username?: string }> {
    const trimmed = email.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { email: trimmed, deleted_at: null },
      select: { id: true, username: true, email: true },
    });

    if (user) {
      return { exists: true, username: user.username };
    }
    return { exists: false };
  }

  async sendForgotPasswordOtp(email: string): Promise<{ success: boolean; message: string; otp?: string }> {
    const trimmed = email.trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: { email: trimmed, deleted_at: null },
    });

    if (!user) {
      return {
        success: false,
        message: 'No registered user found with this email address.',
      };
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpKey = `otp:reset:${trimmed}`;
    await redis.set(otpKey, otp, 600);

    return {
      success: true,
      message: 'OTP has been sent to your registered email address.',
      otp,
    };
  }

  async resetPasswordWithOtp(params: {
    email: string;
    otp: string;
    newPassword: string;
  }): Promise<{ success: boolean; message: string }> {
    const trimmed = params.email.trim().toLowerCase();
    const otpKey = `otp:reset:${trimmed}`;
    const storedOtp = await redis.get(otpKey);

    if (!storedOtp || storedOtp !== params.otp.trim()) {
      return {
        success: false,
        message: 'Invalid or expired OTP. Please request a new verification code.',
      };
    }

    const user = await prisma.user.findFirst({
      where: { email: trimmed, deleted_at: null },
    });

    if (!user) {
      return {
        success: false,
        message: 'No registered user found with this email address.',
      };
    }

    const hashedPassword = await PasswordUtil.hash(params.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        password_changed_at: new Date(),
        force_password_change: false,
      },
    });

    await redis.del(otpKey);

    // Invalidate active sessions
    await prisma.userSession.updateMany({
      where: { user_id: user.id, status: SessionStatus.ACTIVE },
      data: { status: SessionStatus.REVOKED },
    });

    return {
      success: true,
      message: 'Password reset successfully! You can now sign in with your new password.',
    };
  }
}

export const authService = AuthService.getInstance();
