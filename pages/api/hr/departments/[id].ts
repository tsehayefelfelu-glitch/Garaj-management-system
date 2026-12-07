import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseOptionalString } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'PUT') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Department name is required' });

    try {
      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Department not found' });

      const updated = await prisma.$transaction(async (tx) => {
        const dept = await tx.department.update({
          where: { id },
          data: {
            name,
            code: parseOptionalString(req.body?.code),
            description: parseOptionalString(req.body?.description),
            headName: parseOptionalString(req.body?.headName),
          },
          include: { _count: { select: { employees: true } } },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_DEPARTMENT',
            entityId: dept.id,
            details: `Updated HR department ${dept.name}`,
          },
        });
        return dept;
      });
      return res.status(200).json(updated);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A department with this name already exists' });
      }
      console.error('Update department failed:', error);
      return res.status(500).json({ error: 'Failed to update department' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.department.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Department not found' });

      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_DEPARTMENT',
            entityId: existing.id,
            details: `Deleted HR department ${existing.name}`,
          },
        });
        await tx.department.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Department deleted' });
    } catch (error) {
      console.error('Delete department failed:', error);
      return res.status(500).json({ error: 'Failed to delete department' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
