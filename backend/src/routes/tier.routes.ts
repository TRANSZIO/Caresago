import { Router } from 'express';
import { TierController } from '../controllers/tier.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();
router.use(authMiddleware);

router.get('/', TierController.listTiers);
router.post('/', TierController.createTier);
router.put('/:id', TierController.updateTier);
router.delete('/:id', TierController.deleteTier);

export default router;
