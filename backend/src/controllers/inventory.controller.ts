import { Response } from 'express';
import { AuthenticatedRequest } from '../types/auth';
import { inventoryService } from '../services/inventory.service';

export class InventoryController {
  static async getMachineInventory(req: AuthenticatedRequest, res: Response) {
    try {
      const machineId = parseInt(req.params.machineId as string, 10);
      const inventory = await inventoryService.getMachineInventory(machineId, req.user!.id);
      return res.status(200).json({ success: true, data: inventory });
    } catch (error: any) {
      return res.status(error.status || 500).json({ success: false, message: error.message });
    }
  }

  static async createSpring(req: AuthenticatedRequest, res: Response) {
    try {
      const machineId = parseInt(req.params.machineId as string, 10);
      const created = await inventoryService.createSpring(machineId, req.body, req.user!.id);
      return res.status(201).json({ success: true, data: created });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async updateSpring(req: AuthenticatedRequest, res: Response) {
    try {
      const springId = parseInt(req.params.springId as string, 10);
      const updated = await inventoryService.updateSpring(springId, req.body, req.user!.id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async deleteSpring(req: AuthenticatedRequest, res: Response) {
    try {
      const springId = parseInt(req.params.springId as string, 10);
      const result = await inventoryService.deleteSpring(springId, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async refillSpring(req: AuthenticatedRequest, res: Response) {
    try {
      const springId = parseInt(req.params.springId as string, 10);
      const quantity = req.body.quantity !== undefined ? parseInt(req.body.quantity, 10) : undefined;
      const refilled = await inventoryService.refillSpring(springId, quantity, req.user!.id);
      return res.status(200).json({ success: true, data: refilled });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async refillAllSprings(req: AuthenticatedRequest, res: Response) {
    try {
      const machineId = parseInt(req.params.machineId as string, 10);
      const items = Array.isArray(req.body?.items) ? req.body.items : undefined;
      const result = await inventoryService.refillAllMachineSprings(machineId, items, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async resetSpringError(req: AuthenticatedRequest, res: Response) {
    try {
      const springId = parseInt(req.params.springId as string, 10);
      const updated = await inventoryService.resetSpringError(springId, req.user!.id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async resetAllSpringErrors(req: AuthenticatedRequest, res: Response) {
    try {
      const machineId = parseInt(req.params.machineId as string, 10);
      const result = await inventoryService.resetAllSpringErrors(machineId, req.user!.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }
}
