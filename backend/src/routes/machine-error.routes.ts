import { Router } from 'express';
import { MachineErrorController } from '../controllers/machine-error.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', MachineErrorController.listErrors);
router.post('/:id/resolve', MachineErrorController.resolveError);
router.post('/:id/read', MachineErrorController.markAsRead);

export default router;
