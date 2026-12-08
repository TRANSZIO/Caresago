import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { AuthenticatedRequest } from '../types/auth';
import { machineService } from '../services/machine.service';
import { authorizationService } from '../services/authorization.service';
import { buildUploadPublicUrl } from '../utils/upload-url';

export class MachineController {
  static async uploadMachineImage(req: AuthenticatedRequest, res: Response) {
    try {
      const { image, filename } = req.body;
      if (!image || typeof image !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Base64 image data is required.',
        });
      }

      // Extract base64 payload
      const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      let buffer: Buffer;
      if (matches && matches.length === 3) {
        buffer = Buffer.from(matches[2], 'base64');
      } else {
        buffer = Buffer.from(image, 'base64');
      }

      // Strict max file size validation (< 500 KB)
      if (buffer.length > 500 * 1024) {
        return res.status(400).json({
          success: false,
          message: `Image size exceeds the maximum allowed 500 KB limit (received ${(buffer.length / 1024).toFixed(1)} KB).`,
        });
      }

      const uploadsDir = path.join(process.cwd(), 'uploads', 'machines');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const cleanFilename = `mach_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.webp`;
      const filePath = path.join(uploadsDir, cleanFilename);

      await fs.promises.writeFile(filePath, buffer);

      const { url: publicUrl, relativePath } = buildUploadPublicUrl(req, 'machines', cleanFilename);

      return res.status(200).json({
        success: true,
        data: {
          url: publicUrl,
          relative_path: relativePath,
          filename: cleanFilename,
          size_bytes: buffer.length,
          format: 'webp',
        },
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }
  static async listMachines(req: AuthenticatedRequest, res: Response) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const search = req.query.search as string;
      const status = req.query.status as string;
      const connection = req.query.connection as string;
      const productMode = req.query.productMode as string;
      const paymentType = (req.query.paymentType || req.query.paymentFilter) as string;
      const connectivity = req.query.connectivity as string;

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);

      const result = await machineService.listMachines({
        requestingUserId: req.user!.id,
        isSuperAdmin,
        page,
        limit,
        search,
        status,
        connection,
        productMode,
        paymentType,
        connectivity,
      });

      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }

  static async getMachineById(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);

      const machine = await machineService.getMachineById(id, req.user!.id, isSuperAdmin);
      return res.status(200).json({ success: true, data: machine });
    } catch (error: any) {
      return res.status(error.status || 404).json({ success: false, message: error.message });
    }
  }

  static async createMachine(req: AuthenticatedRequest, res: Response) {
    try {
      const { machine_id, machine_name } = req.body;
      if (!machine_id || !machine_name) {
        return res.status(400).json({
          success: false,
          message: 'machine_id and machine_name are required.',
        });
      }

      const machine = await machineService.createMachine(req.body, req.user!.id);
      return res.status(201).json({ success: true, data: machine });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async updateMachine(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await machineService.updateMachine(id, req.body, req.user!.id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async deleteMachine(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const result = await machineService.deleteMachine(id, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async updateMachineConfig(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await machineService.updateMachineConfig(id, req.body, req.user!.id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async syncConfig(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const result = await machineService.syncConfigurationOverMqtt(id, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async triggerVend(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const springNumber = req.body.spring_number ? parseInt(req.body.spring_number, 10) : 1;
      const amount = req.body.amount ? parseFloat(req.body.amount) : 5;

      const result = await machineService.triggerTestVend(id, springNumber, amount, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async updateStaticQr(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const { static_qr_url, qr_code_id, store_id, upi_category, payment_detail_id } = req.body || {};
      const result = await machineService.updateStaticQr(id, req.user!.id, {
        ...(static_qr_url !== undefined ? { static_qr_url } : {}),
        ...(qr_code_id !== undefined ? { qr_code_id } : {}),
        ...(store_id !== undefined ? { store_id } : {}),
        ...(upi_category !== undefined ? { upi_category: Number(upi_category) } : {}),
        ...(payment_detail_id !== undefined ? { payment_detail_id } : {}),
      });
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }
}
