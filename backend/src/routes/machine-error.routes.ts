import { Router } from 'express';
import { MachineErrorController } from '../controllers/machine-error.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.ERROR_VIEW), MachineErrorController.listErrors);
router.post('/:id/resolve', requirePermission(PERMISSIONS.ERROR_RESOLVE), MachineErrorController.resolveError);
router.post('/:id/read', requirePermission(PERMISSIONS.ERROR_VIEW), MachineErrorController.markAsRead);

export default router;
