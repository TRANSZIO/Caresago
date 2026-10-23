import { Router } from 'express';
import { HistoryController } from '../controllers/history.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.HISTORY_VIEW), HistoryController.listHistory);
router.get(
  '/login',
  requireAnyPermission([PERMISSIONS.AUDIT_VIEW, PERMISSIONS.SESSION_VIEW, PERMISSIONS.LOG_VIEW]),
  HistoryController.listLoginHistory
);

export default router;
