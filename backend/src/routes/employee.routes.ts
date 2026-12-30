import { Router } from 'express';
import { EmployeeController } from '../controllers/employee.controller';
import { authMiddleware } from '../middleware/auth.middleware';

const router = Router();
router.use(authMiddleware);

router.get('/', EmployeeController.listEmployees);
router.get('/floor-machines', EmployeeController.getFloorMachines);
router.post('/', EmployeeController.createEmployee);
router.put('/:id', EmployeeController.updateEmployee);
router.post('/:id/use', EmployeeController.recordUsage);
router.post('/template', EmployeeController.downloadTemplate);
router.post('/bulk-import', EmployeeController.bulkImportEmployees);
router.post('/bulk-delete', EmployeeController.bulkDeleteEmployees);
router.delete('/:id', EmployeeController.deleteEmployee);

export default router;
