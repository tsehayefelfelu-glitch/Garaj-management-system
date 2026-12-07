import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber } from '@/lib/hr';

function parseShiftBody(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw new Error('Shift name is required');

  const startTime = typeof body.startTime === 'string' && body.startTime.trim() ? body.startTime.trim() : '08:00';
  const endTime = typeof body.endTime === 'string' && body.endTime.trim() ? body.endTime.trim() : '17:00';
  const graceMinutes = Math.round(parseNonNegativeNumber(body.graceMinutes, 'Grace minutes', 15));
  const workingDaysPerMonth = Math.round(
    parseNonNegativeNumber(body.workingDaysPerMonth, 'Working days per month', 26)
  );
  if (workingDaysPerMonth < 1 || workingDaysPerMonth > 31) {
    throw new Error('Working days per month must be between 1 and 31');
  }

  const overtimeWeekdayRate = parseNonNegativeNumber(body.overtimeWeekdayRate, 'Weekday OT rate', 1.5);
  const overtimeWeekendRate = parseNonNegativeNumber(body.overtimeWeekendRate, 'Weekend OT rate', 2.0);
  const overtimeHolidayRate = parseNonNegativeNumber(body.overtimeHolidayRate, 'Holiday OT rate', 2.5);

  return {
    name,
    startTime,
    endTime,
    graceMinutes,
    workingDaysPerMonth,
    overtimeWeekdayRate,
    overtimeWeekendRate,
    overtimeHolidayRate,
  };
}

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    try {
      const shifts = await prisma.workShift.findMany({
        include: { _count: { select: { employees: true } } },
        orderBy: { name: 'asc' },
      });
      return res.status(200).json(shifts);
    } catch (error) {
      console.error('Fetch work shifts failed:', error);
      return res.status(500).json({ error: 'Failed to fetch work shifts' });
    }
  }

  if (req.method === 'POST') {
    let data: ReturnType<typeof parseShiftBody>;
    try {
      data = parseShiftBody(req.body || {});
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid shift data' });
    }

    try {
      const shift = await prisma.$transaction(async (tx) => {
        const created = await tx.workShift.create({
          data,
          include: { _count: { select: { employees: true } } },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_SHIFT',
            entityId: created.id,
            details: `Created work shift ${created.name}`,
          },
        });
        return created;
      });
      return res.status(201).json(shift);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A work shift with this name already exists' });
      }
      console.error('Create work shift failed:', error);
      return res.status(500).json({ error: 'Failed to create work shift' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
