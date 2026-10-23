import { QueryClient } from '@tanstack/react-query';
import { RealtimePayload, REALTIME_EVENTS } from './events';
import { removeStoredToken } from '../lib/auth';
import { wsClient } from './websocket';

// Track latest observed version per entity to drop out-of-order stale events
const entityVersions = new Map<string, number>();

export function setupRealtimeEventHandler(queryClient: QueryClient) {
  return wsClient.subscribe((payload: RealtimePayload) => {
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

    // 2. Version Check (Requirement 26)
    if (payload.version && payload.entity && payload.entity_id) {
      const versionKey = `${payload.entity}_${payload.entity_id}`;
      const lastVersion = entityVersions.get(versionKey) || 0;
      if (payload.version <= lastVersion) {
        console.log(`[Realtime] Stale event ignored: ${payload.event} version ${payload.version} <= ${lastVersion}`);
        return;
      }
      entityVersions.set(versionKey, payload.version);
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

      default:
        break;
    }
  });
}
