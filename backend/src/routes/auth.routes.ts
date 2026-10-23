import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { authRateLimitMiddleware } from '../middleware/rate-limit.middleware';

const router = Router();

router.post('/login', authRateLimitMiddleware, AuthController.login);
router.post('/refresh', AuthController.refreshToken);
router.post('/refresh-token', AuthController.refreshToken);
router.post('/logout', authMiddleware, AuthController.logout);
router.get('/me', authMiddleware, AuthController.getCurrentUser);
router.get('/session', authMiddleware, AuthController.getSession);
router.post('/check-email', AuthController.checkEmail);
router.post('/forgot-password/send-otp', authRateLimitMiddleware, AuthController.sendForgotPasswordOtp);
router.post('/forgot-password/reset', authRateLimitMiddleware, AuthController.resetPasswordWithOtp);

export default router;
