import { Router } from 'express';
import { LogController } from '../controllers/log.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.LOG_VIEW), LogController.listLogs);

export default router;
