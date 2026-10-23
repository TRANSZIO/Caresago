import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { TokenUtil } from '../utils/token';
import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { ApiResponse, ERROR_CODES } from '../utils/response';
import { authorizationService } from '../services/authorization.service';

export async function authMiddleware(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Authentication token is required.', 401);
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return ApiResponse.error(res, ERROR_CODES.AUTH_REQUIRED, 'Invalid bearer token format.', 401);
  }

  const payload = TokenUtil.verifyToken(token);
  if (!payload) {
    return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Token signature is invalid or expired.', 401);
  }

  const cacheKey = `session:${payload.jwtId}`;

  // Check Redis session cache first
  const cached = await redis.get(cacheKey);
  if (cached) {
    try {
      const parsed = JSON.parse(cached);
      if (parsed.status !== 'ACTIVE') {
        return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Session is no longer valid.', 401);
      }
    } catch {
      // fallback to DB
    }
  }

  // Authoritative Database Verification
  const session = await prisma.userSession.findFirst({
    where: { jwt_id: payload.jwtId },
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

  if (!session) {
    return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Session does not exist.', 401);
  }

  if (session.status !== 'ACTIVE') {
    return ApiResponse.error(res, ERROR_CODES.SESSION_INVALID, 'Session is no longer active.', 401);
  }

  if (new Date() > new Date(session.expires_at)) {
    return ApiResponse.error(res, ERROR_CODES.SESSION_EXPIRED, 'Session has expired.', 401);
  }

  if (session.user.status !== 'ACTIVE') {
    return ApiResponse.error(res, ERROR_CODES.ACCOUNT_DISABLED, 'User account is disabled or locked.', 401);
  }

  // Update session last_access_time in background (debounced every 60s)
  const now = new Date();
  if (!session.last_access_time || now.getTime() - new Date(session.last_access_time).getTime() > 60000) {
    prisma.userSession
      .update({
        where: { id: session.id },
        data: { last_access_time: now },
      })
      .catch(() => {});
  }

  // Cache in Redis for fast validation
  redis
    .set(
      cacheKey,
      JSON.stringify({
        jwtId: session.jwt_id,
        userId: session.user_id,
        status: session.status,
      }),
      300
    )
    .catch(() => {});

  const roles = session.user.user_roles.map((ur) => ur.role.role_code);
  const effective = await authorizationService.getEffectivePermissions(session.user.id);

  const { password, ...safeUser } = session.user;
  req.user = {
    ...safeUser,
    roles,
    effectivePermissions: effective.effectiveList,
  };
  req.sessionRecord = session;

  next();
}
