import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'PUT') {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['ACTIVE', 'SETTLED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: 'Status must be ACTIVE, SETTLED, or CANCELLED' });
    }

    try {
      const existing = await prisma.salaryAdvance.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Salary advance not found' });

      const updated = await prisma.$transaction(async (tx) => {
        const adv = await tx.salaryAdvance.update({
          where: { id },
          data: {
            status,
            ...(status === 'SETTLED' ? { remainingBalance: 0 } : {}),
          },
          include: {
            employee: { select: { id: true, employeeCode: true, fullName: true, baseSalary: true } },
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_ADVANCE',
            entityId: adv.id,
            details: `Updated advance ${adv.advanceNumber} status to ${status}`,
          },
        });
        return adv;
      });
      return res.status(200).json(updated);
    } catch (error) {
      console.error('Update salary advance failed:', error);
      return res.status(500).json({ error: 'Failed to update salary advance' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.salaryAdvance.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Salary advance not found' });

      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_ADVANCE',
            entityId: existing.id,
            details: `Deleted salary advance ${existing.advanceNumber}`,
          },
        });
        await tx.salaryAdvance.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Salary advance deleted' });
    } catch (error) {
      console.error('Delete salary advance failed:', error);
      return res.status(500).json({ error: 'Failed to delete salary advance' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
