import { prisma } from '../config/database';
import { logService } from './log.service';

function extractUpdatedFields(oldData: unknown, newData: unknown): Record<string, unknown> {
  if (!newData || typeof newData !== 'object') {
    return (newData as Record<string, unknown>) ?? {};
  }

  // If newData is already an isolated updated payload (no id or created_at)
  if (!oldData || typeof oldData !== 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(newData as Record<string, unknown>)) {
      if (!['id', 'created_at', 'updated_at', 'deleted_at', 'general_conf_raw', 'payment_conf_raw'].includes(k)) {
        clean[k] = v;
      }
    }
    return clean;
  }

  // Extract modified fields only
  const diff: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(newData as Record<string, unknown>)) {
    if (['id', 'created_at', 'updated_at', 'deleted_at', 'general_conf_raw', 'payment_conf_raw'].includes(key)) {
      continue;
    }
    const oldValue = (oldData as Record<string, unknown>)[key];
    if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
      diff[key] = value;
    }
  }

  if (Object.keys(diff).length > 0) {
    return diff;
  }

  // If no diff detected, clean newData
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(newData as Record<string, unknown>)) {
    if (!['id', 'created_at', 'updated_at', 'deleted_at', 'general_conf_raw', 'payment_conf_raw'].includes(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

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
    if (params.entity_type?.toUpperCase() === 'MQTT' || params.action?.toUpperCase().startsWith('MQTT')) {
      return;
    }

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
      const updatedData = extractUpdatedFields(params.old_data, params.new_data);

      await logService.log({
        level,
        module: params.entity_type.toUpperCase(),
        event_type: params.action,
        user_id: params.changed_by,
        message: params.message || defaultMessage,
        metadata: {
          entity_type: params.entity_type,
          entity_id: params.entity_id,
          updated_data: updatedData,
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
