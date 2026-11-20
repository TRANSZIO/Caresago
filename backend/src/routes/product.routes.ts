import { Router } from 'express';
import { ProductController } from '../controllers/product.controller';
import { authMiddleware } from '../middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { PERMISSIONS } from '../constants/permissions';

const router = Router();

router.use(authMiddleware);

router.get('/', requirePermission(PERMISSIONS.PRODUCT_VIEW), ProductController.listProducts);
router.get('/verify-code', requireAnyPermission([PERMISSIONS.PRODUCT_CREATE, PERMISSIONS.PRODUCT_UPDATE]), ProductController.verifyProductCode);
router.post('/upload-image', requireAnyPermission([PERMISSIONS.PRODUCT_CREATE, PERMISSIONS.PRODUCT_UPDATE]), ProductController.uploadProductImage);
router.post('/', requirePermission(PERMISSIONS.PRODUCT_CREATE), ProductController.createProduct);
router.get('/:id', requirePermission(PERMISSIONS.PRODUCT_VIEW), ProductController.getProductById);
router.put('/:id', requirePermission(PERMISSIONS.PRODUCT_UPDATE), ProductController.updateProduct);
router.delete('/:id', requirePermission(PERMISSIONS.PRODUCT_DELETE), ProductController.deleteProduct);

export default router;
