import { Router } from 'express';
import { InventoryController } from '../controllers/inventory.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/machines/:machineId', InventoryController.getMachineInventory);
router.post('/machines/:machineId/refill-all', InventoryController.refillAllSprings);
router.put('/springs/:springId', InventoryController.updateSpring);
router.post('/springs/:springId/refill', InventoryController.refillSpring);

export default router;
