import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber, parseOptionalString } from '@/lib/hr';

const DEFAULT_LEAVE_TYPES = [
  { name: 'Annual Leave', daysPerYear: 16, isPaid: true, description: 'Ethiopian statutory minimum annual leave' },
  { name: 'Sick Leave', daysPerYear: 30, isPaid: true, description: 'Medical / sick leave allowance' },
  { name: 'Maternity Leave', daysPerYear: 120, isPaid: true, description: 'Maternity leave' },
  { name: 'Paternity Leave', daysPerYear: 3, isPaid: true, description: 'Paternity leave' },
  { name: 'Bereavement Leave', daysPerYear: 3, isPaid: true, description: 'Family mourning / bereavement leave' },
  { name: 'Unpaid Leave', daysPerYear: 30, isPaid: false, description: 'Leave without pay' },
];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    try {
      const types = await prisma.leaveType.findMany({
        include: { _count: { select: { requests: true } } },
        orderBy: { name: 'asc' },
      });
      return res.status(200).json(types);
    } catch (error) {
      console.error('Fetch leave types failed:', error);
      return res.status(500).json({ error: 'Failed to fetch leave types' });
    }
  }

  if (req.method === 'POST') {
    if (req.body?.seedDefaults) {
      try {
        let createdCount = 0;
        for (const item of DEFAULT_LEAVE_TYPES) {
          const exists = await prisma.leaveType.findUnique({ where: { name: item.name } });
          if (!exists) {
            await prisma.leaveType.create({ data: item });
            createdCount++;
          }
        }
        return res.status(200).json({ message: `Loaded ${createdCount} standard leave type(s)` });
      } catch (error) {
        console.error('Seed leave types failed:', error);
        return res.status(500).json({ error: 'Failed to load default leave types' });
      }
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Leave type name is required' });

    try {
      const daysPerYear = Math.round(parseNonNegativeNumber(req.body?.daysPerYear, 'Days per year', 16));
      const created = await prisma.$transaction(async (tx) => {
        const lt = await tx.leaveType.create({
          data: {
            name,
            daysPerYear,
            isPaid: req.body?.isPaid === undefined ? true : Boolean(req.body.isPaid),
            description: parseOptionalString(req.body?.description),
          },
          include: { _count: { select: { requests: true } } },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_LEAVE_TYPE',
            entityId: lt.id,
            details: `Created leave type ${lt.name}`,
          },
        });
        return lt;
      });
      return res.status(201).json(created);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'A leave type with this name already exists' });
      }
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Create leave type failed:', error);
      return res.status(500).json({ error: 'Failed to create leave type' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
