import { Router } from 'express';
import { TransactionController } from '../controllers/transaction.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

// Public webhook endpoints for payment gateway S2S callbacks (PhonePe, Paytm, Razorpay, UPI)
router.post('/webhook', TransactionController.handlePaymentWebhook);
router.post('/callback', TransactionController.handlePaymentWebhook);

// Protected transaction routes
router.use(authMiddleware);

router.get('/', TransactionController.listTransactions);
router.get('/:id', TransactionController.getTransactionById);
router.post('/confirm-dispense', TransactionController.confirmAndDispense);
router.post('/:id/refund', TransactionController.refundTransaction);

export default router;
