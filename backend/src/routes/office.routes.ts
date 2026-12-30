import { Router } from 'express';
import { OfficeController } from '../controllers/office.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();
router.use(authMiddleware);

router.get('/', OfficeController.listOffices);
router.get('/:id', OfficeController.getOfficeById);
router.get('/:id/transactions', OfficeController.getOfficeTransactions);
router.post('/', OfficeController.createOffice);
router.post('/move-machine', OfficeController.moveMachine);
router.put('/:id', OfficeController.updateOffice);
router.delete('/:id', OfficeController.deleteOffice);

export default router;
