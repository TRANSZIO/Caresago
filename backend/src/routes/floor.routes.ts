import { Router } from 'express';
import { OfficeController } from '../controllers/office.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();
router.use(authMiddleware);

router.get('/', OfficeController.listFloors);
router.post('/', OfficeController.createFloor);
router.put('/:id', OfficeController.updateFloor);
router.delete('/:id', OfficeController.deleteFloor);

export default router;
