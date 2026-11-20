import { Router } from 'express';
import { PaymentController } from '../controllers/payment.controller';
import { TransactionController } from '../controllers/transaction.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

// Public webhook endpoints for payment gateway S2S callbacks (PhonePe, Paytm, Razorpay, UPI)
router.post('/webhook', TransactionController.handlePaymentWebhook);
router.post('/callback', TransactionController.handlePaymentWebhook);
router.post('/phonepe', TransactionController.handlePaymentWebhook);
router.post('/refund', TransactionController.handleRefundWebhook);

router.use(authMiddleware);

// Payment configurations are confidential per-user, with Super Admin having complete access across all users
router.get('/', requirePermission(PERMISSIONS.PAYMENT_VIEW), PaymentController.listPaymentConfigs);
router.get('/me', PaymentController.getMyPaymentConfig);
router.post('/', requirePermission(PERMISSIONS.PAYMENT_CREATE), PaymentController.createPaymentConfig);
router.post('/reveal-me', PaymentController.revealPaymentCredentialsMe);
router.put('/:id', requirePermission(PERMISSIONS.PAYMENT_UPDATE), PaymentController.updatePaymentConfig);
router.delete('/:id', requirePermission(PERMISSIONS.PAYMENT_DELETE), PaymentController.deletePaymentConfig);
router.post('/:id/reveal', requirePermission(PERMISSIONS.PAYMENT_SECRET_VIEW), PaymentController.revealSecrets);

export default router;
