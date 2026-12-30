import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';

export class OfficeController {
  static async listOffices(req: Request, res: Response, next: NextFunction) {
    try {
      const search = (req.query.search as string) || '';
      const where: Record<string, unknown> = {};
      if (search) {
        where.OR = [
          { office_name: { contains: search } },
          { office_code: { contains: search } },
          { city: { contains: search } },
        ];
      }

      const offices = await prisma.office.findMany({
        where,
        include: {
          floors: { orderBy: { floor_number: 'asc' } },
          _count: { select: { floors: true, employees: true } },
        },
        orderBy: { created_at: 'desc' },
      });

      res.json({ success: true, data: offices });
    } catch (error) {
      next(error);
    }
  }

  static async getOfficeById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const office = await prisma.office.findUnique({
        where: { id },
        include: {
          floors: {
            orderBy: { floor_number: 'asc' },
            include: {
              tier: true,
              machines: { select: { id: true, machine_id: true, machine_name: true, status: true } },
            },
          },
          employees: { orderBy: [{ created_at: 'asc' }, { id: 'asc' }], include: { tier_ref: true } },
          tiers: {
            orderBy: { created_at: 'desc' },
            include: {
              employees: { select: { id: true, employee_id: true, employee_name: true } },
              floors: { select: { id: true, floor_name: true, floor_number: true } },
            },
          },
          _count: { select: { floors: true, employees: true } },
        },
      });
      if (!office) {
        return res.status(404).json({ success: false, message: 'Office not found' });
      }
      res.json({ success: true, data: office });
    } catch (error) {
      next(error);
    }
  }

  static async getOfficeTransactions(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const floors = await prisma.floor.findMany({
        where: { office_id: id },
        select: { id: true },
      });
      const floorIds = floors.map((f) => f.id);
      if (floorIds.length === 0) {
        return res.json({ success: true, data: [] });
      }
      const machines = await prisma.machine.findMany({
        where: { floor_id: { in: floorIds } },
        select: { id: true },
      });
      const machineIds = machines.map((m) => m.id);
      if (machineIds.length === 0) {
        return res.json({ success: true, data: [] });
      }
      const transactions = await prisma.machineTransaction.findMany({
        where: { machine_id: { in: machineIds } },
        include: {
          machine: { select: { id: true, machine_id: true, machine_name: true } },
          product: { select: { id: true, name: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 100,
      });
      res.json({ success: true, data: transactions });
    } catch (error) {
      next(error);
    }
  }

  static async createOffice(req: Request, res: Response, next: NextFunction) {
    try {
      const { office_name, office_code, address, city, state, location, status } = req.body;
      if (!office_name) {
        return res.status(400).json({ success: false, message: 'office_name is required' });
      }
      let generatedCode = office_code ? String(office_code).trim().toUpperCase() : '';
      if (!generatedCode || generatedCode === 'AUTO') {
        const csoOffices = await prisma.office.findMany({
          where: { office_code: { startsWith: 'CSO' } },
          select: { office_code: true },
        });
        let maxNum = 0;
        for (const o of csoOffices) {
          const num = parseInt(o.office_code.replace(/^CSO/i, ''), 10);
          if (!Number.isNaN(num) && num > maxNum) maxNum = num;
        }
        generatedCode = `CSO${String(maxNum + 1).padStart(3, '0')}`;
      }
      const locValue = location !== undefined ? String(location).trim() : null;
      const office = await prisma.office.create({
        data: {
          office_name: String(office_name).trim(),
          office_code: generatedCode,
          address: locValue || (address ? String(address).trim() : null),
          city: locValue || (city ? String(city).trim() : null),
          state: state ? String(state).trim() : null,
          status: status || 'ACTIVE',
        },
      });
      res.status(201).json({ success: true, data: office });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Office ID already exists. Please use a unique Office ID.',
        });
      }
      next(error);
    }
  }

  static async updateOffice(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const { office_name, address, city, state, location, status } = req.body;
      const locVal = location !== undefined ? (location ? String(location).trim() : null) : undefined;
      const office = await prisma.office.update({
        where: { id },
        data: {
          ...(office_name !== undefined && { office_name: String(office_name).trim() }),
          // Office ID (office_code) is immutable after creation
          ...(locVal !== undefined ? { address: locVal, city: locVal } : {}),
          ...(address !== undefined && { address: address ? String(address).trim() : null }),
          ...(city !== undefined && { city: city ? String(city).trim() : null }),
          ...(state !== undefined && { state: state ? String(state).trim() : null }),
          ...(status !== undefined && { status }),
        },
      });
      res.json({ success: true, data: office });
    } catch (error) {
      next(error);
    }
  }

  static async deleteOffice(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const floors = await prisma.floor.findMany({ where: { office_id: id }, select: { id: true } });
      const floorIds = floors.map((f) => f.id);

      const allMachines = await prisma.machine.findMany({
        where: { deleted_at: null },
        select: { id: true, floor_id: true, extra_data: true },
      });

      const targetMachines = allMachines.filter((m) => {
        const extra =
          m.extra_data && typeof m.extra_data === 'object' && !Array.isArray(m.extra_data)
            ? (m.extra_data as Record<string, unknown>)
            : {};
        return (m.floor_id && floorIds.includes(m.floor_id)) || Number(extra.office_id) === id;
      });

      await Promise.all(
        targetMachines.map((m) => {
          const extra =
            m.extra_data && typeof m.extra_data === 'object' && !Array.isArray(m.extra_data)
              ? { ...(m.extra_data as Record<string, unknown>) }
              : {};
          delete extra.office_id;
          delete extra.office_name;
          delete extra.office_code;
          delete extra.tier_ids;
          return prisma.machine.update({
            where: { id: m.id },
            data: {
              floor_id: null,
              office_visible: false,
              extra_data: extra as object,
            },
          });
        })
      );

      await prisma.office.delete({ where: { id } });
      res.json({ success: true, message: 'Office deleted' });
    } catch (error) {
      next(error);
    }
  }

  static async listFloors(req: Request, res: Response, next: NextFunction) {
    try {
      const officeId = req.query.office_id ? Number(req.query.office_id) : undefined;
      const floors = await prisma.floor.findMany({
        where: officeId ? { office_id: officeId } : undefined,
        include: {
          office: { select: { id: true, office_name: true, office_code: true } },
          tier: true,
        },
        orderBy: [{ office_id: 'asc' }, { floor_number: 'asc' }],
      });
      res.json({ success: true, data: floors });
    } catch (error) {
      next(error);
    }
  }

  static async createFloor(req: Request, res: Response, next: NextFunction) {
    try {
      const { office_id, floor_name, floor_number, status, machine_ids, tier_id } = req.body;
      if (!office_id || !floor_name || floor_number === undefined) {
        return res.status(400).json({ success: false, message: 'office_id, floor_name, floor_number are required' });
      }
      const floor = await prisma.floor.create({
        data: {
          office_id: Number(office_id),
          floor_name: String(floor_name).trim(),
          floor_number: Number(floor_number),
          status: status || 'ACTIVE',
          ...(tier_id ? { tier_id: Number(tier_id) } : {}),
        },
      });
      if (Array.isArray(machine_ids) && machine_ids.length > 0) {
        const conflict = await prisma.machine.findFirst({
          where: { id: { in: machine_ids.map(Number) }, floor_id: { not: null } },
          select: { machine_id: true },
        });
        if (conflict) {
          return res.status(400).json({
            success: false,
            message: `Machine ${conflict.machine_id} is already assigned to another floor.`,
          });
        }
        await prisma.machine.updateMany({
          where: { id: { in: machine_ids.map(Number) }, floor_id: null },
          data: { floor_id: floor.id },
        });
      }
      res.status(201).json({ success: true, data: floor });
    } catch (error) {
      next(error);
    }
  }

  static async updateFloor(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const { office_id, floor_name, floor_number, status, machine_ids, tier_id } = req.body;
      const floor = await prisma.floor.update({
        where: { id },
        data: {
          ...(office_id !== undefined && { office_id: Number(office_id) }),
          ...(floor_name !== undefined && { floor_name: String(floor_name).trim() }),
          ...(floor_number !== undefined && { floor_number: Number(floor_number) }),
          ...(status !== undefined && { status }),
          ...(tier_id !== undefined && { tier_id: tier_id ? Number(tier_id) : null }),
        },
      });
      if (Array.isArray(machine_ids)) {
        await prisma.machine.updateMany({ where: { floor_id: id }, data: { floor_id: null } });
        if (machine_ids.length > 0) {
          const conflict = await prisma.machine.findFirst({
            where: {
              id: { in: machine_ids.map(Number) },
              floor_id: { not: null },
              NOT: { floor_id: id },
            },
            select: { machine_id: true },
          });
          if (conflict) {
            return res.status(400).json({
              success: false,
              message: `Machine ${conflict.machine_id} is already assigned to another floor.`,
            });
          }
          await prisma.machine.updateMany({
            where: { id: { in: machine_ids.map(Number) } },
            data: { floor_id: id },
          });
        }
      }
      res.json({ success: true, data: floor });
    } catch (error) {
      next(error);
    }
  }

  static async deleteFloor(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      await prisma.floor.delete({ where: { id } });
      res.json({ success: true, message: 'Floor deleted' });
    } catch (error) {
      next(error);
    }
  }

  static async moveMachine(req: Request, res: Response, next: NextFunction) {
    try {
      const { machine_id, destination_office_id, floor_id, tier_ids } = req.body;
      if (!machine_id || !destination_office_id) {
        return res.status(400).json({
          success: false,
          message: 'machine_id and destination_office_id are required',
        });
      }

      const machine = await prisma.machine.findUnique({ where: { id: Number(machine_id) } });
      if (!machine || machine.deleted_at) {
        return res.status(404).json({ success: false, message: 'Machine not found' });
      }
      const existingExtraCheck =
        machine.extra_data && typeof machine.extra_data === 'object' && !Array.isArray(machine.extra_data)
          ? (machine.extra_data as Record<string, unknown>)
          : {};
      if (machine.floor_id || existingExtraCheck.office_id) {
        return res.status(400).json({
          success: false,
          message: 'Machine is already assigned to an office. Remove it from the current office before moving.',
        });
      }

      const destOffice = await prisma.office.findUnique({
        where: { id: Number(destination_office_id) },
        include: { floors: { orderBy: { floor_number: 'asc' } } },
      });
      if (!destOffice) {
        return res.status(404).json({ success: false, message: 'Destination office not found' });
      }

      let targetFloorId: number | null = null;
      if (floor_id) {
        const floor = await prisma.floor.findFirst({
          where: { id: Number(floor_id), office_id: destOffice.id },
        });
        if (!floor) {
          return res.status(400).json({
            success: false,
            message: 'Selected floor does not belong to destination office',
          });
        }
        targetFloorId = floor.id;
      }

      const rawTierIds: string[] = Array.isArray(tier_ids) ? tier_ids.map(String) : [];

      const updatedMachine = await prisma.$transaction(async (tx) => {
        // Remove all previous office tier mappings
        await tx.machineTier.deleteMany({ where: { machine_id: machine.id } });

        // Link any matching DB Tier records in destination office
        if (rawTierIds.length > 0) {
          const matchingDbTiers = await tx.tier.findMany({
            where: {
              office_id: destOffice.id,
              OR: [
                { tier_code: { in: rawTierIds } },
                { tier_name: { in: rawTierIds } },
              ],
            },
            select: { id: true },
          });
          if (matchingDbTiers.length > 0) {
            await tx.machineTier.createMany({
              data: matchingDbTiers.map((t) => ({ machine_id: machine.id, tier_id: t.id })),
              skipDuplicates: true,
            });
          }
        }

        const existingExtra =
          machine.extra_data && typeof machine.extra_data === 'object' && !Array.isArray(machine.extra_data)
            ? (machine.extra_data as Record<string, unknown>)
            : {};

        return tx.machine.update({
          where: { id: machine.id },
          data: {
            floor_id: targetFloorId,
            extra_data: {
              ...existingExtra,
              office_id: destOffice.id,
              office_name: destOffice.office_name,
              office_code: destOffice.office_code,
              tier_ids: rawTierIds,
            },
          },
          include: {
            floor: {
              include: {
                office: { select: { id: true, office_name: true, office_code: true } },
              },
            },
            machine_tiers: { include: { tier: true } },
          },
        });
      });

      res.json({
        success: true,
        data: updatedMachine,
        message: `Machine moved to ${destOffice.office_name} successfully`,
      });
    } catch (error) {
      next(error);
    }
  }
}
