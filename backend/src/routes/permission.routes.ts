import { Router } from 'express';
import { PermissionController } from '../controllers/permission.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.PERMISSION_VIEW), PermissionController.getAllPermissions);
router.get('/:id', requirePermission(PERMISSIONS.PERMISSION_VIEW), PermissionController.getPermissionById);
router.get('/code/:code', requirePermission(PERMISSIONS.PERMISSION_VIEW), PermissionController.getPermissionByCode);
router.get('/module/:moduleName', requirePermission(PERMISSIONS.PERMISSION_VIEW), PermissionController.getPermissionsByModule);
router.post('/', requirePermission(PERMISSIONS.PERMISSION_CREATE), PermissionController.createPermission);
router.put('/:id', requirePermission(PERMISSIONS.PERMISSION_UPDATE), PermissionController.updatePermission);
router.delete('/:id', requirePermission(PERMISSIONS.PERMISSION_DELETE), PermissionController.deletePermission);

// Direct assignment
router.post('/assign', requirePermission(PERMISSIONS.PERMISSION_ASSIGN), PermissionController.assignDirectPermission);
router.delete('/:userId/:permissionId', requirePermission(PERMISSIONS.PERMISSION_ASSIGN), PermissionController.revokeDirectPermission);

export default router;
