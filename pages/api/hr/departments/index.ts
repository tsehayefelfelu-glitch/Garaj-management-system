import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseOptionalString } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    try {
      const departments = await prisma.department.findMany({
        include: { _count: { select: { employees: true } } },
        orderBy: { name: 'asc' },
      });
      return res.status(200).json(departments);
    } catch (error) {
      console.error('Fetch departments failed:', error);
      return res.status(500).json({ error: 'Failed to fetch departments' });
    }
  }

  if (req.method === 'POST') {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Department name is required' });

    try {
      const department = await prisma.$transaction(async (tx) => {
        const created = await tx.department.create({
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
            action: 'CREATE',
            entity: 'HR_DEPARTMENT',
            entityId: created.id,
            details: `Created HR department ${created.name}`,
          },
        });
        return created;
      });
      return res.status(201).json(department);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A department with this name already exists' });
      }
      console.error('Create department failed:', error);
      return res.status(500).json({ error: 'Failed to create department' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
