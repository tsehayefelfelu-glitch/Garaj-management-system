import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseOptionalDate, parseOptionalString } from '@/lib/hr';

const RECORD_TYPES = ['WARNING', 'COMMENDATION', 'EVALUATION'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';
    const recordType = typeof req.query.recordType === 'string' ? req.query.recordType.trim().toUpperCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    try {
      const records = await prisma.disciplinaryRecord.findMany({
        where: {
          employeeId: employeeId || undefined,
          recordType: recordType && recordType !== 'ALL' ? recordType : undefined,
          OR: search
            ? [
                { title: { contains: search, mode: 'insensitive' } },
                { employee: { fullName: { contains: search, mode: 'insensitive' } } },
                { employee: { employeeCode: { contains: search, mode: 'insensitive' } } },
              ]
            : undefined,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, fullName: true } },
        },
        orderBy: { incidentDate: 'desc' },
      });
      return res.status(200).json(records);
    } catch (error) {
      console.error('Fetch disciplinary records failed:', error);
      return res.status(500).json({ error: 'Failed to load disciplinary records' });
    }
  }

  if (req.method === 'POST') {
    const employeeId = typeof req.body?.employeeId === 'string' ? req.body.employeeId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const recordType = String(req.body?.recordType || 'WARNING').toUpperCase();
    if (!employeeId || !title) {
      return res.status(400).json({ error: 'Employee and title are required' });
    }
    if (!RECORD_TYPES.includes(recordType)) {
      return res.status(400).json({ error: 'Record type must be WARNING, COMMENDATION, or EVALUATION' });
    }

    let incidentDate: Date;
    try {
      incidentDate = parseOptionalDate(req.body?.incidentDate, 'Incident date') || new Date();
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid date' });
    }

    try {
      const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (!employee) return res.status(404).json({ error: 'Employee not found' });

      const record = await prisma.$transaction(async (tx) => {
        const created = await tx.disciplinaryRecord.create({
          data: {
            employeeId,
            recordType,
            severity: parseOptionalString(req.body?.severity)?.toUpperCase() || null,
            incidentDate,
            title,
            description: parseOptionalString(req.body?.description),
            actionTaken: parseOptionalString(req.body?.actionTaken),
            recordedBy: user.fullName,
          },
          include: {
            employee: { select: { id: true, employeeCode: true, fullName: true } },
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_DISCIPLINARY',
            entityId: created.id,
            details: `Recorded ${created.recordType} "${created.title}" for ${employee.fullName}`,
          },
        });
        return created;
      });
      return res.status(201).json(record);
    } catch (error) {
      console.error('Create disciplinary record failed:', error);
      return res.status(500).json({ error: 'Failed to create disciplinary record' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
