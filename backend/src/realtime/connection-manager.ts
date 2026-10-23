import WebSocket from 'ws';

export interface ClientConnection {
  ws: WebSocket;
  userId: number;
  sessionId: string;
  browserId: string;
  connectedAt: Date;
  isAlive: boolean;
}

export class ConnectionManager {
  private static instance: ConnectionManager;
  private connections = new Map<string, ClientConnection>(); // key: socketId or sessionId

  static getInstance(): ConnectionManager {
    if (!ConnectionManager.instance) {
      ConnectionManager.instance = new ConnectionManager();
    }
    return ConnectionManager.instance;
  }

  addConnection(key: string, conn: ClientConnection) {
    this.connections.set(key, conn);
    console.log(`[WS] Client connected: user=${conn.userId}, session=${conn.sessionId}, browser=${conn.browserId}. Total: ${this.connections.size}`);
  }

  removeConnection(key: string) {
    this.connections.delete(key);
    console.log(`[WS] Client disconnected. Remaining: ${this.connections.size}`);
  }

  getConnection(key: string): ClientConnection | undefined {
    return this.connections.get(key);
  }

  sendToSession(sessionId: string, message: object) {
    const serialized = JSON.stringify(message);
    for (const conn of this.connections.values()) {
      if (conn.sessionId === sessionId && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(serialized);
      }
    }
  }

  sendToBrowser(userId: number, browserId: string, message: object) {
    const serialized = JSON.stringify(message);
    for (const conn of this.connections.values()) {
      if (conn.userId === userId && conn.browserId === browserId && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(serialized);
      }
    }
  }

  sendToUser(userId: number, message: object) {
    const serialized = JSON.stringify(message);
    for (const conn of this.connections.values()) {
      if (conn.userId === userId && conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(serialized);
      }
    }
  }

  broadcast(message: object, excludeSessionId?: string) {
    const serialized = JSON.stringify(message);
    for (const conn of this.connections.values()) {
      if (excludeSessionId && conn.sessionId === excludeSessionId) {
        continue;
      }
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.send(serialized);
      }
    }
  }

  getAllConnections(): ClientConnection[] {
    return Array.from(this.connections.values());
  }
}

export const connectionManager = ConnectionManager.getInstance();
