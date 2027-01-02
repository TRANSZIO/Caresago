import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';

async function nextTierCode(officeId: number, officeCode: string) {
  const count = await prisma.tier.count({ where: { office_id: officeId } });
  let n = count + 1;
  let tierCode = `${officeCode}-T${String(n).padStart(2, '0')}`;
  while (await prisma.tier.findUnique({ where: { tier_code: tierCode } })) {
    n += 1;
    tierCode = `${officeCode}-T${String(n).padStart(2, '0')}`;
  }
  return tierCode;
}

export class TierController {
  static async listTiers(req: Request, res: Response, next: NextFunction) {
    try {
      const officeId = req.query.office_id ? Number(req.query.office_id) : undefined;
      const tiers = await prisma.tier.findMany({
        where: officeId ? { office_id: officeId } : undefined,
        include: {
          employees: {
            select: { id: true, employee_id: true, employee_name: true, designation: true },
            orderBy: { employee_name: 'asc' },
          },
          floors: { select: { id: true, floor_name: true, floor_number: true } },
        },
        orderBy: { created_at: 'desc' },
      });
      res.json({ success: true, data: tiers });
    } catch (error) {
      next(error);
    }
  }

  static async createTier(req: Request, res: Response, next: NextFunction) {
    try {
      const { office_id, tier_name, tier_code, employee_ids } = req.body;
      if (!office_id || !tier_name) {
        return res.status(400).json({ success: false, message: 'office_id and tier_name are required' });
      }

      const office = await prisma.office.findUnique({ where: { id: Number(office_id) } });
      if (!office) {
        return res.status(404).json({ success: false, message: 'Office not found' });
      }

      const ids = Array.isArray(employee_ids) ? employee_ids.map(Number).filter((id) => Number.isFinite(id)) : [];
      let resolvedTierCode = tier_code ? String(tier_code).trim() : '';
      if (!resolvedTierCode || (await prisma.tier.findUnique({ where: { tier_code: resolvedTierCode } }))) {
        resolvedTierCode = await nextTierCode(office.id, office.office_code);
      }
      const name = String(tier_name).trim().slice(0, 50);

      const tier = await prisma.$transaction(async (tx) => {
        const created = await tx.tier.create({
          data: {
            office_id: office.id,
            tier_code: resolvedTierCode,
            tier_name: name,
            status: 'ACTIVE',
          },
        });

        if (ids.length > 0) {
          await tx.employee.updateMany({
            where: { id: { in: ids }, office_id: office.id },
            data: { tier_id: created.id, tier: name },
          });
        }

        return tx.tier.findUnique({
          where: { id: created.id },
          include: {
            employees: {
              select: { id: true, employee_id: true, employee_name: true, designation: true },
            },
            floors: { select: { id: true, floor_name: true, floor_number: true } },
          },
        });
      });

      res.status(201).json({ success: true, data: tier });
    } catch (error) {
      next(error);
    }
  }

  static async updateTier(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const { tier_name, status } = req.body;
      const tier = await prisma.tier.update({
        where: { id },
        data: {
          ...(tier_name !== undefined && { tier_name: String(tier_name).trim().slice(0, 50) }),
          ...(status !== undefined && { status: String(status).trim() }),
        },
        include: {
          employees: {
            select: { id: true, employee_id: true, employee_name: true, designation: true },
          },
          floors: { select: { id: true, floor_name: true, floor_number: true } },
        },
      });
      res.json({ success: true, data: tier });
    } catch (error) {
      next(error);
    }
  }

  static async deleteTier(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      await prisma.employee.updateMany({ where: { tier_id: id }, data: { tier_id: null } });
      await prisma.floor.updateMany({ where: { tier_id: id }, data: { tier_id: null } });
      await prisma.tier.delete({ where: { id } });
      res.json({ success: true, message: 'Tier deleted' });
    } catch (error) {
      next(error);
    }
  }
}
