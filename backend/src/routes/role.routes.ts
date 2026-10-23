import { Router } from 'express';
import { RoleController } from '../controllers/role.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.ROLE_VIEW), RoleController.listRoles);
router.get('/:id', requirePermission(PERMISSIONS.ROLE_VIEW), RoleController.getRoleById);
router.get('/code/:code', requirePermission(PERMISSIONS.ROLE_VIEW), RoleController.getRoleByCode);
router.post('/', requirePermission(PERMISSIONS.ROLE_CREATE), RoleController.createRole);
router.put('/:id', requirePermission(PERMISSIONS.ROLE_UPDATE), RoleController.updateRole);
router.delete('/:id', requirePermission(PERMISSIONS.ROLE_DELETE), RoleController.deleteRole);
router.put('/:roleId/permissions', requirePermission(PERMISSIONS.ROLE_UPDATE), RoleController.assignPermissionsToRole);
router.post('/assign', requirePermission(PERMISSIONS.ROLE_ASSIGN), RoleController.assignRole);
router.post('/unassign', requirePermission(PERMISSIONS.ROLE_ASSIGN), RoleController.unassignRole);

export default router;
