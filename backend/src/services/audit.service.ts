import { prisma } from '../config/database';
import { logService } from './log.service';

export class AuditService {
  private static instance: AuditService;

  static getInstance(): AuditService {
    if (!AuditService.instance) {
      AuditService.instance = new AuditService();
    }
    return AuditService.instance;
  }

  async recordHistory(params: {
    entity_type: string;
    entity_id: string | number;
    action: string;
    old_data?: unknown;
    new_data?: unknown;
    changed_by?: number;
    level?: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY';
    message?: string;
  }) {
    try {
      await prisma.history.create({
        data: {
          entity_type: params.entity_type,
          entity_id: String(params.entity_id),
          action: params.action,
          old_data: params.old_data ? JSON.parse(JSON.stringify(params.old_data)) : undefined,
          new_data: params.new_data ? JSON.parse(JSON.stringify(params.new_data)) : undefined,
          changed_by: params.changed_by,
        },
      });

      // Forward mutation event to UserLog so all CRUD appears in the Audit Logs
      let level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY' = params.level || 'INFO';
      if (params.action.includes('DELETE') || params.action.includes('REVOKE')) {
        level = 'WARN';
      }

      const defaultMessage = `${params.action.replace(/_/g, ' ')} for ${params.entity_type} #${params.entity_id}`;

      await logService.log({
        level,
        module: params.entity_type.toUpperCase(),
        event_type: params.action,
        user_id: params.changed_by,
        message: params.message || defaultMessage,
        metadata: {
          entity_type: params.entity_type,
          entity_id: params.entity_id,
          old_data: params.old_data,
          new_data: params.new_data,
        },
      });
    } catch (err) {
      console.error('[AuditService] Failed to record history:', err);
    }
  }

  async getHistory(params: {
    entityType?: string;
    entityId?: string;
    limit: number;
    skip: number;
  }) {
    const where: { entity_type?: string; entity_id?: string } = {};
    if (params.entityType) where.entity_type = params.entityType;
    if (params.entityId) where.entity_id = params.entityId;

    const [items, total] = await Promise.all([
      prisma.history.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: params.limit,
        skip: params.skip,
      }),
      prisma.history.count({ where }),
    ]);

    return { items, total };
  }
}

export const auditService = AuditService.getInstance();
