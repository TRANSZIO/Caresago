import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { logService } from './log.service';
import { SessionStatus, LoginStatus, LogoutReason } from '@prisma/client';

export class SessionService {
  private static instance: SessionService;

  static getInstance(): SessionService {
    if (!SessionService.instance) {
      SessionService.instance = new SessionService();
    }
    return SessionService.instance;
  }

  // Revoke previous sessions for same user and browser
  async revokeExistingBrowserSessions(userId: number, browser?: string, reason = 'NEW_LOGIN') {
    if (!browser) return;

    const existingSessions = await prisma.userSession.findMany({
      where: {
        user_id: userId,
        browser: browser,
        status: SessionStatus.ACTIVE,
      },
    });

    for (const s of existingSessions) {
      await prisma.userSession.update({
        where: { id: s.id },
        data: {
          status: SessionStatus.REVOKED,
          logout_time: new Date(),
        },
      });

      await prisma.loginHistory.updateMany({
        where: { jwt_id: s.jwt_id, logout_time: null },
        data: {
          logout_time: new Date(),
          login_status: LoginStatus.LOGOUT,
          logout_reason: LogoutReason.FORCE_LOGOUT,
        },
      });

      await redis.set(
        `session:${s.jwt_id}`,
        JSON.stringify({ jwtId: s.jwt_id, userId: s.user_id, status: 'REVOKED' }),
        60
      );

      await eventPublisher.publish({
        event: REALTIME_EVENTS.SESSION_REVOKED,
        entity: 'SESSION',
        entity_id: s.jwt_id,
        targetSessionId: s.jwt_id,
        data: {
          jwtId: s.jwt_id,
          reason,
          message: 'Session terminated due to new login.',
        },
      });
    }
  }

  // Revoke session by jwt_id or numeric ID
  async revokeSession(idOrJwtId: string | number, adminUserId?: number) {
    let session = null;
    if (typeof idOrJwtId === 'number' || !isNaN(Number(idOrJwtId))) {
      session = await prisma.userSession.findUnique({
        where: { id: Number(idOrJwtId) },
      });
    } else {
      session = await prisma.userSession.findUnique({
        where: { jwt_id: idOrJwtId },
      });
    }

    if (!session || session.status !== SessionStatus.ACTIVE) {
      return false;
    }

    await prisma.userSession.update({
      where: { id: session.id },
      data: {
        status: SessionStatus.REVOKED,
        logout_time: new Date(),
      },
    });

    await prisma.loginHistory.updateMany({
      where: { jwt_id: session.jwt_id, logout_time: null },
      data: {
        logout_time: new Date(),
        login_status: LoginStatus.LOGOUT,
        logout_reason: adminUserId ? LogoutReason.ADMIN_LOGOUT : LogoutReason.FORCE_LOGOUT,
      },
    });

    await redis.set(
      `session:${session.jwt_id}`,
      JSON.stringify({ jwtId: session.jwt_id, userId: session.user_id, status: 'REVOKED' }),
      60
    );

    await eventPublisher.publish({
      event: REALTIME_EVENTS.SESSION_REVOKED,
      entity: 'SESSION',
      entity_id: session.jwt_id,
      targetSessionId: session.jwt_id,
      data: {
        jwtId: session.jwt_id,
        reason: 'ADMIN_REVOKED',
        message: 'Your session was revoked by an administrator.',
      },
    });

    await logService.log({
      level: 'SECURITY',
      module: 'SESSION',
      event_type: 'SESSION_REVOKED',
      user_id: session.user_id,
      session_id: session.jwt_id,
      message: `Session ${session.jwt_id} revoked${adminUserId ? ` by user ${adminUserId}` : ''}`,
    });

    return true;
  }

  // Revoke all sessions for a specific user
  async revokeAllUserSessions(userId: number, adminUserId?: number) {
    const activeSessions = await prisma.userSession.findMany({
      where: { user_id: userId, status: SessionStatus.ACTIVE },
    });

    await prisma.userSession.updateMany({
      where: { user_id: userId, status: SessionStatus.ACTIVE },
      data: {
        status: SessionStatus.REVOKED,
        logout_time: new Date(),
      },
    });

    await prisma.loginHistory.updateMany({
      where: { user_id: userId, logout_time: null },
      data: {
        logout_time: new Date(),
        login_status: LoginStatus.LOGOUT,
        logout_reason: adminUserId ? LogoutReason.ADMIN_LOGOUT : LogoutReason.FORCE_LOGOUT,
      },
    });

    for (const s of activeSessions) {
      await redis.set(
        `session:${s.jwt_id}`,
        JSON.stringify({ jwtId: s.jwt_id, userId: s.user_id, status: 'REVOKED' }),
        60
      );
    }

    await logService.log({
      level: 'SECURITY',
      module: 'SESSION',
      event_type: 'ALL_SESSIONS_REVOKED',
      user_id: userId,
      message: `All sessions revoked for user ${userId}${adminUserId ? ` by user ${adminUserId}` : ''}`,
    });

    return true;
  }

  // Get session by ID
  async getSessionById(id: number) {
    return prisma.userSession.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, username: true, email: true, employee_id: true, full_name: true },
        },
      },
    });
  }

  // Get active sessions
  async getAllActiveSessions() {
    return prisma.userSession.findMany({
      where: { status: SessionStatus.ACTIVE },
      orderBy: { login_time: 'desc' },
      include: {
        user: {
          select: { id: true, username: true, email: true, employee_id: true, full_name: true },
        },
      },
    });
  }

  // Get sessions by user ID
  async getSessionsByUserId(userId: number) {
    return prisma.userSession.findMany({
      where: { user_id: userId },
      orderBy: { login_time: 'desc' },
      include: {
        user: {
          select: { id: true, username: true, email: true, employee_id: true, full_name: true },
        },
      },
    });
  }

  // List sessions with pagination
  async listSessions(params: {
    userId?: number;
    allowedUserIds?: number[];
    status?: SessionStatus;
    limit: number;
    skip: number;
  }) {
    const where: { user_id?: number | { in: number[] }; status?: SessionStatus } = {};
    if (params.userId) {
      where.user_id = params.userId;
    } else if (params.allowedUserIds && params.allowedUserIds.length > 0) {
      where.user_id = { in: params.allowedUserIds };
    }
    if (params.status) where.status = params.status;

    const [items, total] = await Promise.all([
      prisma.userSession.findMany({
        where,
        orderBy: { login_time: 'desc' },
        take: params.limit,
        skip: params.skip,
        include: {
          user: {
            select: { id: true, username: true, email: true, employee_id: true, full_name: true },
          },
        },
      }),
      prisma.userSession.count({ where }),
    ]);

    return { items, total };
  }
}

export const sessionService = SessionService.getInstance();
