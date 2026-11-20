import { Router } from 'express';
import { MachineController } from '../controllers/machine.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.MACHINE_VIEW), MachineController.listMachines);
router.post('/upload-image', requireAnyPermission([PERMISSIONS.MACHINE_CREATE, PERMISSIONS.MACHINE_UPDATE]), MachineController.uploadMachineImage);
router.post('/', requirePermission(PERMISSIONS.MACHINE_CREATE), MachineController.createMachine);
router.get('/:id', requirePermission(PERMISSIONS.MACHINE_VIEW), MachineController.getMachineById);
router.put('/:id', requirePermission(PERMISSIONS.MACHINE_UPDATE), MachineController.updateMachine);
router.put('/:id/config', requireAnyPermission([PERMISSIONS.MACHINE_CONFIG, PERMISSIONS.MACHINE_UPDATE]), MachineController.updateMachineConfig);
router.delete('/:id', requirePermission(PERMISSIONS.MACHINE_DELETE), MachineController.deleteMachine);

// Remote MQTT triggers
router.post('/:id/sync-config', requireAnyPermission([PERMISSIONS.MQTT_MANAGE, PERMISSIONS.MACHINE_CONFIG]), MachineController.syncConfig);
router.post('/:id/trigger-vend', requireAnyPermission([PERMISSIONS.MQTT_DISPENSE, PERMISSIONS.MQTT_MANAGE]), MachineController.triggerVend);
router.post('/:id/update-static-qr', requireAnyPermission([PERMISSIONS.MQTT_MANAGE, PERMISSIONS.MACHINE_CONFIG]), MachineController.updateStaticQr);

export default router;
