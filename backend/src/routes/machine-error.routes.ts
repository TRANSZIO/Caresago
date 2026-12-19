import { Router } from 'express';
import { MachineErrorController } from '../controllers/machine-error.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get(
  '/',
  requireAnyPermission([PERMISSIONS.ERROR_VIEW, PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.INVENTORY_REFILL]),
  MachineErrorController.listErrors
);
router.post('/:id/resolve', requirePermission(PERMISSIONS.ERROR_RESOLVE), MachineErrorController.resolveError);
router.post(
  '/:id/read',
  requireAnyPermission([PERMISSIONS.ERROR_VIEW, PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.INVENTORY_REFILL]),
  MachineErrorController.markAsRead
);

export default router;
