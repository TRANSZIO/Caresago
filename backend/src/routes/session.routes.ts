import { Router } from 'express';
import { SessionController } from '../controllers/session.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.SESSION_VIEW), SessionController.listSessions);
router.get('/active', requirePermission(PERMISSIONS.SESSION_VIEW), SessionController.getAllActiveSessions);
router.get('/user/:userId', requirePermission(PERMISSIONS.SESSION_VIEW), SessionController.getSessionsByUserId);
router.get('/:id', requirePermission(PERMISSIONS.SESSION_VIEW), SessionController.getSessionById);
router.delete('/:id', requirePermission(PERMISSIONS.SESSION_REVOKE), SessionController.revokeSession);
router.delete('/user/:userId', requirePermission(PERMISSIONS.SESSION_REVOKE), SessionController.revokeAllUserSessions);

export default router;
