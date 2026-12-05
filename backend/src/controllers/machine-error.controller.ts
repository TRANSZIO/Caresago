import { Response } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { machineErrorService } from '../services/machine-error.service';
import { authorizationService } from '../services/authorization.service';

export class MachineErrorController {
  static async listErrors(req: AuthenticatedRequest, res: Response) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const machineId = req.query.machineId ? parseInt(req.query.machineId as string, 10) : undefined;
      const status = req.query.status as string;
      const search = req.query.search as string;

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);

      const result = await machineErrorService.listErrors({
        requestingUserId: req.user!.id,
        isSuperAdmin,
        page,
        limit,
        machineId,
        status,
        search,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  static async resolveError(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await machineErrorService.resolveError(id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async markAsRead(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await machineErrorService.markAsRead(id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }
}
