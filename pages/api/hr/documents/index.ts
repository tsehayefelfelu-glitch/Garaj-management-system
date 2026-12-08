import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseOptionalDate, parseOptionalString } from '@/lib/hr';

const DOC_TYPES = ['CONTRACT', 'LICENSE', 'ID_CARD', 'CERTIFICATE', 'MEDICAL', 'OTHER'];

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';
    const expiringOnly = req.query.expiring === 'true';

    try {
      const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const docs = await prisma.employeeDocument.findMany({
        where: {
          employeeId: employeeId || undefined,
          ...(expiringOnly ? { expiryDate: { lte: in30Days } } : {}),
        },
        include: {
          employee: { select: { id: true, employeeCode: true, fullName: true } },
        },
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
      });
      return res.status(200).json(docs);
    } catch (error) {
      console.error('Fetch employee documents failed:', error);
      return res.status(500).json({ error: 'Failed to load employee documents' });
    }
  }

  if (req.method === 'POST') {
    const employeeId = typeof req.body?.employeeId === 'string' ? req.body.employeeId.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const docType = String(req.body?.docType || 'CONTRACT').toUpperCase();
    if (!employeeId || !title) {
      return res.status(400).json({ error: 'Employee and document title are required' });
    }
    if (!DOC_TYPES.includes(docType)) {
      return res.status(400).json({ error: 'Invalid document type' });
    }

    let issueDate: Date | null;
    let expiryDate: Date | null;
    try {
      issueDate = parseOptionalDate(req.body?.issueDate, 'Issue date');
      expiryDate = parseOptionalDate(req.body?.expiryDate, 'Expiry date');
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid dates' });
    }

    try {
      const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (!employee) return res.status(404).json({ error: 'Employee not found' });

      const doc = await prisma.$transaction(async (tx) => {
        const created = await tx.employeeDocument.create({
          data: {
            employeeId,
            title,
            docType,
            referenceNumber: parseOptionalString(req.body?.referenceNumber),
            issueDate,
            expiryDate,
            notes: parseOptionalString(req.body?.notes),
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
            entity: 'HR_DOCUMENT',
            entityId: created.id,
            details: `Added ${created.docType} "${created.title}" for ${employee.fullName}`,
          },
        });
        return created;
      });
      return res.status(201).json(doc);
    } catch (error) {
      console.error('Create employee document failed:', error);
      return res.status(500).json({ error: 'Failed to create document record' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
