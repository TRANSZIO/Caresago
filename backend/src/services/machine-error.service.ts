import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { authorizationService } from './authorization.service';

export class MachineErrorService {
  private static instance: MachineErrorService;

  static getInstance(): MachineErrorService {
    if (!MachineErrorService.instance) {
      MachineErrorService.instance = new MachineErrorService();
    }
    return MachineErrorService.instance;
  }

  async listErrors(params: {
    requestingUserId: number;
    isSuperAdmin: boolean;
    page?: number;
    limit?: number;
    machineId?: number;
    status?: string;
    search?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const andConditions: Record<string, unknown>[] = [];

    if (!params.isSuperAdmin) {
      const subordinateIds = await authorizationService.getSubordinateUserIds(params.requestingUserId);
      andConditions.push({
        machine: {
          deleted_at: null,
          OR: [
            { assigned_user_id: { in: subordinateIds } },
            {
              AND: [
                { assigned_user_id: null },
                { created_by: { in: subordinateIds } },
              ],
            },
          ],
        },
      });
    } else {
      andConditions.push({
        machine: { deleted_at: null },
      });
    }

    if (params.machineId) andConditions.push({ machine_id: params.machineId });
    if (params.status) andConditions.push({ status: params.status });

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      andConditions.push({
        OR: [
          { error_code: { contains: q } },
          { error_info: { contains: q } },
          { machine: { machine_id: { contains: q } } },
          { machine: { machine_name: { contains: q } } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [items, total] = await Promise.all([
      prisma.machineError.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          machine: { select: { id: true, machine_id: true, machine_name: true, location: true } },
        },
      }),
      prisma.machineError.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async resolveError(id: number) {
    const error = await prisma.machineError.findUnique({ where: { id } });
    if (!error) throw new Error('Machine error log not found');

    const updated = await prisma.machineError.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolved_at: new Date(),
        is_read: true,
      },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
      entity: 'MACHINE_ERROR',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    return updated;
  }

  async markAsRead(id: number) {
    return prisma.machineError.update({
      where: { id },
      data: { is_read: true },
    });
  }
}

export const machineErrorService = MachineErrorService.getInstance();
