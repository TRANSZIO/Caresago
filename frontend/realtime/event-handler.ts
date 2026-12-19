import { QueryClient } from '@tanstack/react-query';
import { RealtimePayload, REALTIME_EVENTS } from './events';
import { removeStoredToken } from '../lib/auth';
import { wsClient } from './websocket';

// Track latest observed event per entity+event to avoid dropping updates across backend restarts
const entityLastSeen = new Map<string, { event: string; ts: number }>();

export function setupRealtimeEventHandler(queryClient: QueryClient) {
  return wsClient.subscribe((payload: RealtimePayload) => {
    // 0. Sync fresh data immediately on WebSocket (re)connection
    if ((payload as any).event === 'CONNECTED') {
      entityLastSeen.clear();
      queryClient.invalidateQueries({ queryKey: ['machines'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-machines'] });
      queryClient.invalidateQueries({ queryKey: ['machine-details'] });
      queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      return;
    }

    // 1. Session Revocation Check (Requirement 12)
    if (payload.event === REALTIME_EVENTS.SESSION_REVOKED) {
      console.warn('[Realtime] Session was revoked:', payload);
      removeStoredToken();
      queryClient.clear();
      wsClient.disconnect();
      if (typeof window !== 'undefined') {
        window.location.href = '/login?reason=session_revoked';
      }
      return;
    }

    // 2. Timestamp ordering guard (drop only genuine duplicate or >2s older out-of-order packets)
    if (payload.entity && payload.entity_id) {
      const entityKey = `${payload.entity}_${payload.entity_id}`;
      const prev = entityLastSeen.get(entityKey);
      const eventTs = payload.timestamp ? new Date(payload.timestamp).getTime() : Date.now();
      if (prev && payload.event === prev.event && eventTs + 2000 < prev.ts) {
        console.log(`[Realtime] Out-of-order event ignored: ${payload.event} for ${entityKey}`);
        return;
      }
      entityLastSeen.set(entityKey, { event: payload.event, ts: eventTs });
    }

    // 3. Reactive TanStack Query Cache Updates (Requirement 23 & 25)
    switch (payload.event) {
      case REALTIME_EVENTS.USER_CREATED:
      case REALTIME_EVENTS.USER_UPDATED:
      case REALTIME_EVENTS.USER_DELETED:
      case REALTIME_EVENTS.USER_STATUS_CHANGED:
        // Invalidate users query to reflect changes without polling
        queryClient.invalidateQueries({ queryKey: ['users'] });
        break;

      case REALTIME_EVENTS.ROLE_CREATED:
      case REALTIME_EVENTS.ROLE_UPDATED:
      case REALTIME_EVENTS.ROLE_DELETED:
      case REALTIME_EVENTS.ROLE_PERMISSIONS_CHANGED:
        queryClient.invalidateQueries({ queryKey: ['roles'] });
        break;

      case REALTIME_EVENTS.PERMISSION_ASSIGNED:
      case REALTIME_EVENTS.PERMISSION_REVOKED:
        queryClient.invalidateQueries({ queryKey: ['permissions'] });
        queryClient.invalidateQueries({ queryKey: ['current_session'] });
        break;

      case REALTIME_EVENTS.HIERARCHY_CREATED:
      case REALTIME_EVENTS.HIERARCHY_UPDATED:
      case REALTIME_EVENTS.HIERARCHY_REMOVED:
        queryClient.invalidateQueries({ queryKey: ['hierarchy'] });
        break;

      case REALTIME_EVENTS.PAYMENT_CONFIG_CREATED:
      case REALTIME_EVENTS.PAYMENT_CONFIG_UPDATED:
      case REALTIME_EVENTS.PAYMENT_CONFIG_DELETED:
        queryClient.invalidateQueries({ queryKey: ['payment-configs'] });
        break;

      case REALTIME_EVENTS.SESSION_CREATED:
      case REALTIME_EVENTS.SESSION_EXPIRED:
      case REALTIME_EVENTS.SESSION_LOGGED_OUT:
        queryClient.invalidateQueries({ queryKey: ['sessions'] });
        break;

      case REALTIME_EVENTS.MACHINE_CREATED:
      case REALTIME_EVENTS.MACHINE_UPDATED:
      case REALTIME_EVENTS.MACHINE_DELETED:
      case REALTIME_EVENTS.MACHINE_STATUS_CHANGED:
      case REALTIME_EVENTS.MACHINE_CONFIG_SYNCED:
      case REALTIME_EVENTS.HEARTBEAT_RECEIVED:
        queryClient.invalidateQueries({ queryKey: ['machines'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-machines'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
        queryClient.invalidateQueries({ queryKey: ['machine-details'] });
        queryClient.invalidateQueries({ queryKey: ['machines-inventory-list'] });
        queryClient.invalidateQueries({ queryKey: ['machines-filter-list'] });
        break;

      case REALTIME_EVENTS.INVENTORY_UPDATED:
      case REALTIME_EVENTS.INVENTORY_REFILLED:
        queryClient.invalidateQueries({ queryKey: ['machine-details'] });
        queryClient.invalidateQueries({ queryKey: ['machine-inventory'] });
        queryClient.invalidateQueries({ queryKey: ['machines'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-machines'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
        break;

      case REALTIME_EVENTS.TRANSACTION_CREATED:
      case REALTIME_EVENTS.TRANSACTION_UPDATED:
      case REALTIME_EVENTS.VEND_DISPENSED:
        queryClient.invalidateQueries({ queryKey: ['transactions'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-transactions'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
        queryClient.invalidateQueries({ queryKey: ['machine-details'] });
        queryClient.invalidateQueries({ queryKey: ['machine-inventory'] });
        queryClient.invalidateQueries({ queryKey: ['machines'] });
        break;

      case REALTIME_EVENTS.MACHINE_ERROR_OCCURRED:
      case REALTIME_EVENTS.MACHINE_ERROR_RESOLVED:
        queryClient.invalidateQueries({ queryKey: ['machine-errors'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-errors'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
        queryClient.invalidateQueries({ queryKey: ['machine-details'] });
        queryClient.invalidateQueries({ queryKey: ['machine-inventory'] });
        queryClient.invalidateQueries({ queryKey: ['machines'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard-machines'] });
        break;

      case REALTIME_EVENTS.PRODUCT_CREATED:
      case REALTIME_EVENTS.PRODUCT_UPDATED:
      case REALTIME_EVENTS.PRODUCT_DELETED:
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['products-catalog-list'] });
        queryClient.invalidateQueries({ queryKey: ['products-options'] });
        queryClient.invalidateQueries({ queryKey: ['product-details'] });
        break;

      default:
        break;
    }
  });
}
