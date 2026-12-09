import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { calculatePayrollLine, round2 } from '@/lib/payroll';
import { HR_ALLOWED_ROLES, parseOptionalString } from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    try {
      const runs = await prisma.payrollRun.findMany({
        include: { _count: { select: { items: true } } },
        orderBy: [{ year: 'desc' }, { month: 'desc' }],
      });
      return res.status(200).json(runs);
    } catch (error) {
      console.error('Fetch payroll runs failed:', error);
      return res.status(500).json({ error: 'Failed to fetch payroll runs' });
    }
  }

  if (req.method === 'POST') {
    const month = Number(req.body?.month);
    const year = Number(req.body?.year);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return res.status(400).json({ error: 'Month must be between 1 and 12' });
    }
    if (!Number.isInteger(year) || year < 2020 || year > 2100) {
      return res.status(400).json({ error: 'Year is invalid' });
    }

    const payrollNumber = `PAY-${year}-${String(month).padStart(2, '0')}`;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));

    try {
      const existing = await prisma.payrollRun.findUnique({
        where: { month_year: { month, year } },
      });
      if (existing) {
        return res.status(409).json({
          error: `Payroll run ${payrollNumber} already exists for ${month}/${year}`,
        });
      }

      const [employees, attendance, leaves, advances, closedJobCards] = await Promise.all([
        prisma.employee.findMany({
          where: { status: { in: ['ACTIVE', 'ON_LEAVE'] } },
          include: { shift: true },
          orderBy: { fullName: 'asc' },
        }),
        prisma.attendanceRecord.findMany({
          where: { date: { gte: start, lt: end } },
        }),
        prisma.leaveRequest.findMany({
          where: {
            status: 'APPROVED',
            startDate: { lt: end },
            endDate: { gte: start },
          },
          include: { leaveType: true },
        }),
        prisma.salaryAdvance.findMany({
          where: { status: 'ACTIVE', remainingBalance: { gt: 0 } },
        }),
        prisma.jobCard.findMany({
          where: {
            status: 'TERMINATED',
            mechanicId: { not: null },
            closedDate: { gte: start, lt: end },
          },
          select: { mechanicId: true, labourSubtotal: true },
        }),
      ]);

      if (employees.length === 0) {
        return res.status(400).json({ error: 'No active employees found to generate payroll' });
      }

      const itemRows = employees.map((emp) => {
        const workingDays = emp.shift?.workingDaysPerMonth || 26;
        const dailyRate = workingDays > 0 ? emp.baseSalary / workingDays : 0;
        const hourlyRate = dailyRate / 8;

        const empAtt = attendance.filter((a) => a.employeeId === emp.id);
        const absentDaysCount = empAtt.filter((a) => a.status === 'ABSENT').length;
        const halfDaysCount = empAtt.filter((a) => a.status === 'HALF_DAY').length;

        // Check unpaid leave days falling in this month
        const unpaidLeaveDays = empAtt
          .filter((a) => a.status === 'ON_LEAVE')
          .filter((a) =>
            leaves.some(
              (lv) =>
                lv.employeeId === emp.id &&
                !lv.leaveType.isPaid &&
                a.date >= lv.startDate &&
                a.date <= lv.endDate
            )
          ).length;

        const absentDays = round2(absentDaysCount + halfDaysCount * 0.5 + unpaidLeaveDays);
        const workedDays = round2(Math.max(0, workingDays - absentDays));
        const absenceDeduction = round2(absentDays * dailyRate);

        const wdOt = empAtt
          .filter((a) => a.overtimeType === 'WEEKDAY')
          .reduce((sum, a) => sum + a.overtimeHours, 0);
        const weOt = empAtt
          .filter((a) => a.overtimeType === 'WEEKEND')
          .reduce((sum, a) => sum + a.overtimeHours, 0);
        const holOt = empAtt
          .filter((a) => a.overtimeType === 'HOLIDAY')
          .reduce((sum, a) => sum + a.overtimeHours, 0);
        const overtimeHours = round2(wdOt + weOt + holOt);
        const overtimePay = round2(
          wdOt * hourlyRate * (emp.shift?.overtimeWeekdayRate || 1.5) +
            weOt * hourlyRate * (emp.shift?.overtimeWeekendRate || 2.0) +
            holOt * hourlyRate * (emp.shift?.overtimeHolidayRate || 2.5)
        );

        const mechanicLabour = emp.userId
          ? closedJobCards
              .filter((jc) => jc.mechanicId === emp.userId)
              .reduce((sum, jc) => sum + jc.labourSubtotal, 0)
          : 0;
        const commissionPay =
          emp.commissionRate > 0 ? round2(mechanicLabour * (emp.commissionRate / 100)) : 0;

        const empAdvances = advances.filter((adv) => adv.employeeId === emp.id);
        const advanceDeduction = round2(
          empAdvances.reduce(
            (sum, adv) => sum + Math.min(adv.monthlyDeduction, adv.remainingBalance),
            0
          )
        );

        const calc = calculatePayrollLine({
          baseSalary: emp.baseSalary,
          taxableTransport: emp.transportAllowance,
          telephoneAllowance: emp.telephoneAllowance,
          housingAllowance: emp.housingAllowance,
          otherTaxableAllowance: emp.otherAllowance,
          nonTaxableTransport: emp.nonTaxableTransportAllowance,
          overtimePay,
          commissionPay,
          bonusPay: 0,
          absenceDeduction,
          advanceDeduction,
          otherDeductions: 0,
          taxExempt: emp.taxExempt,
          pensionExempt: emp.pensionExempt,
          employmentType: emp.employmentType,
        });

        return {
          employeeId: emp.id,
          baseSalary: emp.baseSalary,
          taxableTransport: emp.transportAllowance,
          telephoneAllowance: emp.telephoneAllowance,
          housingAllowance: emp.housingAllowance,
          otherTaxableAllowance: emp.otherAllowance,
          allowances: calc.allowances,
          overtimePay,
          commissionPay,
          bonusPay: 0,
          totalTaxable: calc.totalTaxable,
          nonTaxableTransport: emp.nonTaxableTransportAllowance,
          grossPay: calc.grossPay,
          incomeTax: calc.incomeTax,
          employeePension: calc.employeePension,
          employerPension: calc.employerPension,
          advanceDeduction,
          absenceDeduction,
          otherDeductions: 0,
          totalDeductions: calc.totalDeductions,
          netPay: calc.netPay,
          workedDays,
          absentDays,
          overtimeHours,
        };
      });

      const totalGross = round2(itemRows.reduce((s, r) => s + r.grossPay, 0));
      const totalDeductions = round2(itemRows.reduce((s, r) => s + r.totalDeductions, 0));
      const totalNet = round2(itemRows.reduce((s, r) => s + r.netPay, 0));
      const totalEmployerPension = round2(itemRows.reduce((s, r) => s + r.employerPension, 0));

      const created = await prisma.$transaction(async (tx) => {
        const run = await tx.payrollRun.create({
          data: {
            payrollNumber,
            periodLabel: parseOptionalString(req.body?.periodLabel),
            month,
            year,
            status: 'DRAFT',
            totalGross,
            totalDeductions,
            totalNet,
            totalEmployerPension,
            generatedBy: user.fullName,
            preparedByName: parseOptionalString(req.body?.preparedByName) || user.fullName,
            approvedByName: parseOptionalString(req.body?.approvedByName),
            notes: parseOptionalString(req.body?.notes),
            items: { create: itemRows },
          },
          include: { _count: { select: { items: true } } },
        });
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'CREATE',
            entity: 'HR_PAYROLL',
            entityId: run.id,
            details: `Generated payroll ${run.payrollNumber} (${itemRows.length} staff, Net ETB ${totalNet})`,
          },
        });
        return run;
      });

      return res.status(201).json(created);
    } catch (error) {
      console.error('Generate payroll failed:', error);
      return res.status(500).json({ error: 'Failed to generate payroll run' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
