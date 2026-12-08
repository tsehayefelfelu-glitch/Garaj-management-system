import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface AttendanceRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  jobTitle: string;
  departmentName: string;
  shift?: { name: string; startTime: string; endTime: string; graceMinutes: number } | null;
  status: string;
  checkIn: string;
  checkOut: string;
  lateMinutes: number;
  overtimeHours: number;
  overtimeType: string;
  notes: string;
  saved: boolean;
}

interface MonthlySummaryRow {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  departmentName: string;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  halfDays: number;
  leaveDays: number;
  holidayDays: number;
  totalLateMinutes: number;
  weekdayOtHours: number;
  weekendOtHours: number;
  holidayOtHours: number;
  totalOtHours: number;
}

export default function HrAttendancePage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'daily' | 'monthly'>('daily');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [monthly, setMonthly] = useState<MonthlySummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadDaily = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get('/api/hr/attendance', { params: { date } });
      setRows(data.rows || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load daily attendance');
    } finally {
      setLoading(false);
    }
  };

  const loadMonthly = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get('/api/hr/attendance', { params: { month } });
      setMonthly(data.summary || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load monthly attendance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'daily') void loadDaily();
    else void loadMonthly();
  }, [tab, date, month]);

  const updateRow = (index: number, patch: Partial<AttendanceRow>) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const markAllPresent = () => {
    setRows((current) =>
      current.map((row) =>
        row.status === 'ON_LEAVE'
          ? row
          : {
              ...row,
              status: 'PRESENT',
              checkIn: row.checkIn || row.shift?.startTime || '08:00',
              checkOut: row.checkOut || row.shift?.endTime || '17:00',
              lateMinutes: 0,
            }
      )
    );
  };

  const saveDaily = async () => {
    if (rows.length === 0) return;
    setSaving(true);
    try {
      await axios.post('/api/hr/attendance', {
        date,
        records: rows.map((r) => ({
          employeeId: r.employeeId,
          status: r.status,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          lateMinutes: r.lateMinutes,
          overtimeHours: r.overtimeHours,
          overtimeType: r.overtimeType,
          notes: r.notes,
        })),
      });
      toast.success(`Saved attendance for ${date}`);
      await loadDaily();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Head>
        <title>Attendance &amp; Overtime | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Attendance &amp; Overtime</h4>
            <p className="text-muted small mb-0">
              Track daily staff check-in/out, late minutes, absences, and overtime hours for payroll.
            </p>
          </div>
          {tab === 'daily' && (
            <div className="d-flex flex-wrap gap-2">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={markAllPresent}>
                <i className="bi bi-check2-all me-1"></i> Mark All Present
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving || rows.length === 0}
                onClick={() => void saveDaily()}
              >
                <i className="bi bi-save me-1"></i> {saving ? 'Saving...' : 'Save Attendance'}
              </button>
            </div>
          )}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <ul className="nav nav-tabs card-header-tabs">
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'daily' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('daily')}
                >
                  Daily Roll-Call
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'monthly' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('monthly')}
                >
                  Monthly Summary Matrix
                </button>
              </li>
            </ul>

            {tab === 'daily' ? (
              <div className="d-flex align-items-center gap-2">
                <label className="small fw-semibold text-muted mb-0">Date:</label>
                <input
                  type="date"
                  className="form-control form-control-sm"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            ) : (
              <div className="d-flex align-items-center gap-2">
                <label className="small fw-semibold text-muted mb-0">Month:</label>
                <input
                  type="month"
                  className="form-control form-control-sm"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="table-responsive">
            {tab === 'daily' ? (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Employee</th>
                    <th>Shift</th>
                    <th>Status</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th style={{ width: 90 }}>Late (m)</th>
                    <th style={{ width: 95 }}>OT Hrs</th>
                    <th>OT Type</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center text-muted py-5">
                        Loading daily roll-call...
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center text-muted py-5">
                        No active employees found. Register staff in Employees first.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => {
                      const noTime = row.status === 'ABSENT' || row.status === 'ON_LEAVE' || row.status === 'HOLIDAY';
                      return (
                        <tr key={row.employeeId}>
                          <td>
                            <div className="fw-semibold">
                              {row.fullName}{' '}
                              {row.saved && <span className="badge bg-success-subtle text-success ms-1">Saved</span>}
                            </div>
                            <div className="small text-muted">
                              {row.employeeCode} · {row.departmentName}
                            </div>
                          </td>
                          <td className="small text-muted">
                            {row.shift ? `${row.shift.startTime}–${row.shift.endTime}` : 'Default'}
                          </td>
                          <td>
                            <select
                              className="form-select form-select-sm"
                              value={row.status}
                              onChange={(e) => updateRow(index, { status: e.target.value })}
                            >
                              <option value="PRESENT">Present</option>
                              <option value="LATE">Late</option>
                              <option value="HALF_DAY">Half Day</option>
                              <option value="ABSENT">Absent</option>
                              <option value="ON_LEAVE">On Leave</option>
                              <option value="HOLIDAY">Holiday</option>
                            </select>
                          </td>
                          <td>
                            <input
                              type="time"
                              className="form-control form-control-sm"
                              disabled={noTime}
                              value={noTime ? '' : row.checkIn}
                              onChange={(e) => updateRow(index, { checkIn: e.target.value })}
                            />
                          </td>
                          <td>
                            <input
                              type="time"
                              className="form-control form-control-sm"
                              disabled={noTime}
                              value={noTime ? '' : row.checkOut}
                              onChange={(e) => updateRow(index, { checkOut: e.target.value })}
                            />
                          </td>
                          <td>
                            <NumberInput
                              min={0}
                              className="form-control form-control-sm text-end"
                              disabled={noTime}
                              value={noTime ? 0 : row.lateMinutes}
                              onValueChange={(val) => updateRow(index, { lateMinutes: Math.max(0, val) })}
                            />
                          </td>
                          <td>
                            <NumberInput
                              min={0}
                              step="0.5"
                              allowDecimal
                              className="form-control form-control-sm text-end"
                              disabled={row.status === 'ABSENT' || row.status === 'ON_LEAVE'}
                              value={row.status === 'ABSENT' || row.status === 'ON_LEAVE' ? 0 : row.overtimeHours}
                              onValueChange={(val) => updateRow(index, { overtimeHours: Math.max(0, val) })}
                            />
                          </td>
                          <td>
                            <select
                              className="form-select form-select-sm"
                              value={row.overtimeType}
                              onChange={(e) => updateRow(index, { overtimeType: e.target.value })}
                            >
                              <option value="WEEKDAY">Weekday</option>
                              <option value="WEEKEND">Weekend</option>
                              <option value="HOLIDAY">Holiday</option>
                            </select>
                          </td>
                          <td>
                            <input
                              className="form-control form-control-sm"
                              value={row.notes}
                              onChange={(e) => updateRow(index, { notes: e.target.value })}
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            ) : (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Code</th>
                    <th>Employee</th>
                    <th>Department</th>
                    <th className="text-end">Present</th>
                    <th className="text-end">Late</th>
                    <th className="text-end">Absent</th>
                    <th className="text-end">Half</th>
                    <th className="text-end">Leave</th>
                    <th className="text-end">Late (m)</th>
                    <th className="text-end">WD OT</th>
                    <th className="text-end">WE OT</th>
                    <th className="text-end">HOL OT</th>
                    <th className="text-end">Total OT</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={13} className="text-center text-muted py-5">
                        Loading monthly matrix...
                      </td>
                    </tr>
                  ) : monthly.length === 0 ? (
                    <tr>
                      <td colSpan={13} className="text-center text-muted py-5">
                        No attendance data for {month}.
                      </td>
                    </tr>
                  ) : (
                    monthly.map((row) => (
                      <tr key={row.employeeId}>
                        <td className="fw-semibold">{row.employeeCode}</td>
                        <td>{row.fullName}</td>
                        <td>{row.departmentName}</td>
                        <td className="text-end text-success fw-semibold">{row.presentDays}</td>
                        <td className="text-end text-warning fw-semibold">{row.lateDays}</td>
                        <td className="text-end text-danger fw-semibold">{row.absentDays}</td>
                        <td className="text-end">{row.halfDays}</td>
                        <td className="text-end text-info fw-semibold">{row.leaveDays}</td>
                        <td className="text-end">{row.totalLateMinutes}</td>
                        <td className="text-end">{row.weekdayOtHours}</td>
                        <td className="text-end">{row.weekendOtHours}</td>
                        <td className="text-end">{row.holidayOtHours}</td>
                        <td className="text-end fw-bold">{row.totalOtHours}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
