import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';

export const LOW_STOCK_ERROR_CODE = 'LOW_STOCK';
export const LOW_STOCK_TOPIC_ID = 'Low Stock Alert';

export interface LowStockSpringState {
  spring_number: number;
  is_enabled: boolean;
  product_id: number | null;
  current_stock: number;
  capacity: number;
  low_stock: number;
  product?: { name?: string | null } | null;
}

/**
 * Synchronizes the active LOW_STOCK MachineError notification for a single spiral:
 * - Creates (and broadcasts MACHINE_ERROR_OCCURRED) when an enabled configured spiral reaches <= low_stock (and is not full).
 * - Updates the existing active notification text if remaining stock changes while still low.
 * - Resolves (and broadcasts MACHINE_ERROR_RESOLVED) once stock is refilled above low_stock (or full / disabled / unassigned).
 */
export async function syncLowStockAlertForSpring(params: {
  machineDbId: number;
  machineId: string;
  machineName?: string | null;
  vendorId: string;
  spring: LowStockSpringState;
}) {
  const { machineDbId, machineId, machineName, vendorId, spring } = params;
  const isFull = spring.capacity > 0 && spring.current_stock >= spring.capacity;
  const shouldAlert =
    spring.is_enabled &&
    Boolean(spring.product_id) &&
    !isFull &&
    spring.current_stock <= spring.low_stock;

  const existingActive = await prisma.machineError.findFirst({
    where: {
      machine_id: machineDbId,
      spring_number: spring.spring_number,
      error_code: LOW_STOCK_ERROR_CODE,
      status: 'ACTIVE',
    },
    orderBy: { created_at: 'desc' },
  });

  if (!shouldAlert) {
    if (existingActive) {
      const resolved = await prisma.machineError.updateMany({
        where: {
          machine_id: machineDbId,
          spring_number: spring.spring_number,
          error_code: LOW_STOCK_ERROR_CODE,
          status: 'ACTIVE',
        },
        data: {
          status: 'RESOLVED',
          resolved_at: new Date(),
          is_read: true,
        },
      });

      if (resolved.count > 0) {
        eventPublisher.publish({
          event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
          entity: 'MACHINE_ERROR',
          entity_id: machineDbId,
          version: 1,
          timestamp: new Date().toISOString(),
          data: {
            machineId,
            machineDbId,
            springNumber: spring.spring_number,
            errorCode: LOW_STOCK_ERROR_CODE,
            resolvedCount: resolved.count,
          },
        });
      }
    }
    return;
  }

  const productLabel = spring.product?.name ? ` (${spring.product.name})` : '';
  const alertMessage =
    spring.current_stock <= 0
      ? `Out of Stock: Spiral #${spring.spring_number}${productLabel} is empty (0/${spring.capacity}, low stock ≤ ${spring.low_stock})`
      : `Low Stock: Spiral #${spring.spring_number}${productLabel} reached ${spring.current_stock}/${spring.capacity} (low stock ≤ ${spring.low_stock})`;

  if (existingActive) {
    if (existingActive.error_info !== alertMessage) {
      await prisma.machineError.update({
        where: { id: existingActive.id },
        data: { error_info: alertMessage },
      });
    }
    return;
  }

  const created = await prisma.machineError.create({
    data: {
      machine_id: machineDbId,
      vendor_id: vendorId,
      topic_id: LOW_STOCK_TOPIC_ID,
      error_code: LOW_STOCK_ERROR_CODE,
      error_info: alertMessage,
      spring_number: spring.spring_number,
      status: 'ACTIVE',
      is_read: false,
    },
  });

  console.warn(`⚠️ [LOW STOCK] ${machineId} Spiral #${spring.spring_number}: ${alertMessage}`);

  eventPublisher.publish({
    event: REALTIME_EVENTS.MACHINE_ERROR_OCCURRED,
    entity: 'MACHINE_ERROR',
    entity_id: created.id,
    version: 1,
    timestamp: new Date().toISOString(),
    data: {
      ...created,
      machine_code: machineId,
      machine_name: machineName || machineId,
      error_description: alertMessage,
    },
  });
}

/**
 * Resolves any active LOW_STOCK alert when a spiral is deleted.
 */
export async function resolveLowStockAlertForSpring(
  machineDbId: number,
  machineId: string,
  springNumber: number
) {
  const resolved = await prisma.machineError.updateMany({
    where: {
      machine_id: machineDbId,
      spring_number: springNumber,
      error_code: LOW_STOCK_ERROR_CODE,
      status: 'ACTIVE',
    },
    data: {
      status: 'RESOLVED',
      resolved_at: new Date(),
      is_read: true,
    },
  });

  if (resolved.count > 0) {
    eventPublisher.publish({
      event: REALTIME_EVENTS.MACHINE_ERROR_RESOLVED,
      entity: 'MACHINE_ERROR',
      entity_id: machineDbId,
      version: 1,
      timestamp: new Date().toISOString(),
      data: {
        machineId,
        machineDbId,
        springNumber,
        errorCode: LOW_STOCK_ERROR_CODE,
        resolvedCount: resolved.count,
      },
    });
  }
}
