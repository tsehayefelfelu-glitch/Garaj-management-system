import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { HR_ALLOWED_ROLES, normalizeDateOnly } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const now = new Date();
    const todayDate = normalizeDateOnly(now.toISOString().slice(0, 10));
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [employees, departments, shifts, todayAttendance, pendingLeaveCount, activeAdvances, latestPayroll, expiringDocumentsCount] =
      await Promise.all([
        prisma.employee.findMany({
          include: { department: { select: { id: true, name: true } } },
          orderBy: { fullName: 'asc' },
        }),
        prisma.department.findMany({
          include: { _count: { select: { employees: true } } },
          orderBy: { name: 'asc' },
        }),
        prisma.workShift.count(),
        prisma.attendanceRecord.findMany({
          where: { date: todayDate },
          select: { status: true },
        }),
        prisma.leaveRequest.count({
          where: { status: 'PENDING' },
        }),
        prisma.salaryAdvance.findMany({
          where: { status: 'ACTIVE', remainingBalance: { gt: 0 } },
          select: { remainingBalance: true },
        }),
        prisma.payrollRun.findFirst({
          orderBy: [{ year: 'desc' }, { month: 'desc' }],
          select: { id: true, payrollNumber: true, status: true, totalNet: true },
        }),
        prisma.employeeDocument.count({
          where: { expiryDate: { lte: in30Days } },
        }),
      ]);

    const activeEmployees = employees.filter((e) => e.status === 'ACTIVE');
    const onLeaveCount = employees.filter((e) => e.status === 'ON_LEAVE').length;
    const suspendedCount = employees.filter((e) => e.status === 'SUSPENDED').length;
    const terminatedCount = employees.filter((e) => e.status === 'TERMINATED').length;

    const countAtt = (st: string) => todayAttendance.filter((a) => a.status === st).length;

    const monthlyBasePayrollEstimate = activeEmployees.reduce(
      (sum, e) =>
        sum +
        e.baseSalary +
        e.transportAllowance +
        e.telephoneAllowance +
        e.housingAllowance +
        e.otherAllowance +
        e.nonTaxableTransportAllowance,
      0
    );

    const expiringContracts = employees
      .filter(
        (e) =>
          e.status !== 'TERMINATED' &&
          e.contractEndDate &&
          new Date(e.contractEndDate) <= in30Days
      )
      .map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        jobTitle: e.jobTitle,
        departmentName: e.department?.name || 'Unassigned',
        contractEndDate: e.contractEndDate,
      }));

    return res.status(200).json({
      totalEmployees: employees.length,
      activeCount: activeEmployees.length,
      onLeaveCount,
      suspendedCount,
      terminatedCount,
      departmentCount: departments.length,
      shiftCount: shifts,
      expiringContractsCount: expiringContracts.length,
      expiringContracts,
      monthlyBasePayrollEstimate,
      presentToday: countAtt('PRESENT'),
      lateToday: countAtt('LATE'),
      absentToday: countAtt('ABSENT'),
      onLeaveToday: countAtt('ON_LEAVE'),
      attendanceMarkedToday: todayAttendance.length,
      pendingLeaveCount,
      activeAdvancesCount: activeAdvances.length,
      activeAdvancesBalance: activeAdvances.reduce((s, a) => s + a.remainingBalance, 0),
      latestPayroll,
      expiringDocumentsCount,
      departmentBreakdown: departments.map((d) => ({
        id: d.id,
        name: d.name,
        headName: d.headName,
        employeeCount: d._count.employees,
      })),
    });
  } catch (error) {
    console.error('Fetch HR summary failed:', error);
    return res.status(500).json({ error: 'Failed to load HR overview' });
  }
}, HR_ALLOWED_ROLES);
