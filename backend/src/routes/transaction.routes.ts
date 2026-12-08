import { Router } from 'express';
import { TransactionController } from '../controllers/transaction.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

// Public webhook endpoints for payment gateway S2S callbacks (PhonePe, Paytm, Razorpay, UPI)
router.post('/webhook', TransactionController.handlePaymentWebhook);
router.post('/callback', TransactionController.handlePaymentWebhook);
router.post('/phonepe', TransactionController.handlePaymentWebhook);
router.post('/refund', TransactionController.handleRefundWebhook);

// Protected transaction routes
router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.TRANSACTION_VIEW), TransactionController.listTransactions);
router.get('/summary', requirePermission(PERMISSIONS.TRANSACTION_VIEW), TransactionController.getRevenueSummary);
router.get('/analytics', requireAnyPermission([PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.TRANSACTION_VIEW, PERMISSIONS.MACHINE_VIEW]), TransactionController.getDashboardAnalytics);
router.get('/:id', requirePermission(PERMISSIONS.TRANSACTION_VIEW), TransactionController.getTransactionById);
router.post('/confirm-dispense', requirePermission(PERMISSIONS.TRANSACTION_VIEW), TransactionController.confirmAndDispense);
router.post('/:id/refund', requirePermission(PERMISSIONS.TRANSACTION_REFUND), TransactionController.refundTransaction);

export default router;
