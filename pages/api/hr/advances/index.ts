import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { getNextAdvanceNumber } from '@/lib/sequence';
import { round2 } from '@/lib/payroll';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber, parseOptionalDate, parseOptionalString } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    try {
      const advances = await prisma.salaryAdvance.findMany({
        where: {
          status: status && status !== 'ALL' ? status : undefined,
          employeeId: employeeId || undefined,
          OR: search
            ? [
                { advanceNumber: { contains: search, mode: 'insensitive' } },
                { employee: { fullName: { contains: search, mode: 'insensitive' } } },
                { employee: { employeeCode: { contains: search, mode: 'insensitive' } } },
                { reason: { contains: search, mode: 'insensitive' } },
              ]
            : undefined,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, fullName: true, baseSalary: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(200).json(advances);
    } catch (error) {
      console.error('Fetch salary advances failed:', error);
      return res.status(500).json({ error: 'Failed to load salary advances' });
    }
  }

  if (req.method === 'POST') {
    const employeeId = typeof req.body?.employeeId === 'string' ? req.body.employeeId.trim() : '';
    if (!employeeId) return res.status(400).json({ error: 'Employee is required' });

    let amount: number;
    let installments: number;
    let issueDate: Date;
    try {
      amount = round2(parseNonNegativeNumber(req.body?.amount, 'Advance amount'));
      if (amount <= 0) return res.status(400).json({ error: 'Advance amount must be greater than 0' });
      installments = Math.round(parseNonNegativeNumber(req.body?.installments, 'Installments', 1));
      if (installments < 1 || installments > 36) {
        return res.status(400).json({ error: 'Installments must be between 1 and 36 months' });
      }
      issueDate = parseOptionalDate(req.body?.issueDate, 'Issue date') || new Date();
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid advance data' });
    }

    try {
      const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
      if (!employee) return res.status(404).json({ error: 'Employee not found' });

      const monthlyDeduction = round2(amount / installments);
      const advanceNumber = await getNextAdvanceNumber();

      const created = await prisma.$transaction(async (tx) => {
        const adv = await tx.salaryAdvance.create({
          data: {
            advanceNumber,
            employeeId,
            amount,
            installments,
            monthlyDeduction,
            remainingBalance: amount,
            issueDate,
            reason: parseOptionalString(req.body?.reason),
            approvedBy: user.fullName,
          },
          include: {
            employee: { select: { id: true, employeeCode: true, fullName: true, baseSalary: true } },
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_ADVANCE',
            entityId: adv.id,
            details: `Issued salary advance ${adv.advanceNumber} (ETB ${amount}) to ${employee.fullName}`,
          },
        });
        return adv;
      });
      return res.status(201).json(created);
    } catch (error) {
      console.error('Create salary advance failed:', error);
      return res.status(500).json({ error: 'Failed to create salary advance' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
