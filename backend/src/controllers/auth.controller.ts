import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { loginSchema, refreshTokenSchema } from '../validators/auth.validator';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { AuthenticatedRequest } from '../types/auth';

export class AuthController {
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = loginSchema.parse(req.body);
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'];
      const requestId = (req as AuthenticatedRequest).requestId;

      const result = await authService.login({
        username: validated.username,
        password: validated.password,
        browser: validated.browser || validated.browser_id,
        device: validated.device || validated.device_info,
        operatingSystem: validated.operating_system,
        ipAddress,
        userAgent,
        requestId,
      });

      if (!result.success) {
        return ApiResponse.error(res, result.code || ERROR_CODES.AUTH_REQUIRED, result.message || 'Authentication error', 401);
      }

      return ApiResponse.success(res, result.data, 200, 'Login successful');
    } catch (err) {
      next(err);
    }
  }

  static async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const validated = refreshTokenSchema.parse(req.body);
      const result = await authService.refreshToken(validated.refreshToken);
      return ApiResponse.success(res, result, 200, 'Token refreshed successfully');
    } catch (err) {
      next(err);
    }
  }

  static async logout(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
      const targetTokenOrId = token || req.sessionRecord?.jwt_id;

      if (!targetTokenOrId) {
        return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'No active session token found', 401);
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await authService.logout(targetTokenOrId, req.user?.id, ipAddress);

      return ApiResponse.success(res, { loggedOut: true }, 200, 'Logout successful');
    } catch (err) {
      next(err);
    }
  }

  static async getCurrentUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'No authenticated user found', 401);
      }

      const profile = await authService.getCurrentUser(req.user.id);
      return ApiResponse.success(res, profile, 200, 'User profile fetched successfully');
    } catch (err) {
      next(err);
    }
  }

  static async getSession(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user || !req.sessionRecord) {
        return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Session is no longer valid', 401);
      }

      const profile = await authService.getCurrentUser(req.user.id);
      return ApiResponse.success(res, {
        user: profile,
        session: {
          sessionId: req.sessionRecord.jwt_id,
          browser: req.sessionRecord.browser,
          expiresAt: req.sessionRecord.expires_at,
          loginAt: req.sessionRecord.login_time,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async checkEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const email = (req.body?.email || req.query?.email) as string;
      if (!email || typeof email !== 'string') {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, 'Email is required', 400);
      }

      const result = await authService.checkEmail(email);
      return ApiResponse.success(res, {
        exists: result.exists,
        username: result.username,
        message: result.exists ? 'Registered account found' : 'No registered user found with this email address.',
      });
    } catch (err) {
      next(err);
    }
  }

  static async sendForgotPasswordOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const email = req.body?.email as string;
      if (!email || typeof email !== 'string') {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, 'Valid email is required', 400);
      }

      const result = await authService.sendForgotPasswordOtp(email);
      if (!result.success) {
        return ApiResponse.error(res, ERROR_CODES.RESOURCE_NOT_FOUND, result.message, 404);
      }

      return ApiResponse.success(res, { message: result.message, otp: result.otp });
    } catch (err) {
      next(err);
    }
  }

  static async resetPasswordWithOtp(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, otp, newPassword } = req.body || {};
      if (!email || !otp || !newPassword) {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, 'Email, OTP, and new password are required', 400);
      }
      if (newPassword.length < 6) {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, 'Password must be at least 6 characters long', 400);
      }

      const result = await authService.resetPasswordWithOtp({ email, otp, newPassword });
      if (!result.success) {
        return ApiResponse.error(res, ERROR_CODES.VALIDATION_ERROR, result.message, 400);
      }

      return ApiResponse.success(res, { message: result.message });
    } catch (err) {
      next(err);
    }
  }
}
