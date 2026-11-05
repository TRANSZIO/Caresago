import { prisma } from '../config/database';

export class LogService {
  private static instance: LogService;

  static getInstance(): LogService {
    if (!LogService.instance) {
      LogService.instance = new LogService();
    }
    return LogService.instance;
  }

  async log(params: {
    level?: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
    module: string;
    event_type: string;
    user_id?: number;
    session_id?: string;
    request_id?: string;
    ip_address?: string;
    message: string;
    metadata?: Record<string, unknown>;
  }) {
    // Explicitly reject MQTT logs - high volume telemetry is strictly terminal-only and must not be stored in database
    if (params.module?.toUpperCase() === 'MQTT' || params.event_type?.toUpperCase().startsWith('MQTT')) {
      return;
    }

    try {
      await prisma.userLog.create({
        data: {
          level: params.level || 'INFO',
          module: params.module,
          event_type: params.event_type,
          user_id: params.user_id,
          session_id: params.session_id,
          request_id: params.request_id,
          ip_address: params.ip_address,
          message: params.message,
          metadata: params.metadata ? JSON.parse(JSON.stringify(params.metadata)) : undefined,
        },
      });
    } catch (err) {
      console.error('[LogService] Failed to write user log:', err);
    }
  }

  async getLogs(params: {
    userId?: number;
    allowedUserIds?: number[];
    eventType?: string;
    module?: string;
    limit: number;
    skip: number;
  }) {
    // Never return MQTT logs in audit trail
    if (params.module?.toUpperCase() === 'MQTT') {
      return { items: [], total: 0 };
    }

    const where: {
      user_id?: number | { in: number[] };
      event_type?: string;
      module?: string | { not: string };
    } = {};

    if (params.userId) {
      where.user_id = params.userId;
    } else if (params.allowedUserIds && params.allowedUserIds.length > 0) {
      where.user_id = { in: params.allowedUserIds };
    }
    if (params.eventType) where.event_type = params.eventType;
    if (params.module) {
      where.module = params.module;
    } else {
      where.module = { not: 'MQTT' };
    }

    const [items, total] = await Promise.all([
      prisma.userLog.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: params.limit,
        skip: params.skip,
        include: {
          user: {
            select: { id: true, username: true, email: true, employee_id: true, full_name: true },
          },
        },
      }),
      prisma.userLog.count({ where }),
    ]);

    return { items, total };
  }
}

export const logService = LogService.getInstance();
