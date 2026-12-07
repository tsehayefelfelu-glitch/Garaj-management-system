import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'PUT') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Shift name is required' });

    try {
      const existing = await prisma.workShift.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Work shift not found' });

      const workingDaysPerMonth = Math.round(
        parseNonNegativeNumber(req.body?.workingDaysPerMonth, 'Working days per month', existing.workingDaysPerMonth)
      );
      if (workingDaysPerMonth < 1 || workingDaysPerMonth > 31) {
        return res.status(400).json({ error: 'Working days per month must be between 1 and 31' });
      }

      const updated = await prisma.$transaction(async (tx) => {
        const shift = await tx.workShift.update({
          where: { id },
          data: {
            name,
            startTime: typeof req.body?.startTime === 'string' ? req.body.startTime.trim() || existing.startTime : existing.startTime,
            endTime: typeof req.body?.endTime === 'string' ? req.body.endTime.trim() || existing.endTime : existing.endTime,
            graceMinutes: Math.round(parseNonNegativeNumber(req.body?.graceMinutes, 'Grace minutes', existing.graceMinutes)),
            workingDaysPerMonth,
            overtimeWeekdayRate: parseNonNegativeNumber(req.body?.overtimeWeekdayRate, 'Weekday OT rate', existing.overtimeWeekdayRate),
            overtimeWeekendRate: parseNonNegativeNumber(req.body?.overtimeWeekendRate, 'Weekend OT rate', existing.overtimeWeekendRate),
            overtimeHolidayRate: parseNonNegativeNumber(req.body?.overtimeHolidayRate, 'Holiday OT rate', existing.overtimeHolidayRate),
          },
          include: { _count: { select: { employees: true } } },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_SHIFT',
            entityId: shift.id,
            details: `Updated work shift ${shift.name}`,
          },
        });
        return shift;
      });
      return res.status(200).json(updated);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A work shift with this name already exists' });
      }
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Update work shift failed:', error);
      return res.status(500).json({ error: 'Failed to update work shift' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.workShift.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Work shift not found' });

      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_SHIFT',
            entityId: existing.id,
            details: `Deleted work shift ${existing.name}`,
          },
        });
        await tx.workShift.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Work shift deleted' });
    } catch (error) {
      console.error('Delete work shift failed:', error);
      return res.status(500).json({ error: 'Failed to delete work shift' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
