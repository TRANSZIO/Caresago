import { Request, Response, NextFunction } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../config/database';

const getIndiaDateKeys = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const today = `${values.year}-${values.month}-${values.day}`;

  return { today, month: today.slice(0, 7) };
};


export class EmployeeController {
  static async listEmployees(req: Request, res: Response, next: NextFunction) {
    try {
      const officeId = req.query.office_id ? Number(req.query.office_id) : undefined;
      const search = (req.query.search as string) || '';
      const where: Record<string, unknown> = {};
      if (officeId) where.office_id = officeId;
      if (search) {
        where.OR = [
          { employee_id: { contains: search } },
          { employee_name: { contains: search } },
          { email: { contains: search } },
        ];
      }

      const employees = await prisma.employee.findMany({
        where,
        include: {
          office: { select: { id: true, office_name: true, office_code: true } },
          tier_ref: { select: { id: true, tier_code: true, tier_name: true } },
        },
        orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
      });
      res.json({ success: true, data: employees });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async getFloorMachines(req: Request, res: Response, next: NextFunction) {
    try {
      const officeId = Number(req.query.office_id);
      const floorId = Number(req.query.floor_id);
      if (!officeId || !floorId) {
        return res.json({ success: true, data: [] });
      }
      const floor = await prisma.floor.findFirst({
        where: { id: floorId, office_id: officeId },
      });
      if (!floor) {
        return res.status(400).json({ success: false, message: 'Floor does not belong to this office' });
      }
      const machines = await prisma.machine.findMany({
        where: {
          deleted_at: null,
          floor_id: floorId,
          office_visible: true,
        },
        select: {
          id: true,
          machine_id: true,
          machine_name: true,
          floor_id: true,
          status: true,
        },
        orderBy: { machine_name: 'asc' },
      });
      res.json({ success: true, data: machines });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async createEmployee(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        employee_id,
        employee_code,
        employee_name,
        email,
        phone,
        office_id,
        floor_id,
        machine_id,
        tier,
        tier_id,
        designation,
        daily_limit,
        monthly_limit,
        monthly_bonus,
        carried_forward_bonus,
        bonus,
        yearly_limit,
        status,
      } = req.body;

      if (!employee_id || !employee_name || !office_id) {
        return res.status(400).json({ success: false, message: 'employee_id, employee_name, and office_id are required' });
      }

      const empId = String(employee_id).trim();
      let resolvedTierName = tier ? String(tier).trim() : 'Tier 1';
      let resolvedTierId: number | null = null;
      if (tier_id) {
        const tierRecord = await prisma.tier.findFirst({
          where: { id: Number(tier_id), office_id: Number(office_id) },
        });
        if (!tierRecord) {
          return res.status(400).json({ success: false, message: 'Tier does not belong to this office' });
        }
        resolvedTierId = tierRecord.id;
        resolvedTierName = tierRecord.tier_name;
      }

      if (floor_id) {
        const floorRecord = await prisma.floor.findFirst({
          where: { id: Number(floor_id), office_id: Number(office_id) },
        });
        if (!floorRecord) {
          return res.status(400).json({ success: false, message: 'Floor does not belong to this office' });
        }
      }

      if (machine_id) {
        if (!floor_id) {
          return res.status(400).json({ success: false, message: 'Floor must be selected before assigning a machine' });
        }
        const machineRecord = await prisma.machine.findFirst({
          where: {
            id: Number(machine_id),
            deleted_at: null,
            floor_id: Number(floor_id),
            floor: { office_id: Number(office_id) },
          },
        });
        if (!machineRecord) {
          return res.status(400).json({
            success: false,
            message: 'Selected machine does not belong to the employee assigned Floor and Office',
          });
        }
      }

      const employee = await prisma.employee.create({
        data: {
          employee_id: empId,
          employee_code: employee_code ? String(employee_code).trim() : empId,
          employee_name: String(employee_name).trim(),
          email: email ? String(email).trim().toLowerCase() : `${empId.toLowerCase()}@cafesago.local`,
          phone: phone ? String(phone).trim() : null,
          office_id: Number(office_id),
          floor_id: floor_id ? Number(floor_id) : null,
          machine_id: machine_id ? Number(machine_id) : null,
          tier: resolvedTierName,
          ...(resolvedTierId ? { tier_id: resolvedTierId } : {}),
          designation: designation ? String(designation).trim() : null,
          daily_limit: daily_limit !== undefined ? Number(daily_limit) : 0,
          monthly_limit: monthly_limit !== undefined ? Number(monthly_limit) : 0,
          monthly_bonus: monthly_bonus !== undefined ? Number(monthly_bonus) : bonus !== undefined ? Number(bonus) : 0,
          monthly_bonus_remaining: monthly_bonus !== undefined ? Number(monthly_bonus) : bonus !== undefined ? Number(bonus) : 0,
          daily_limit_total: daily_limit !== undefined ? Number(daily_limit) : 0,
          monthly_limit_total: monthly_limit !== undefined ? Number(monthly_limit) : 0,
          daily_reset_date: getIndiaDateKeys().today,
          monthly_reset_period: getIndiaDateKeys().month,
          carried_forward_bonus: 0,
          yearly_limit: yearly_limit !== undefined ? Number(yearly_limit) : 0,
          status: status || 'ACTIVE',
        },
        include: {
          office: { select: { id: true, office_name: true, office_code: true } },
          tier_ref: { select: { id: true, tier_code: true, tier_name: true } },
        },
      });
      res.status(201).json({ success: true, data: employee });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async updateEmployee(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const {
        employee_id,
        employee_name,
        floor_id,
        machine_id,
        tier,
        designation,
        daily_limit,
        monthly_limit,
        monthly_bonus,
        bonus,
        yearly_limit,
        status,
      } = req.body;

      const existing = await prisma.employee.findUnique({ where: { id } });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Employee not found' });
      }
      const effectiveFloorId = floor_id !== undefined ? (floor_id ? Number(floor_id) : null) : existing.floor_id;
      if (floor_id) {
        const floorRecord = await prisma.floor.findFirst({
          where: { id: Number(floor_id), office_id: existing.office_id },
        });
        if (!floorRecord) {
          return res.status(400).json({ success: false, message: 'Floor does not belong to this office' });
        }
      }
      if (machine_id) {
        if (!effectiveFloorId) {
          return res.status(400).json({ success: false, message: 'Floor must be assigned before selecting a machine' });
        }
        const machineRecord = await prisma.machine.findFirst({
          where: {
            id: Number(machine_id),
            deleted_at: null,
            floor_id: effectiveFloorId,
            floor: { office_id: existing.office_id },
          },
        });
        if (!machineRecord) {
          return res.status(400).json({
            success: false,
            message: 'Selected machine does not belong to the employee assigned Floor and Office',
          });
        }
      }

      const mBonus = monthly_bonus !== undefined ? Number(monthly_bonus) : bonus !== undefined ? Number(bonus) : undefined;
      const employee = await prisma.employee.update({
        where: { id },
        data: {
          ...(employee_id !== undefined && { employee_id: String(employee_id).trim() }),
          ...(employee_name !== undefined && { employee_name: String(employee_name).trim() }),
          ...(floor_id !== undefined && { floor_id: floor_id ? Number(floor_id) : null }),
          ...(machine_id !== undefined && { machine_id: machine_id ? Number(machine_id) : null }),
          ...(tier !== undefined && { tier: String(tier).trim() }),
          ...(designation !== undefined && { designation: String(designation).trim() }),
          ...(daily_limit !== undefined && {
            daily_limit: Number(daily_limit),
            daily_limit_total: Number(daily_limit),
            daily_reset_date: getIndiaDateKeys().today,
          }),
          ...(monthly_limit !== undefined && {
            monthly_limit: Number(monthly_limit),
            monthly_limit_total: Number(monthly_limit),
            monthly_reset_period: getIndiaDateKeys().month,
          }),
          ...(mBonus !== undefined && {
            monthly_bonus: mBonus,
            monthly_bonus_remaining: mBonus,
            monthly_reset_period: getIndiaDateKeys().month,
          }),
          ...(yearly_limit !== undefined && { yearly_limit: Number(yearly_limit) }),
          ...(status !== undefined && { status }),
        },
      });
      res.json({ success: true, data: employee });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async deleteEmployee(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      await prisma.employee.delete({ where: { id } });
      res.json({ success: true, message: 'Employee deleted' });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async recordUsage(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const count = req.body?.count !== undefined ? Number(req.body.count) : 1;

      if (!Number.isInteger(count) || count <= 0) {
        return res.status(400).json({
          success: false,
          message: 'count must be a positive integer',
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const employee = await tx.employee.findUnique({
          where: { id },
          include: { office: { select: { status: true } } },
        });

        if (!employee) {
          return { error: 'NOT_FOUND' as const };
        }

        if (employee.office.status !== 'ACTIVE') {
          return { error: 'OFFICE_INACTIVE' as const };
        }

        const { today, month } = getIndiaDateKeys();

        // Restore daily allocation when the India calendar date changes.
        const dailyRemaining =
          employee.daily_reset_date !== today
            ? employee.daily_limit_total
            : employee.daily_limit;

        // Restore monthly allocation and bonus when the India calendar month changes.
        const isNewMonth = employee.monthly_reset_period !== month;
        const monthlyRemaining = isNewMonth
          ? employee.monthly_limit_total
          : employee.monthly_limit;
        const bonusRemaining = isNewMonth
          ? employee.monthly_bonus
          : employee.monthly_bonus_remaining;

        // Normal usage consumes both daily and monthly balances.
        const normalAvailable = Math.min(dailyRemaining, monthlyRemaining);
        const normalToUse = Math.min(count, normalAvailable);
        const bonusToUse = count - normalToUse;

        if (bonusToUse > bonusRemaining) {
          return {
            error: 'LIMIT_EXCEEDED' as const,
            dailyRemaining,
            monthlyRemaining,
            bonusRemaining,
          };
        }

        const updated = await tx.employee.update({
          where: { id },
          data: {
            daily_limit: dailyRemaining - normalToUse,
            monthly_limit: monthlyRemaining - normalToUse,
            monthly_bonus_remaining: bonusRemaining - bonusToUse,
            daily_reset_date: today,
            monthly_reset_period: month,
            carried_forward_bonus: 0,
          },
        });

        return {
          employee: updated,
          normalUsed: normalToUse,
          bonusUsed: bonusToUse,
        };
      });

      if ('error' in result) {
        if (result.error === 'NOT_FOUND') {
          return res.status(404).json({ success: false, message: 'Employee not found' });
        }
        if (result.error === 'OFFICE_INACTIVE') {
          return res.status(403).json({
            success: false,
            message: 'Temporarily Unavailable: Office is inactive.',
          });
        }
        return res.status(400).json({
          success: false,
          message: 'Daily limit and monthly bonus are exhausted.',
          remaining: {
            daily: result.dailyRemaining,
            monthly: result.monthlyRemaining,
            bonus: result.bonusRemaining,
          },
        });
      }

      res.json({
        success: true,
        data: result.employee,
        usage: {
          normal_used: result.normalUsed,
          bonus_used: result.bonusUsed,
        },
        message: 'Usage recorded successfully.',
      });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async bulkDeleteEmployees(req: Request, res: Response, next: NextFunction) {
    try {
      const ids = req.body?.ids;
      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({ success: false, message: 'ids array is required' });
      }
      const result = await prisma.employee.deleteMany({
        where: { id: { in: ids.map(Number) } },
      });
      res.json({ success: true, data: { deleted: result.count }, message: `Deleted ${result.count} employee(s)` });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async downloadTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const tiersInput = Array.isArray(req.body?.tiers) && req.body.tiers.length > 0
        ? req.body.tiers
        : [{ tier_id: 'Tier1-OFF', role: 'Staff', daily_limit: 2, monthly_limit: 62, yearly_limit: 730 }];

      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Template');
      const wsTiers = wb.addWorksheet('Tiers');

      ws.addRow(['employee_id', 'employee_name', 'tier_id', 'bonus', 'role', 'daily_limit', 'monthly_limit', 'yearly_limit']);
      wsTiers.addRow(['tier_id', 'role', 'daily_limit', 'monthly_limit', 'yearly_limit']);

      for (const t of tiersInput) {
        wsTiers.addRow([t.tier_id, t.role, Number(t.daily_limit || 0), Number(t.monthly_limit || 0), Number(t.yearly_limit || 0)]);
      }

      const tierCount = tiersInput.length + 1;
      for (let r = 2; r <= 101; r++) {
        ws.getCell(`C${r}`).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`=Tiers!$A$2:$A$${tierCount}`],
        };
        ws.getCell(`D${r}`).value = 0;
        ws.getCell(`E${r}`).value = { formula: `IFERROR(VLOOKUP(C${r},Tiers!$A$2:$E$${tierCount},2,FALSE),"")` };
        ws.getCell(`F${r}`).value = { formula: `IFERROR(VLOOKUP(C${r},Tiers!$A$2:$E$${tierCount},3,FALSE),"")` };
        ws.getCell(`G${r}`).value = { formula: `IFERROR(VLOOKUP(C${r},Tiers!$A$2:$E$${tierCount},4,FALSE),"")` };
        ws.getCell(`H${r}`).value = { formula: `IFERROR(VLOOKUP(C${r},Tiers!$A$2:$E$${tierCount},5,FALSE)+IF(D${r}="",0,D${r})*12,"")` };
      }

      const buffer = await wb.xlsx.writeBuffer();
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="employee_template.xlsx"');
      res.send(Buffer.from(buffer));
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }

  static async bulkImportEmployees(req: Request, res: Response, next: NextFunction) {
    try {
      const rows = req.body?.employees;
      if (!Array.isArray(rows) || rows.length === 0) {
        return res.status(400).json({ success: false, message: 'employees array is required' });
      }
      const offices = await prisma.office.findMany({ select: { id: true, office_code: true } });
      const officeByCode = new Map(offices.map((o) => [o.office_code.toUpperCase(), o.id]));

      let created = 0;
      const errors: Array<{ row: number; message: string }> = [];

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const empId = row.employee_id ? String(row.employee_id).trim() : '';
        const empName = row.employee_name ? String(row.employee_name).trim() : '';
        const resolvedOfficeId =
          (row.office_id && Number(row.office_id)) ||
          (row.office_code && officeByCode.get(String(row.office_code).trim().toUpperCase()));

        if (!empId || !empName || !resolvedOfficeId) {
          errors.push({ row: i + 1, message: 'Missing employee_id, employee_name, or valid office' });
          continue;
        }
        try {
          await prisma.employee.upsert({
            where: { employee_id: empId },
            update: {
              employee_name: empName,
              office_id: resolvedOfficeId,
              tier: row.tier ? String(row.tier).trim() : 'Tier 1',
              designation: row.role ? String(row.role).trim() : row.designation || null,
              daily_limit: row.daily_limit ? Number(row.daily_limit) : 0,
              monthly_limit: row.monthly_limit ? Number(row.monthly_limit) : 0,
              monthly_bonus: row.monthly_bonus ? Number(row.monthly_bonus) : row.bonus ? Number(row.bonus) : 0,
              monthly_bonus_remaining: row.monthly_bonus ? Number(row.monthly_bonus) : row.bonus ? Number(row.bonus) : 0,
              daily_limit_total: row.daily_limit ? Number(row.daily_limit) : 0,
              monthly_limit_total: row.monthly_limit ? Number(row.monthly_limit) : 0,
              daily_reset_date: getIndiaDateKeys().today,
              monthly_reset_period: getIndiaDateKeys().month,
              carried_forward_bonus: 0,
              yearly_limit: row.yearly_limit ? Number(row.yearly_limit) : 0,
            },
            create: {
              employee_id: empId,
              employee_code: row.employee_code ? String(row.employee_code).trim() : empId,
              employee_name: empName,
              email: row.email ? String(row.email).trim().toLowerCase() : `${empId.toLowerCase()}@cafesago.local`,
              office_id: resolvedOfficeId,
              tier: row.tier ? String(row.tier).trim() : 'Tier 1',
              designation: row.role ? String(row.role).trim() : row.designation || null,
              daily_limit: row.daily_limit ? Number(row.daily_limit) : 0,
              monthly_limit: row.monthly_limit ? Number(row.monthly_limit) : 0,
              monthly_bonus: row.monthly_bonus ? Number(row.monthly_bonus) : row.bonus ? Number(row.bonus) : 0,
              monthly_bonus_remaining: row.monthly_bonus ? Number(row.monthly_bonus) : row.bonus ? Number(row.bonus) : 0,
              daily_limit_total: row.daily_limit ? Number(row.daily_limit) : 0,
              monthly_limit_total: row.monthly_limit ? Number(row.monthly_limit) : 0,
              daily_reset_date: getIndiaDateKeys().today,
              monthly_reset_period: getIndiaDateKeys().month,
              carried_forward_bonus: 0,
              yearly_limit: row.yearly_limit ? Number(row.yearly_limit) : 0,
              status: 'ACTIVE',
            },
          });
          created++;
        } catch (err: unknown) {
          errors.push({ row: i + 1, message: err instanceof Error ? err.message : 'Import failed' });
        }
      }
      res.json({ success: true, data: { created, failed: errors.length, errors } });
    } catch (error: unknown) {
      if ((error as { code?: string })?.code === 'P2002') {
        return res.status(409).json({
          success: false,
          message: 'Employee ID already exists. Please use a unique Employee ID.',
        });
      }
      next(error);
    }
  }
}
