import { Router } from 'express';
import { MachineController } from '../controllers/machine.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

router.get('/', MachineController.listMachines);
router.post('/upload-image', MachineController.uploadMachineImage);
router.post('/', MachineController.createMachine);
router.get('/:id', MachineController.getMachineById);
router.put('/:id', MachineController.updateMachine);
router.put('/:id/config', MachineController.updateMachineConfig);
router.delete('/:id', MachineController.deleteMachine);

// Remote MQTT triggers
router.post('/:id/sync-config', MachineController.syncConfig);
router.post('/:id/trigger-vend', MachineController.triggerVend);
router.post('/:id/update-static-qr', MachineController.updateStaticQr);

export default router;
