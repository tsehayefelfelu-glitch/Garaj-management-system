import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { calculatePayrollLine, round2 } from '@/lib/payroll';
import { HR_ALLOWED_ROLES, parseNonNegativeNumber, parseOptionalString } from '@/lib/hr';

const runInclude = {
  items: {
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          jobTitle: true,
          tinNumber: true,
          pensionNumber: true,
          bankName: true,
          bankAccount: true,
          employeeGroup: true,
          employmentType: true,
          taxExempt: true,
          pensionExempt: true,
          department: { select: { name: true } },
        },
      },
    },
    orderBy: { employee: { fullName: 'asc' as const } },
  },
};

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  const id = String(req.query.id || '');

  if (req.method === 'GET') {
    try {
      const run = await prisma.payrollRun.findUnique({
        where: { id },
        include: runInclude,
      });
      if (!run) return res.status(404).json({ error: 'Payroll run not found' });
      return res.status(200).json(run);
    } catch (error) {
      console.error('Fetch payroll run failed:', error);
      return res.status(500).json({ error: 'Failed to fetch payroll run' });
    }
  }

  if (req.method === 'PUT') {
    const nextStatus = req.body?.status === undefined ? undefined : String(req.body.status).toUpperCase();
    if (nextStatus && !['DRAFT', 'APPROVED', 'PAID'].includes(nextStatus)) {
      return res.status(400).json({ error: 'Status must be DRAFT, APPROVED, or PAID' });
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.payrollRun.findUnique({
          where: { id },
          include: runInclude,
        });
        if (!existing) return { error: 'Payroll run not found', statusCode: 404 };

        if (existing.status === 'PAID') {
          return { error: 'Paid payroll runs are locked and cannot be modified', statusCode: 409 };
        }

        // Update DRAFT line adjustments (overtimePay / bonusPay / nonTaxableTransport / otherDeductions / advanceDeduction / notes)
        if (Array.isArray(req.body?.items)) {
          if (existing.status !== 'DRAFT') {
            return { error: 'Only DRAFT payroll runs can be edited', statusCode: 409 };
          }
          for (const raw of req.body.items) {
            const itemId = String(raw?.id || '');
            const existingItem = existing.items.find((it) => it.id === itemId);
            if (!existingItem) {
              return { error: 'Payroll line item not found', statusCode: 400 };
            }

            const overtimePay = round2(parseNonNegativeNumber(raw.overtimePay, 'Overtime pay', existingItem.overtimePay));
            const bonusPay = round2(parseNonNegativeNumber(raw.bonusPay, 'Bonus pay', existingItem.bonusPay));
            const nonTaxableTransport = round2(
              parseNonNegativeNumber(raw.nonTaxableTransport, 'Non-taxable transport', existingItem.nonTaxableTransport)
            );
            const otherDeductions = round2(
              parseNonNegativeNumber(raw.otherDeductions, 'Other deductions', existingItem.otherDeductions)
            );
            const advanceDeduction = round2(
              parseNonNegativeNumber(raw.advanceDeduction, 'Advance deduction', existingItem.advanceDeduction)
            );

            const calc = calculatePayrollLine({
              baseSalary: existingItem.baseSalary,
              taxableTransport: existingItem.taxableTransport,
              telephoneAllowance: existingItem.telephoneAllowance,
              housingAllowance: existingItem.housingAllowance,
              otherTaxableAllowance: existingItem.otherTaxableAllowance,
              nonTaxableTransport,
              overtimePay,
              commissionPay: existingItem.commissionPay,
              bonusPay,
              absenceDeduction: existingItem.absenceDeduction,
              advanceDeduction,
              otherDeductions,
              taxExempt: existingItem.employee.taxExempt,
              pensionExempt: existingItem.employee.pensionExempt,
              employmentType: existingItem.employee.employmentType,
            });

            await tx.payrollItem.update({
              where: { id: existingItem.id },
              data: {
                overtimePay,
                bonusPay,
                nonTaxableTransport,
                allowances: calc.allowances,
                totalTaxable: calc.totalTaxable,
                otherDeductions,
                advanceDeduction,
                grossPay: calc.grossPay,
                incomeTax: calc.incomeTax,
                employeePension: calc.employeePension,
                employerPension: calc.employerPension,
                totalDeductions: calc.totalDeductions,
                netPay: calc.netPay,
                notes: raw.notes === undefined ? existingItem.notes : parseOptionalString(raw.notes),
              },
            });
          }
        }

        if (nextStatus === 'APPROVED' && existing.status !== 'DRAFT') {
          return { error: 'Only DRAFT payroll runs can be approved', statusCode: 409 };
        }
        if (nextStatus === 'PAID') {
          if (existing.status !== 'APPROVED') {
            return { error: 'Payroll run must be APPROVED before marking as PAID', statusCode: 409 };
          }
          const claimed = await tx.payrollRun.updateMany({
            where: { id, status: 'APPROVED' },
            data: { status: 'PAID', paidAt: new Date() },
          });
          if (claimed.count !== 1) {
            return { error: 'Payroll run is no longer available for payment', statusCode: 409 };
          }

          // Settle active salary advance balances for each employee
          for (const item of existing.items) {
            let remainingToDeduct = item.advanceDeduction;
            if (remainingToDeduct <= 0) continue;

            const activeAdvances = await tx.salaryAdvance.findMany({
              where: { employeeId: item.employeeId, status: 'ACTIVE', remainingBalance: { gt: 0 } },
              orderBy: { issueDate: 'asc' },
            });

            for (const adv of activeAdvances) {
              if (remainingToDeduct <= 0) break;
              const applied = round2(Math.min(remainingToDeduct, adv.remainingBalance));
              const newBalance = round2(Math.max(0, adv.remainingBalance - applied));
              await tx.salaryAdvance.update({
                where: { id: adv.id },
                data: {
                  remainingBalance: newBalance,
                  status: newBalance <= 0.01 ? 'SETTLED' : 'ACTIVE',
                },
              });
              remainingToDeduct = round2(remainingToDeduct - applied);
            }
          }
        }

        const refreshedItems = await tx.payrollItem.findMany({ where: { payrollRunId: id } });
        const totalGross = round2(refreshedItems.reduce((s, r) => s + r.grossPay, 0));
        const totalDeductions = round2(refreshedItems.reduce((s, r) => s + r.totalDeductions, 0));
        const totalNet = round2(refreshedItems.reduce((s, r) => s + r.netPay, 0));
        const totalEmployerPension = round2(refreshedItems.reduce((s, r) => s + r.employerPension, 0));

        const updated = await tx.payrollRun.update({
          where: { id },
          data: {
            status: nextStatus || existing.status,
            periodLabel:
              req.body?.periodLabel === undefined ? existing.periodLabel : parseOptionalString(req.body.periodLabel),
            preparedByName:
              req.body?.preparedByName === undefined
                ? existing.preparedByName
                : parseOptionalString(req.body.preparedByName),
            approvedBy: nextStatus === 'APPROVED' ? user.fullName : existing.approvedBy,
            approvedByName:
              req.body?.approvedByName === undefined
                ? nextStatus === 'APPROVED' && !existing.approvedByName
                  ? user.fullName
                  : existing.approvedByName
                : parseOptionalString(req.body.approvedByName),
            notes: req.body?.notes === undefined ? existing.notes : parseOptionalString(req.body.notes),
            totalGross,
            totalDeductions,
            totalNet,
            totalEmployerPension,
          },
          include: runInclude,
        });

        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_PAYROLL',
            entityId: updated.id,
            details: nextStatus
              ? `Marked payroll ${updated.payrollNumber} as ${nextStatus}`
              : `Updated adjustments on payroll ${updated.payrollNumber}`,
          },
        });

        return { run: updated };
      });

      if ('error' in result) return res.status(result.statusCode).json({ error: result.error });
      return res.status(200).json(result.run);
    } catch (error) {
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Update payroll run failed:', error);
      return res.status(500).json({ error: 'Failed to update payroll run' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const existing = await prisma.payrollRun.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ error: 'Payroll run not found' });
      if (existing.status === 'PAID') {
        return res.status(409).json({ error: 'Paid payroll runs cannot be deleted' });
      }

      await prisma.$transaction(async (tx) => {
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'DELETE',
            entity: 'HR_PAYROLL',
            entityId: existing.id,
            details: `Deleted payroll run ${existing.payrollNumber}`,
          },
        });
        await tx.payrollRun.delete({ where: { id } });
      });
      return res.status(200).json({ message: 'Payroll run deleted' });
    } catch (error) {
      console.error('Delete payroll run failed:', error);
      return res.status(500).json({ error: 'Failed to delete payroll run' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
