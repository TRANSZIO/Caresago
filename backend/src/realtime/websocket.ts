import { Server as HttpServer } from 'http';
import WebSocket, { WebSocketServer } from 'ws';
import { TokenUtil } from '../utils/token';
import { prisma } from '../config/database';
import { connectionManager } from './connection-manager';
import { v4 as uuidv4 } from 'uuid';

export function setupWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', async (request, socket, head) => {
    try {
      const url = new URL(request.url || '', `http://${request.headers.host}`);
      if (url.pathname !== '/ws') {
        socket.destroy();
        return;
      }

      const token = url.searchParams.get('token');
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const tokenPayload = TokenUtil.verifyToken(token);
      if (!tokenPayload) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const tokenHash = TokenUtil.hashToken(token);

      // Verify session authoritatively from database
      const session = await prisma.userSession.findFirst({
        where: {
          jwt_id: tokenPayload.jwtId,
          status: 'ACTIVE',
          expires_at: { gt: new Date() },
          user: { status: 'ACTIVE' },
        },
      });

      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, {
          userId: session.user_id,
          sessionId: session.jwt_id,
          browserId: session.browser || 'default',
        });
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _req: unknown, authData: { userId: number; sessionId: string; browserId: string }) => {
    const connKey = `${authData.sessionId}_${uuidv4()}`;

    connectionManager.addConnection(connKey, {
      ws,
      userId: authData.userId,
      sessionId: authData.sessionId,
      browserId: authData.browserId,
      connectedAt: new Date(),
      isAlive: true,
    });

    // Send connection ACK
    ws.send(
      JSON.stringify({
        event: 'CONNECTED',
        sessionId: authData.sessionId,
        browserId: authData.browserId,
        timestamp: new Date().toISOString(),
      })
    );

    // Heartbeat ping-pong
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, 30000);

    ws.on('pong', () => {
      const conn = connectionManager.getConnection(connKey);
      if (conn) conn.isAlive = true;
    });

    ws.on('close', () => {
      clearInterval(pingInterval);
      connectionManager.removeConnection(connKey);
    });

    ws.on('error', (err) => {
      console.warn('[WS] Socket error:', err.message);
      clearInterval(pingInterval);
      connectionManager.removeConnection(connKey);
    });
  });

  return wss;
}
