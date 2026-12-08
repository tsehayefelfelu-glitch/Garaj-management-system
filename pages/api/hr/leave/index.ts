import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { getNextLeaveNumber } from '@/lib/sequence';
import {
  HR_ALLOWED_ROLES,
  countInclusiveDays,
  normalizeDateOnly,
  parseOptionalString,
} from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    try {
      const requests = await prisma.leaveRequest.findMany({
        where: {
          status: status && status !== 'ALL' ? status : undefined,
          employeeId: employeeId || undefined,
          OR: search
            ? [
                { requestNumber: { contains: search, mode: 'insensitive' } },
                { employee: { fullName: { contains: search, mode: 'insensitive' } } },
                { employee: { employeeCode: { contains: search, mode: 'insensitive' } } },
                { leaveType: { name: { contains: search, mode: 'insensitive' } } },
              ]
            : undefined,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, fullName: true, department: { select: { name: true } } } },
          leaveType: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.status(200).json(requests);
    } catch (error) {
      console.error('Fetch leave requests failed:', error);
      return res.status(500).json({ error: 'Failed to fetch leave requests' });
    }
  }

  if (req.method === 'POST') {
    const employeeId = typeof req.body?.employeeId === 'string' ? req.body.employeeId.trim() : '';
    const leaveTypeId = typeof req.body?.leaveTypeId === 'string' ? req.body.leaveTypeId.trim() : '';
    if (!employeeId || !leaveTypeId) {
      return res.status(400).json({ error: 'Employee and leave type are required' });
    }

    let startDate: Date;
    let endDate: Date;
    try {
      startDate = normalizeDateOnly(req.body?.startDate, 'Start date');
      endDate = normalizeDateOnly(req.body?.endDate, 'End date');
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid dates' });
    }

    if (endDate < startDate) {
      return res.status(400).json({ error: 'End date cannot be earlier than start date' });
    }
    const totalDays = countInclusiveDays(startDate, endDate);

    try {
      const [employee, leaveType] = await Promise.all([
        prisma.employee.findUnique({ where: { id: employeeId } }),
        prisma.leaveType.findUnique({ where: { id: leaveTypeId } }),
      ]);
      if (!employee) return res.status(404).json({ error: 'Employee not found' });
      if (!leaveType) return res.status(404).json({ error: 'Leave type not found' });

      const overlapping = await prisma.leaveRequest.findFirst({
        where: {
          employeeId,
          status: { in: ['PENDING', 'APPROVED'] },
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
      });
      if (overlapping) {
        return res.status(409).json({
          error: `Overlaps with existing leave request ${overlapping.requestNumber}`,
        });
      }

      const year = startDate.getUTCFullYear();
      const yearStart = new Date(Date.UTC(year, 0, 1));
      const yearEnd = new Date(Date.UTC(year + 1, 0, 1));
      const usedRows = await prisma.leaveRequest.findMany({
        where: {
          employeeId,
          leaveTypeId,
          status: 'APPROVED',
          startDate: { gte: yearStart, lt: yearEnd },
        },
        select: { totalDays: true },
      });
      const usedDays = usedRows.reduce((sum, r) => sum + r.totalDays, 0);
      if (leaveType.daysPerYear > 0 && usedDays + totalDays > leaveType.daysPerYear) {
        return res.status(400).json({
          error: `Insufficient ${leaveType.name} balance: ${leaveType.daysPerYear - usedDays} day(s) remaining for ${year}`,
        });
      }

      const requestNumber = await getNextLeaveNumber();
      const created = await prisma.$transaction(async (tx) => {
        const reqRow = await tx.leaveRequest.create({
          data: {
            requestNumber,
            employeeId,
            leaveTypeId,
            startDate,
            endDate,
            totalDays,
            reason: parseOptionalString(req.body?.reason),
          },
          include: {
            employee: { select: { id: true, employeeCode: true, fullName: true } },
            leaveType: true,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_LEAVE',
            entityId: reqRow.id,
            details: `Created leave request ${reqRow.requestNumber} for ${employee.fullName} (${totalDays}d)`,
          },
        });
        return reqRow;
      });

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create leave request failed:', error);
      return res.status(500).json({ error: 'Failed to create leave request' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
