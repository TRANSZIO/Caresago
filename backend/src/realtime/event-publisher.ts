import { redis } from '../config/redis';
import { connectionManager } from './connection-manager';
import { RealtimeEventType, RealtimePayload } from '../constants/events';

export const REDIS_REALTIME_CHANNEL = 'caresago_realtime_events';

class EventPublisher {
  private static instance: EventPublisher;
  private entityVersions = new Map<string, number>();

  static getInstance(): EventPublisher {
    if (!EventPublisher.instance) {
      EventPublisher.instance = new EventPublisher();
    }
    return EventPublisher.instance;
  }

  async init() {
    // Subscribe to Redis pub/sub channel
    await redis.subscribe(REDIS_REALTIME_CHANNEL, (rawMessage) => {
      try {
        const payload = JSON.parse(rawMessage) as RealtimePayload;
        this.dispatchToWebSockets(payload);
      } catch (err) {
        console.error('[Realtime] Failed to parse Redis message:', err);
      }
    });
    console.log('[Realtime] EventPublisher initialized and subscribed to Redis channel.');
  }

  async publish<T>(params: {
    event: RealtimeEventType;
    entity: RealtimePayload['entity'];
    entity_id: string | number;
    version?: number;
    timestamp?: string;
    data?: T;
    targetSessionId?: string;
    targetUserId?: number;
  }) {
    const versionKey = `${params.entity}_${params.entity_id}`;
    const currentVersion = (this.entityVersions.get(versionKey) || 0) + 1;
    this.entityVersions.set(versionKey, currentVersion);

    const payload: RealtimePayload<T> & { targetSessionId?: string; targetUserId?: number } = {
      event: params.event,
      entity: params.entity,
      entity_id: params.entity_id,
      version: currentVersion,
      timestamp: new Date().toISOString(),
      data: params.data,
      targetSessionId: params.targetSessionId,
      targetUserId: params.targetUserId,
    };

    // Publish to Redis
    await redis.publish(REDIS_REALTIME_CHANNEL, JSON.stringify(payload));
  }

  private dispatchToWebSockets(payload: RealtimePayload & { targetSessionId?: string; targetUserId?: number }) {
    if (payload.targetSessionId) {
      // Direct session target (e.g. SESSION_REVOKED)
      connectionManager.sendToSession(payload.targetSessionId, payload);
      return;
    }

    if (payload.targetUserId) {
      // Direct user target
      connectionManager.sendToUser(payload.targetUserId, payload);
      return;
    }

    // Broadcast event across all connected clients
    connectionManager.broadcast(payload);
  }
}

export const eventPublisher = EventPublisher.getInstance();
