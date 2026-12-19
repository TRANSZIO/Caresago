import { Router } from 'express';
import { InventoryController } from '../controllers/inventory.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/machines/:machineId', requirePermission(PERMISSIONS.INVENTORY_VIEW), InventoryController.getMachineInventory);
router.post('/machines/:machineId/springs', requireAnyPermission([PERMISSIONS.INVENTORY_UPDATE, PERMISSIONS.MACHINE_CONFIG]), InventoryController.createSpring);
router.post('/machines/:machineId/refill-all', requirePermission(PERMISSIONS.INVENTORY_REFILL), InventoryController.refillAllSprings);
router.put('/springs/:springId', requireAnyPermission([PERMISSIONS.INVENTORY_UPDATE, PERMISSIONS.MACHINE_CONFIG]), InventoryController.updateSpring);
router.delete('/springs/:springId', requireAnyPermission([PERMISSIONS.INVENTORY_UPDATE, PERMISSIONS.MACHINE_CONFIG]), InventoryController.deleteSpring);
router.post('/springs/:springId/refill', requirePermission(PERMISSIONS.INVENTORY_REFILL), InventoryController.refillSpring);
router.post('/springs/:springId/reset-error', requireAnyPermission([PERMISSIONS.ERROR_RESOLVE, PERMISSIONS.INVENTORY_UPDATE, PERMISSIONS.MACHINE_CONFIG]), InventoryController.resetSpringError);
router.post('/machines/:machineId/reset-errors', requireAnyPermission([PERMISSIONS.ERROR_RESOLVE, PERMISSIONS.INVENTORY_UPDATE, PERMISSIONS.MACHINE_CONFIG]), InventoryController.resetAllSpringErrors);

export default router;
