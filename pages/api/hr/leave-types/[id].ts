import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber, parseOptionalString } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'PUT') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Leave type name is required' });

    try {
      const existing = await prisma.leaveType.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Leave type not found' });

      const updated = await prisma.leaveType.update({
        where: { id },
        data: {
          name,
          daysPerYear: Math.round(
            parseNonNegativeNumber(req.body?.daysPerYear, 'Days per year', existing.daysPerYear)
          ),
          isPaid: req.body?.isPaid === undefined ? existing.isPaid : Boolean(req.body.isPaid),
          description: parseOptionalString(req.body?.description),
        },
        include: { _count: { select: { requests: true } } },
      });
      return res.status(200).json(updated);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A leave type with this name already exists' });
      }
      console.error('Update leave type failed:', error);
      return res.status(500).json({ error: 'Failed to update leave type' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.leaveType.findUnique({
        where: { id },
        include: { _count: { select: { requests: true } } },
      });
      if (!existing) return res.status(404).json({ error: 'Leave type not found' });
      if (existing._count.requests > 0) {
        return res.status(409).json({ error: 'Cannot delete leave type with existing leave requests' });
      }
      await prisma.leaveType.delete({ where: { id } });
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          username: user.username,
          action: 'DELETE',
          entity: 'HR_LEAVE_TYPE',
          entityId: id,
          details: `Deleted leave type ${existing.name}`,
        },
      });
      return res.status(200).json({ message: 'Leave type deleted' });
    } catch (error) {
      console.error('Delete leave type failed:', error);
      return res.status(500).json({ error: 'Failed to delete leave type' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
