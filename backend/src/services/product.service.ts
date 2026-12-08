import { prisma } from '../config/database';
import { eventPublisher } from '../realtime/event-publisher';
import { REALTIME_EVENTS } from '../constants/events';
import { auditService } from './audit.service';
import { authorizationService } from './authorization.service';

export interface CreateProductParams {
  product_code: string;
  item_number?: number;
  name: string;
  description?: string;
  category?: string;
  price?: number;
  image_url?: string;
}

export interface UpdateProductParams {
  item_number?: number;
  name?: string;
  description?: string;
  category?: string;
  price?: number;
  image_url?: string;
  status?: string;
}

export class ProductService {
  private static instance: ProductService;

  static getInstance(): ProductService {
    if (!ProductService.instance) {
      ProductService.instance = new ProductService();
    }
    return ProductService.instance;
  }

  async listProducts(params: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    status?: string;
    requestingUserId?: number;
    isSuperAdmin?: boolean;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, Math.min(100, params.limit || 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    const andConditions: any[] = [];

    // OEM-based scoping: Non-superadmins only view products created by their OEM organization (or superadmin master products)
    if (!params.isSuperAdmin && params.requestingUserId) {
      const orgUserIds = await authorizationService.getOrganizationUserIds(params.requestingUserId);
      const superAdminIds = await authorizationService.getSuperAdminUserIds();
      const allowedCreatorIds = [...new Set([...orgUserIds, ...superAdminIds])];

      andConditions.push({
        OR: [
          { created_by: { in: allowedCreatorIds } },
          { created_by: null },
        ],
      });
    }

    if (params.search) {
      andConditions.push({
        OR: [
          { product_code: { contains: params.search } },
          { name: { contains: params.search } },
          { description: { contains: params.search } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    if (params.category) where.category = params.category;
    if (params.status) where.status = params.status;

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        include: {
          _count: { select: { springs: true, transactions: true } },
        },
      }),
      prisma.product.count({ where }),
    ]);

    // Attach creator username/details for UI visibility (especially for SuperAdmin)
    const creatorIds = items
      .map((p) => p.created_by)
      .filter((id): id is number => typeof id === 'number');

    let creatorMap = new Map<number, { id: number; username: string; full_name: string | null }>();
    if (creatorIds.length > 0) {
      const creators = await prisma.user.findMany({
        where: { id: { in: [...new Set(creatorIds)] } },
        select: { id: true, username: true, full_name: true },
      });
      creatorMap = new Map(creators.map((c) => [c.id, c]));
    }

    const enrichedItems = items.map((prod) => ({
      ...prod,
      creator: prod.created_by ? creatorMap.get(prod.created_by) || null : null,
    }));

    return {
      items: enrichedItems,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async verifyProductCode(code: string, excludeId?: number): Promise<boolean> {
    const existing = await prisma.product.findFirst({
      where: {
        product_code: code.trim().toUpperCase(),
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    return !existing;
  }

  async getProductById(id: number) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        springs: {
          include: { machine: { select: { id: true, machine_id: true, machine_name: true } } },
        },
      },
    });

    if (!product) throw new Error('Product not found');

    let creator = null;
    if (product.created_by) {
      creator = await prisma.user.findUnique({
        where: { id: product.created_by },
        select: { id: true, username: true, full_name: true },
      });
    }

    return {
      ...product,
      creator,
    };
  }

  async createProduct(params: CreateProductParams, creatorId: number) {
    const existing = await prisma.product.findUnique({
      where: { product_code: params.product_code.trim().toUpperCase() },
    });

    if (existing) {
      throw new Error(`Product with code '${params.product_code}' already exists.`);
    }

    const priceValue = params.price !== undefined && !isNaN(Number(params.price))
      ? Number(params.price)
      : 0;

    const product = await prisma.product.create({
      data: {
        product_code: params.product_code.trim().toUpperCase(),
        name: params.name.trim(),
        description: params.description?.trim() || null,
        category: params.category?.trim() || null,
        price: priceValue,
        image_url: params.image_url?.trim() || null,
        created_by: creatorId,
        status: 'ACTIVE',
      },
    });

    eventPublisher.publish({
      event: REALTIME_EVENTS.PRODUCT_CREATED,
      entity: 'PRODUCT',
      entity_id: product.id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: product,
    });

    await auditService.recordHistory({
      entity_type: 'PRODUCT',
      entity_id: product.id,
      action: 'PRODUCT_CREATED',
      new_data: { product_code: product.product_code, name: product.name, price: product.price },
      changed_by: creatorId,
      message: `Product '${product.name}' (${product.product_code}) created`,
    });

    return product;
  }

  async updateProduct(id: number, params: UpdateProductParams, updaterId?: number) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new Error('Product not found');

    const updateData: any = {};
    if (params.name !== undefined) updateData.name = params.name.trim();
    if (params.category !== undefined) updateData.category = params.category?.trim() || null;
    if (params.description !== undefined) updateData.description = params.description?.trim() || null;
    if (params.image_url !== undefined) updateData.image_url = params.image_url?.trim() || null;
    if (params.price !== undefined && !isNaN(Number(params.price))) updateData.price = Number(params.price);
    if (params.status !== undefined) updateData.status = params.status;

    const updated = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    // Keep linked machine springs' price synced when product price changes
    if (updateData.price !== undefined) {
      await prisma.machineSpring.updateMany({
        where: { product_id: id },
        data: { price: updated.price },
      });
    }

    eventPublisher.publish({
      event: REALTIME_EVENTS.PRODUCT_UPDATED,
      entity: 'PRODUCT',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: updated,
    });

    await auditService.recordHistory({
      entity_type: 'PRODUCT',
      entity_id: id,
      action: 'PRODUCT_UPDATED',
      old_data: { name: existing.name, price: existing.price, status: existing.status },
      new_data: updateData,
      changed_by: updaterId,
      message: `Product '${existing.name}' (${existing.product_code}) updated`,
    });

    return updated;
  }

  async deleteProduct(id: number, deleterId?: number) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new Error('Product not found');

    await prisma.product.delete({ where: { id } });

    eventPublisher.publish({
      event: REALTIME_EVENTS.PRODUCT_DELETED,
      entity: 'PRODUCT',
      entity_id: id,
      version: 1,
      timestamp: new Date().toISOString(),
      data: { id },
    });

    await auditService.recordHistory({
      entity_type: 'PRODUCT',
      entity_id: id,
      action: 'PRODUCT_DELETED',
      old_data: { product_code: existing.product_code, name: existing.name },
      changed_by: deleterId,
      message: `Product '${existing.name}' (${existing.product_code}) deleted`,
    });

    return { success: true, message: 'Product deleted successfully' };
  }
}

export const productService = ProductService.getInstance();
