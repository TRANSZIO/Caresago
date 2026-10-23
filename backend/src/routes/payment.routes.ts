import { Router } from 'express';
import { PaymentController } from '../controllers/payment.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();

router.use(authMiddleware);

// Payment configurations are confidential per-user, with Super Admin having complete access across all users
router.get('/', PaymentController.listPaymentConfigs);
router.get('/me', PaymentController.getMyPaymentConfig);
router.post('/', PaymentController.createPaymentConfig);
router.post('/reveal-me', PaymentController.revealPaymentCredentialsMe);
router.put('/:id', PaymentController.updatePaymentConfig);
router.delete('/:id', PaymentController.deletePaymentConfig);
router.post('/:id/reveal', PaymentController.revealSecrets);

export default router;
