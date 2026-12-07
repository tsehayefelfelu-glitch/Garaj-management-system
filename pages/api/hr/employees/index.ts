import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { getNextEmployeeCode } from '@/lib/sequence';
import { HR_ALLOWED_ROLES, parseEmployeePayload } from '@/lib/hr';

const employeeInclude = {
  department: { select: { id: true, name: true, code: true } },
  shift: { select: { id: true, name: true, startTime: true, endTime: true } },
  user: { select: { id: true, username: true, fullName: true, role: true, status: true } },
};

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const employmentType =
      typeof req.query.employmentType === 'string' ? req.query.employmentType.trim().toUpperCase() : '';

    try {
      const employees = await prisma.employee.findMany({
        where: {
          departmentId: departmentId && departmentId !== 'ALL' ? departmentId : undefined,
          status: status && status !== 'ALL' ? status : undefined,
          employmentType: employmentType && employmentType !== 'ALL' ? employmentType : undefined,
          OR: search
            ? [
                { employeeCode: { contains: search, mode: 'insensitive' } },
                { fullName: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { jobTitle: { contains: search, mode: 'insensitive' } },
                { tinNumber: { contains: search, mode: 'insensitive' } },
              ]
            : undefined,
        },
        include: employeeInclude,
        orderBy: [{ status: 'asc' }, { fullName: 'asc' }],
      });
      return res.status(200).json(employees);
    } catch (error) {
      console.error('Fetch employees failed:', error);
      return res.status(500).json({ error: 'Failed to fetch employees' });
    }
  }

  if (req.method === 'POST') {
    let parsed: ReturnType<typeof parseEmployeePayload>;
    try {
      parsed = parseEmployeePayload(req.body || {}, false);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid employee data' });
    }

    try {
      if (parsed.userId) {
        const linked = await prisma.employee.findUnique({ where: { userId: parsed.userId } });
        if (linked) {
          return res.status(409).json({ error: 'Selected system user is already linked to another employee' });
        }
      }

      const employeeCode = await getNextEmployeeCode();
      const employee = await prisma.$transaction(async (tx) => {
        const created = await tx.employee.create({
          data: {
            employeeCode,
            ...(parsed as any),
          },
          include: employeeInclude,
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_EMPLOYEE',
            entityId: created.id,
            details: `Created employee ${created.employeeCode} (${created.fullName})`,
          },
        });
        return created;
      });
      return res.status(201).json(employee);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.status(409).json({ error: 'Employee code or linked user already exists' });
      }
      if (error?.code === 'P2003') {
        return res.status(400).json({ error: 'Invalid department, shift, or linked user selected' });
      }
      console.error('Create employee failed:', error);
      return res.status(500).json({ error: 'Failed to create employee' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
