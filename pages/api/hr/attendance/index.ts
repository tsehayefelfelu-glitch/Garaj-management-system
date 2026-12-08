import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import {
  ATTENDANCE_STATUSES,
  OVERTIME_TYPES,
  HR_ALLOWED_ROLES,
  computeLateMinutes,
  normalizeDateOnly,
  parseNonNegativeNumber,
  parseOptionalString,
} from '@/lib/hr';

export default requireAuth(async (req: NextApiRequest, res: NextApiResponse, user) => {
  if (req.method === 'GET') {
    const monthParam = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId.trim() : '';

    try {
      if (monthParam) {
        const match = monthParam.match(/^(\d{4})-(\d{2})$/);
        if (!match) return res.status(400).json({ error: 'Month must be in YYYY-MM format' });
        const year = Number(match[1]);
        const month = Number(match[2]);
        const start = new Date(Date.UTC(year, month - 1, 1));
        const end = new Date(Date.UTC(year, month, 1));

        const [employees, records] = await Promise.all([
          prisma.employee.findMany({
            where: {
              ...(employeeId ? { id: employeeId } : {}),
              status: { not: 'TERMINATED' },
            },
            include: { department: { select: { id: true, name: true } } },
            orderBy: { fullName: 'asc' },
          }),
          prisma.attendanceRecord.findMany({
            where: {
              date: { gte: start, lt: end },
              ...(employeeId ? { employeeId } : {}),
            },
          }),
        ]);

        const byEmployee = new Map<string, typeof records>();
        for (const rec of records) {
          byEmployee.set(rec.employeeId, [...(byEmployee.get(rec.employeeId) || []), rec]);
        }

        const summary = employees.map((emp) => {
          const empRecords = byEmployee.get(emp.id) || [];
          const count = (status: string) => empRecords.filter((r) => r.status === status).length;
          const otByType = (type: string) =>
            empRecords
              .filter((r) => r.overtimeType === type)
              .reduce((sum, r) => sum + r.overtimeHours, 0);

          return {
            employeeId: emp.id,
            employeeCode: emp.employeeCode,
            fullName: emp.fullName,
            departmentName: emp.department?.name || '-',
            presentDays: count('PRESENT'),
            lateDays: count('LATE'),
            absentDays: count('ABSENT'),
            halfDays: count('HALF_DAY'),
            leaveDays: count('ON_LEAVE'),
            holidayDays: count('HOLIDAY'),
            totalLateMinutes: empRecords.reduce((sum, r) => sum + r.lateMinutes, 0),
            weekdayOtHours: otByType('WEEKDAY'),
            weekendOtHours: otByType('WEEKEND'),
            holidayOtHours: otByType('HOLIDAY'),
            totalOtHours: empRecords.reduce((sum, r) => sum + r.overtimeHours, 0),
          };
        });

        return res.status(200).json({ month: monthParam, summary, records });
      }

      const targetDate = normalizeDateOnly(
        dateParam || new Date().toISOString().slice(0, 10),
        'Attendance date'
      );

      const [employees, records] = await Promise.all([
        prisma.employee.findMany({
          where: { status: { in: ['ACTIVE', 'ON_LEAVE'] } },
          include: {
            department: { select: { id: true, name: true } },
            shift: { select: { id: true, name: true, startTime: true, endTime: true, graceMinutes: true } },
          },
          orderBy: { fullName: 'asc' },
        }),
        prisma.attendanceRecord.findMany({
          where: { date: targetDate },
        }),
      ]);

      const recordMap = new Map(records.map((r) => [r.employeeId, r]));
      const rows = employees.map((emp) => {
        const rec = recordMap.get(emp.id);
        return {
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          fullName: emp.fullName,
          jobTitle: emp.jobTitle,
          departmentName: emp.department?.name || '-',
          shift: emp.shift,
          recordId: rec?.id || null,
          status: rec?.status || (emp.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'PRESENT'),
          checkIn: rec?.checkIn || emp.shift?.startTime || '08:00',
          checkOut: rec?.checkOut || emp.shift?.endTime || '17:00',
          lateMinutes: rec?.lateMinutes ?? 0,
          overtimeHours: rec?.overtimeHours ?? 0,
          overtimeType: rec?.overtimeType || 'WEEKDAY',
          notes: rec?.notes || '',
          saved: Boolean(rec),
        };
      });

      return res.status(200).json({ date: targetDate.toISOString().slice(0, 10), rows });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Fetch attendance failed:', error);
      return res.status(500).json({ error: 'Failed to load attendance' });
    }
  }

  if (req.method === 'POST') {
    let targetDate: Date;
    try {
      targetDate = normalizeDateOnly(req.body?.date || new Date().toISOString().slice(0, 10), 'Attendance date');
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid date' });
    }

    const inputRecords = Array.isArray(req.body?.records)
      ? req.body.records
      : req.body?.employeeId
        ? [req.body]
        : [];
    if (inputRecords.length === 0) {
      return res.status(400).json({ error: 'At least one attendance record is required' });
    }

    try {
      const employees = await prisma.employee.findMany({
        where: { id: { in: inputRecords.map((r: any) => String(r.employeeId || '')) } },
        include: { shift: true },
      });
      const empMap = new Map(employees.map((e) => [e.id, e]));

      const prepared = inputRecords.map((raw: any) => {
        const empId = String(raw.employeeId || '');
        const emp = empMap.get(empId);
        if (!emp) throw new Error(`Employee not found for attendance record (${empId})`);

        const status = String(raw.status || 'PRESENT').toUpperCase();
        if (!ATTENDANCE_STATUSES.includes(status as any)) {
          throw new Error(`Invalid attendance status "${status}"`);
        }

        const overtimeType = String(raw.overtimeType || 'WEEKDAY').toUpperCase();
        if (!OVERTIME_TYPES.includes(overtimeType as any)) {
          throw new Error(`Invalid overtime type "${overtimeType}"`);
        }

        const checkIn = parseOptionalString(raw.checkIn);
        const checkOut = parseOptionalString(raw.checkOut);
        const autoLate =
          status === 'ABSENT' || status === 'ON_LEAVE' || status === 'HOLIDAY'
            ? 0
            : raw.lateMinutes !== undefined && raw.lateMinutes !== ''
              ? Math.round(parseNonNegativeNumber(raw.lateMinutes, 'Late minutes'))
              : computeLateMinutes(checkIn, emp.shift?.startTime, emp.shift?.graceMinutes);

        const resolvedStatus = status === 'PRESENT' && autoLate > 0 ? 'LATE' : status;
        const overtimeHours =
          status === 'ABSENT' || status === 'ON_LEAVE'
            ? 0
            : parseNonNegativeNumber(raw.overtimeHours, 'Overtime hours');

        return {
          employeeId: empId,
          status: resolvedStatus,
          checkIn: status === 'ABSENT' || status === 'ON_LEAVE' ? null : checkIn,
          checkOut: status === 'ABSENT' || status === 'ON_LEAVE' ? null : checkOut,
          lateMinutes: autoLate,
          overtimeHours,
          overtimeType,
          notes: parseOptionalString(raw.notes),
          recordedBy: user.fullName,
        };
      });

      await prisma.$transaction(async (tx) => {
        for (const rec of prepared) {
          await tx.attendanceRecord.upsert({
            where: { employeeId_date: { employeeId: rec.employeeId, date: targetDate } },
            update: rec,
            create: { ...rec, date: targetDate },
          });
        }
        await tx.auditLog.create({
          data: {
            userId: user.id,
            username: user.username,
            action: 'UPDATE',
            entity: 'HR_ATTENDANCE',
            details: `Saved ${prepared.length} attendance record(s) for ${targetDate.toISOString().slice(0, 10)}`,
          },
        });
      });

      return res.status(200).json({ message: 'Attendance saved', count: prepared.length });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Save attendance failed:', error);
      return res.status(500).json({ error: 'Failed to save attendance' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}, HR_ALLOWED_ROLES);
