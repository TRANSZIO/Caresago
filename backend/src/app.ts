import express, { Express } from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { requestIdMiddleware } from './middleware/request-id.middleware';
import { rateLimitMiddleware } from './middleware/rate-limit.middleware';
import { errorHandlerMiddleware } from './middleware/error.middleware';
import { ApiResponse } from './utils/response';

import swaggerUi from 'swagger-ui-express';
import { swaggerDocument } from './docs/swagger';

// Route Imports
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import roleRoutes from './routes/role.routes';
import permissionRoutes from './routes/permission.routes';
import sessionRoutes from './routes/session.routes';
import logRoutes from './routes/log.routes';
import historyRoutes from './routes/history.routes';
import paymentRoutes from './routes/payment.routes';
import machineRoutes from './routes/machine.routes';
import productRoutes from './routes/product.routes';
import inventoryRoutes from './routes/inventory.routes';
import transactionRoutes from './routes/transaction.routes';
import machineErrorRoutes from './routes/machine-error.routes';
import officeRoutes from './routes/office.routes';
import floorRoutes from './routes/floor.routes';
import tierRoutes from './routes/tier.routes';
import employeeRoutes from './routes/employee.routes';
import { TransactionController } from './controllers/transaction.controller';

export function createApp(): Express {
  const app = express();

  // Core Security & Utilities Middleware
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: false, // Allows Next.js development client
    })
  );
  app.use(
    cors({
      origin: [env.CORS_ORIGIN, 'http://localhost:3000', 'http://127.0.0.1:3000'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(rateLimitMiddleware);

  // Static files for product artwork & uploads
  const uploadsDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const productsUploadDir = path.join(uploadsDir, 'products');
  if (!fs.existsSync(productsUploadDir)) {
    fs.mkdirSync(productsUploadDir, { recursive: true });
  }
  const machinesUploadDir = path.join(uploadsDir, 'machines');
  if (!fs.existsSync(machinesUploadDir)) {
    fs.mkdirSync(machinesUploadDir, { recursive: true });
  }

  app.use(
    '/uploads',
    express.static(uploadsDir, {
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Access-Control-Allow-Origin', '*');
      },
    })
  );

  // Swagger / OpenAPI Documentation
  const swaggerOptions: swaggerUi.SwaggerUiOptions = {
    customSiteTitle: 'CareSago API Documentation',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'none',
      filter: true,
      tryItOutEnabled: true,
    },
  };

  // Swagger UI interactive documentation
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, swaggerOptions));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument, swaggerOptions));

  // API Routes (Prefix: /api/v1)
  const apiPrefix = env.API_PREFIX;

  // Public Payment & Refund Webhooks (matching Coffee Vending, VendSago, and CPIP patterns)
  app.post('/api/webhook/phonepe', TransactionController.handlePaymentWebhook);
  app.post('/api/webhook/refund', TransactionController.handleRefundWebhook);
  app.post('/api/webhook', TransactionController.handlePaymentWebhook);
  app.post(`${apiPrefix}/webhook/phonepe`, TransactionController.handlePaymentWebhook);
  app.post(`${apiPrefix}/webhook/refund`, TransactionController.handleRefundWebhook);
  app.post(`${apiPrefix}/webhook`, TransactionController.handlePaymentWebhook);

  app.use(`${apiPrefix}/auth`, authRoutes);
  app.use(`${apiPrefix}/users`, userRoutes);
  app.use(`${apiPrefix}/roles`, roleRoutes);
  app.use(`${apiPrefix}/permissions`, permissionRoutes);
  app.use(`${apiPrefix}/sessions`, sessionRoutes);
  app.use(`${apiPrefix}/logs`, logRoutes);
  app.use(`${apiPrefix}/history`, historyRoutes);
  app.use(`${apiPrefix}/payment-config`, paymentRoutes);
  app.use(`${apiPrefix}/payments`, paymentRoutes);
  app.use(`${apiPrefix}/machines`, machineRoutes);
  app.use(`${apiPrefix}/products`, productRoutes);
  app.use(`${apiPrefix}/inventory`, inventoryRoutes);
  app.use(`${apiPrefix}/transactions`, transactionRoutes);
  app.use(`${apiPrefix}/machine-errors`, machineErrorRoutes);
  app.use(`${apiPrefix}/offices`, officeRoutes);
  app.use(`${apiPrefix}/floors`, floorRoutes);
  app.use(`${apiPrefix}/tiers`, tierRoutes);
  app.use(`${apiPrefix}/employees`, employeeRoutes);

  // 404 Route Catch-all
  app.use('*', (_req, res) => {
    return ApiResponse.error(res, 'RESOURCE_NOT_FOUND', 'The requested endpoint does not exist.', 404);
  });

  // Central Error Handler Middleware
  app.use(errorHandlerMiddleware);

  return app;
}
