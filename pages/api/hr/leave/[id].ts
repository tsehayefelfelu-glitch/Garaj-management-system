import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseOptionalString } from '@/lib/hr';

function enumerateUtcDays(start: Date, end: Date): Date[] {
  const days: Date[] = [];
  const cursor = new Date(start.getTime());
  while (cursor <= end) {
    days.push(new Date(cursor.getTime()));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'PUT') {
    const nextStatus = String(req.body?.status || '').toUpperCase();
    if (!['APPROVED', 'REJECTED', 'CANCELLED'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status must be APPROVED, REJECTED, or CANCELLED' });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.leaveRequest.findUnique({
          where: { id },
          include: { leaveType: true, employee: true },
        });
        if (!existing) return { error: 'Leave request not found', statusCode: 404 };

        if (nextStatus === 'APPROVED') {
          if (existing.status !== 'PENDING') {
            return { error: 'Only pending leave requests can be approved', statusCode: 409 };
          }

          const year = existing.startDate.getUTCFullYear();
          const usedRows = await tx.leaveRequest.findMany({
            where: {
              employeeId: existing.employeeId,
              leaveTypeId: existing.leaveTypeId,
              status: 'APPROVED',
              startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
            },
            select: { totalDays: true },
          });
          const usedDays = usedRows.reduce((sum, r) => sum + r.totalDays, 0);
          if (existing.leaveType.daysPerYear > 0 && usedDays + existing.totalDays > existing.leaveType.daysPerYear) {
            return {
              error: `Insufficient ${existing.leaveType.name} balance (${existing.leaveType.daysPerYear - usedDays}d left)`,
              statusCode: 400,
            };
          }

          const days = enumerateUtcDays(existing.startDate, existing.endDate);
          for (const day of days) {
            await tx.attendanceRecord.upsert({
              where: { employeeId_date: { employeeId: existing.employeeId, date: day } },
              update: {
                status: 'ON_LEAVE',
                checkIn: null,
                checkOut: null,
                lateMinutes: 0,
                overtimeHours: 0,
                notes: `Leave ${existing.requestNumber} (${existing.leaveType.name})`,
                recordedBy: user.fullName,
              },
              create: {
                employeeId: existing.employeeId,
                date: day,
                status: 'ON_LEAVE',
                notes: `Leave ${existing.requestNumber} (${existing.leaveType.name})`,
                recordedBy: user.fullName,
              },
            });
          }
        } else if (nextStatus === 'REJECTED') {
          if (existing.status !== 'PENDING') {
            return { error: 'Only pending leave requests can be rejected', statusCode: 409 };
          }
        } else if (nextStatus === 'CANCELLED') {
          if (!['PENDING', 'APPROVED'].includes(existing.status)) {
            return { error: 'This leave request cannot be cancelled', statusCode: 409 };
          }
          if (existing.status === 'APPROVED') {
            await tx.attendanceRecord.deleteMany({
              where: {
                employeeId: existing.employeeId,
                status: 'ON_LEAVE',
                date: { gte: existing.startDate, lte: existing.endDate },
                notes: { contains: existing.requestNumber },
              },
            });
          }
        }

        const updated = await tx.leaveRequest.update({
          where: { id },
          data: {
            status: nextStatus,
            approvedBy: nextStatus === 'APPROVED' ? user.fullName : existing.approvedBy,
            approvedAt: nextStatus === 'APPROVED' ? new Date() : existing.approvedAt,
            rejectionReason:
              nextStatus === 'REJECTED'
                ? parseOptionalString(req.body?.rejectionReason)
                : existing.rejectionReason,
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
            action: 'UPDATE',
            entity: 'HR_LEAVE',
            entityId: updated.id,
            details: `${nextStatus} leave request ${updated.requestNumber} (${existing.employee.fullName})`,
          },
        });

        return { request: updated };
      });

      if ('error' in result) return res.status(result.statusCode).json({ error: result.error });
      return res.status(200).json(result.request);
    } catch (error) {
      console.error('Update leave request failed:', error);
      return res.status(500).json({ error: 'Failed to update leave request' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Leave request not found' });

      await prisma.$transaction(async (tx) => {
        if (existing.status === 'APPROVED') {
          await tx.attendanceRecord.deleteMany({
            where: {
              employeeId: existing.employeeId,
              status: 'ON_LEAVE',
              date: { gte: existing.startDate, lte: existing.endDate },
              notes: { contains: existing.requestNumber },
            },
          });
        }
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_LEAVE',
            entityId: existing.id,
            details: `Deleted leave request ${existing.requestNumber}`,
          },
        });
        await tx.leaveRequest.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Leave request deleted' });
    } catch (error) {
      console.error('Delete leave request failed:', error);
      return res.status(500).json({ error: 'Failed to delete leave request' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
