import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { connectDatabase, prisma } from './config/database';
import { initializeDatabase } from './config/database-initializer';
import { redis } from './config/redis';
import { eventPublisher } from './realtime/event-publisher';
import { setupWebSocket } from './realtime/websocket';
import { mqttService } from './mqtt/mqttClient';
import { startHeartbeatWatchdog, stopHeartbeatWatchdog } from './mqtt/mqttHandlers';

async function bootstrap() {
  console.log('--- CareSago Vending Management Platform API ---');

  // 1. Initialize MySQL Database (Auto-checks/creates DB, tables, and provisions permissions & super admin from .env)
  await initializeDatabase();

  // 2. Connect to Database via Prisma Client
  await connectDatabase();

  // 3. Initialize Redis and Pub/Sub
  await redis.init();

  // 4. Initialize Realtime Event Publisher
  await eventPublisher.init();

  // 5. Connect to MQTT IoT Broker & Start Heartbeat Watchdog
  mqttService.connect();
  startHeartbeatWatchdog(5000);

  // 6. Create Express App & HTTP Server
  const app = createApp();
  const server = http.createServer(app);

  // 7. Mount Authenticated WebSocket Server
  setupWebSocket(server);

  // 8. Start Server
  server.listen(env.PORT, () => {
    console.log(`[Server] CareSago API running at http://localhost:${env.PORT}`);
    console.log(`[Swagger] Interactive Docs: http://localhost:${env.PORT}/api-docs`);
    console.log(`[WebSocket] Listening for upgrade at ws://localhost:${env.PORT}/ws`);
  });

  // Graceful Shutdown
  const shutdown = async () => {
    console.log('\n[Server] Gracefully shutting down...');
    server.close(async () => {
      stopHeartbeatWatchdog();
      mqttService.disconnect();
      await prisma.$disconnect();
      console.log('[Server] Shutdown complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Fatal] Server failed to start:', err);
  process.exit(1);
});
