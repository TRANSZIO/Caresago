import { WS_BASE_URL } from '../lib/constants';
import { getStoredToken } from '../lib/auth';
import { RealtimePayload } from './events';

type EventCallback = (payload: RealtimePayload) => void;

class WebSocketClient {
  private static instance: WebSocketClient;
  private ws: WebSocket | null = null;
  private listeners = new Set<EventCallback>();
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isExplicitlyClosed = false;

  static getInstance(): WebSocketClient {
    if (!WebSocketClient.instance) {
      WebSocketClient.instance = new WebSocketClient();
    }
    return WebSocketClient.instance;
  }

  connect() {
    if (typeof window === 'undefined') return;
    const token = getStoredToken();
    if (!token) return;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isExplicitlyClosed = false;
    const url = `${WS_BASE_URL}?token=${encodeURIComponent(token)}`;

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        console.log('[WS] Connected to CareSago Realtime Server.');
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.listeners.forEach((callback) => callback(data));
        } catch (e) {
          console.warn('[WS] Failed to parse message:', e);
        }
      };

      this.ws.onclose = () => {
        this.listeners.forEach((callback) =>
          callback({
            event: 'DISCONNECTED' as any,
            entity: 'SESSION',
            entity_id: 'ws',
            version: 0,
            timestamp: new Date().toISOString(),
          })
        );
        if (!this.isExplicitlyClosed) {
          console.log('[WS] Connection closed. Attempting reconnect in 3s...');
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (err) => {
        console.warn('[WS] Socket error:', err);
      };
    } catch (err) {
      console.warn('[WS] Connection attempt failed:', err);
      this.scheduleReconnect();
    }
  }

  disconnect() {
    this.isExplicitlyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  subscribe(callback: EventCallback): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }
}

export const wsClient = WebSocketClient.getInstance();
