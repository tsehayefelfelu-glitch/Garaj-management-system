import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, parseEmployeePayload } from '@/lib/hr';

const employeeInclude = {
  department: { select: { id: true, name: true, code: true, headName: true } },
  shift: true,
  user: { select: { id: true, username: true, fullName: true, role: true, status: true } },
};

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    try {
      const employee = await prisma.employee.findUnique({
        where: { id },
        include: {
          ...employeeInclude,
          attendanceRecords: { orderBy: { date: 'desc' }, take: 15 },
          leaveRequests: { include: { leaveType: true }, orderBy: { createdAt: 'desc' }, take: 10 },
          documents: { orderBy: { expiryDate: 'asc' } },
          disciplinaryRecords: { orderBy: { incidentDate: 'desc' }, take: 15 },
          payrollItems: {
            include: { payrollRun: { select: { id: true, payrollNumber: true, month: true, year: true, status: true } } },
            orderBy: { createdAt: 'desc' },
            take: 6,
          },
        },
      });
      if (!employee) return res.status(404).json({ error: 'Employee not found' });
      return res.status(200).json(employee);
    } catch (error) {
      console.error('Fetch employee failed:', error);
      return res.status(500).json({ error: 'Failed to fetch employee' });
    }
  }

  if (req.method === 'PUT') {
    let parsed: ReturnType<typeof parseEmployeePayload>;
    try {
      parsed = parseEmployeePayload(req.body || {}, true);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid employee data' });
    }

    try {
      const existing = await prisma.employee.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Employee not found' });

      if (parsed.userId) {
        const linked = await prisma.employee.findUnique({ where: { userId: parsed.userId } });
        if (linked && linked.id !== id) {
          return res.status(409).json({ error: 'Selected system user is already linked to another employee' });
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const employee = await tx.employee.update({
          where: { id },
          data: parsed as any,
          include: employeeInclude,
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_EMPLOYEE',
            entityId: employee.id,
            details: `Updated employee ${employee.employeeCode} (${employee.fullName})`,
          },
        });
        return employee;
      });
      return res.status(200).json(updated);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'Linked user is already assigned to another employee' });
      }
      if (error?.code === 'P2003') {
        return res.status(400).json({ error: 'Invalid department, shift, or linked user selected' });
      }
      console.error('Update employee failed:', error);
      return res.status(500).json({ error: 'Failed to update employee' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.employee.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Employee not found' });

      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_EMPLOYEE',
            entityId: existing.id,
            details: `Deleted employee ${existing.employeeCode} (${existing.fullName})`,
          },
        });
        await tx.employee.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Employee deleted successfully' });
    } catch (error) {
      console.error('Delete employee failed:', error);
      return res.status(500).json({ error: 'Failed to delete employee' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
