import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');
  if (req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const existing = await prisma.disciplinaryRecord.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: 'Disciplinary record not found' });

    await prisma.$transaction(async (tx) => {
      await tx.auditLog.create({
        data: {
          userId: user.id,
          username: user.username,
          action: 'DELETE',
          entity: 'HR_DISCIPLINARY',
          entityId: existing.id,
          details: `Deleted HR disciplinary record "${existing.title}"`,
        },
      });
      await tx.disciplinaryRecord.delete({ where: { id } });
    });
    return res.status(200).json({ message: 'Record deleted' });
  } catch (error) {
    console.error('Delete disciplinary record failed:', error);
    return res.status(500).json({ error: 'Failed to delete record' });
  }
}, HR_ALLOWED_ROLES);
