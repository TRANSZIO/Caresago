import { eventPublisher } from '../realtime/event-publisher';
import { connectionManager } from '../realtime/connection-manager';
import { REALTIME_EVENTS, RealtimeEventType } from '../constants/events';

export class RealtimeService {
  static publish<T>(params: {
    event: RealtimeEventType;
    entity: 'USER' | 'ROLE' | 'PERMISSION' | 'SESSION' | 'PAYMENT_CONFIG';
    entity_id: string | number;
    data?: T;
    targetSessionId?: string;
    targetUserId?: number;
  }) {
    return eventPublisher.publish(params);
  }

  static getActiveClientsCount() {
    return connectionManager.getAllConnections().length;
  }
}

export { REALTIME_EVENTS };
