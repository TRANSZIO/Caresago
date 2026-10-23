import { Response } from 'express';
import path from 'path';
import fs from 'fs';
import { AuthenticatedRequest } from '../types/auth';
import { productService } from '../services/product.service';
import { authorizationService } from '../services/authorization.service';

export class ProductController {
  static async uploadProductImage(req: AuthenticatedRequest, res: Response) {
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

      const uploadsDir = path.join(process.cwd(), 'uploads', 'products');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const cleanFilename = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.webp`;
      const filePath = path.join(uploadsDir, cleanFilename);

      await fs.promises.writeFile(filePath, buffer);

      const host = req.get('host') || 'localhost:5000';
      const protocol = req.protocol === 'https' ? 'https' : 'http';
      const publicUrl = `${protocol}://${host}/uploads/products/${cleanFilename}`;

      return res.status(200).json({
        success: true,
        data: {
          url: publicUrl,
          relative_path: `/uploads/products/${cleanFilename}`,
          filename: cleanFilename,
          size_bytes: buffer.length,
          format: 'webp',
        },
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  static async listProducts(req: AuthenticatedRequest, res: Response) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;
      const search = req.query.search as string;
      const category = req.query.category as string;
      const status = req.query.status as string;

      const isSuperAdmin = await authorizationService.isGlobalSuperAdmin(req.user!.id);

      const result = await productService.listProducts({
        page,
        limit,
        search,
        category,
        status,
        requestingUserId: req.user!.id,
        isSuperAdmin,
      });
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  static async verifyProductCode(req: AuthenticatedRequest, res: Response) {
    try {
      const code = (req.query.code as string)?.trim().toUpperCase();
      const excludeId = req.query.excludeId ? parseInt(req.query.excludeId as string, 10) : undefined;

      if (!code) {
        return res.status(400).json({ success: false, message: 'Code parameter is required.' });
      }

      const available = await productService.verifyProductCode(code, excludeId);
      return res.status(200).json({
        success: true,
        data: {
          code,
          available,
          message: available ? 'Product code is unique and available.' : 'Product code is already in use.',
        },
      });
    } catch (error: any) {
      return res.status(500).json({ success: false, message: error.message });
    }
  }

  static async getProductById(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const product = await productService.getProductById(id);
      return res.status(200).json({ success: true, data: product });
    } catch (error: any) {
      return res.status(404).json({ success: false, message: error.message });
    }
  }

  static async createProduct(req: AuthenticatedRequest, res: Response) {
    try {
      const { product_code, name, price } = req.body;
      if (!product_code || !name) {
        return res.status(400).json({
          success: false,
          message: 'Product code and product name are required.',
        });
      }

      const product = await productService.createProduct(req.body, req.user!.id);
      return res.status(201).json({ success: true, data: product });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async updateProduct(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const updated = await productService.updateProduct(id, req.body, req.user?.id);
      return res.status(200).json({ success: true, data: updated });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }

  static async deleteProduct(req: AuthenticatedRequest, res: Response) {
    try {
      const id = parseInt(req.params.id as string, 10);
      const result = await productService.deleteProduct(id, req.user?.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error: any) {
      return res.status(400).json({ success: false, message: error.message });
    }
  }
}
