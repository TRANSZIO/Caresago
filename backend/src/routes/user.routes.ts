import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';
import { PaymentController } from '../controllers/payment.controller';

const router = Router();

router.use(authMiddleware);

// Coffee vending identity verification reveal endpoint
router.post('/me/reveal-payment-credentials', PaymentController.revealPaymentCredentialsMe);

// User CRUD
router.get('/generate-employee-id', requirePermission(PERMISSIONS.USER_CREATE), UserController.generateEmployeeId);
router.get('/', requirePermission(PERMISSIONS.USER_VIEW), UserController.listUsers);
router.get('/:id', requirePermission(PERMISSIONS.USER_VIEW), UserController.getUserById);
router.get('/username/:username', requirePermission(PERMISSIONS.USER_VIEW), UserController.getUserByUsername);
router.post('/', requirePermission(PERMISSIONS.USER_CREATE), UserController.createUser);
router.put('/:id', requirePermission(PERMISSIONS.USER_UPDATE), UserController.updateUser);
router.patch('/:id/status', requirePermission(PERMISSIONS.USER_STATUS), UserController.updateUserStatus);
router.delete('/:id', requirePermission(PERMISSIONS.USER_DELETE), UserController.deleteUser);

// User Direct Permissions (matching cpip)
router.put('/:userId/permissions', requirePermission(PERMISSIONS.USER_UPDATE), (req, res, next) => {
  return UserController.assignUserPermissions(req, res, next);
});

// User Password Management (matching cpip)
router.put('/:id/change-password', UserController.changePassword);

// User Login History (matching cpip)
router.get('/:userId/login-history', requirePermission(PERMISSIONS.AUDIT_VIEW), UserController.getUserLoginHistory);

export default router;
