import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface Department {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  headName?: string | null;
  _count?: { employees: number };
}

interface WorkShift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  workingDaysPerMonth: number;
  overtimeWeekdayRate: number;
  overtimeWeekendRate: number;
  overtimeHolidayRate: number;
  _count?: { employees: number };
}

const emptyDept = { name: '', code: '', headName: '', description: '' };
const emptyShift = {
  name: '',
  startTime: '08:00',
  endTime: '17:00',
  graceMinutes: 15,
  workingDaysPerMonth: 26,
  overtimeWeekdayRate: 1.5,
  overtimeWeekendRate: 2.0,
  overtimeHolidayRate: 2.5,
};

export default function HrDepartmentsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'departments' | 'shifts'>('departments');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showDeptModal, setShowDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptForm, setDeptForm] = useState(emptyDept);

  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState<WorkShift | null>(null);
  const [shiftForm, setShiftForm] = useState(emptyShift);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [deptRes, shiftRes] = await Promise.all([
        axios.get('/api/hr/departments'),
        axios.get('/api/hr/shifts'),
      ]);
      setDepartments(deptRes.data);
      setShifts(shiftRes.data);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load departments and shifts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openNewDept = () => {
    setEditingDept(null);
    setDeptForm(emptyDept);
    setShowDeptModal(true);
  };

  const openEditDept = (dept: Department) => {
    setEditingDept(dept);
    setDeptForm({
      name: dept.name,
      code: dept.code || '',
      headName: dept.headName || '',
      description: dept.description || '',
    });
    setShowDeptModal(true);
  };

  const saveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingDept) {
        await axios.put(`/api/hr/departments/${editingDept.id}`, deptForm);
        toast.success(`Department "${deptForm.name}" updated`);
      } else {
        await axios.post('/api/hr/departments', deptForm);
        toast.success(`Department "${deptForm.name}" created`);
      }
      setShowDeptModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save department');
    } finally {
      setSaving(false);
    }
  };

  const deleteDept = async (dept: Department) => {
    const ok = await confirmModal(
      `Delete department "${dept.name}"? Assigned employees will become unassigned.`,
      'Delete Department',
      'error',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/departments/${dept.id}`);
      toast.success(`Department "${dept.name}" deleted`);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete department');
    }
  };

  const openNewShift = () => {
    setEditingShift(null);
    setShiftForm(emptyShift);
    setShowShiftModal(true);
  };

  const openEditShift = (shift: WorkShift) => {
    setEditingShift(shift);
    setShiftForm({
      name: shift.name,
      startTime: shift.startTime,
      endTime: shift.endTime,
      graceMinutes: shift.graceMinutes,
      workingDaysPerMonth: shift.workingDaysPerMonth,
      overtimeWeekdayRate: shift.overtimeWeekdayRate,
      overtimeWeekendRate: shift.overtimeWeekendRate,
      overtimeHolidayRate: shift.overtimeHolidayRate,
    });
    setShowShiftModal(true);
  };

  const saveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingShift) {
        await axios.put(`/api/hr/shifts/${editingShift.id}`, shiftForm);
        toast.success(`Work shift "${shiftForm.name}" updated`);
      } else {
        await axios.post('/api/hr/shifts', shiftForm);
        toast.success(`Work shift "${shiftForm.name}" created`);
      }
      setShowShiftModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save work shift');
    } finally {
      setSaving(false);
    }
  };

  const deleteShift = async (shift: WorkShift) => {
    const ok = await confirmModal(
      `Delete work shift "${shift.name}"?`,
      'Delete Work Shift',
      'error',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/shifts/${shift.id}`);
      toast.success(`Work shift "${shift.name}" deleted`);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete work shift');
    }
  };

  return (
    <>
      <Head>
        <title>Departments &amp; Shifts | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Departments &amp; Work Shifts</h4>
            <p className="text-muted small mb-0">
              Define workshop departments, shift schedules, grace periods, and overtime multipliers.
            </p>
          </div>
          {tab === 'departments' ? (
            <button className="btn btn-primary btn-sm" onClick={openNewDept}>
              <i className="bi bi-plus-circle me-1"></i> New Department
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={openNewShift}>
              <i className="bi bi-plus-circle me-1"></i> New Work Shift
            </button>
          )}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3">
            <ul className="nav nav-tabs card-header-tabs">
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'departments' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('departments')}
                >
                  Departments ({departments.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'shifts' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('shifts')}
                >
                  Work Shifts ({shifts.length})
                </button>
              </li>
            </ul>
          </div>

          <div className="table-responsive">
            {tab === 'departments' ? (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Code</th>
                    <th>Department Name</th>
                    <th>Department Head</th>
                    <th>Description</th>
                    <th className="text-end">Staff</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="text-center text-muted py-5">
                        Loading departments...
                      </td>
                    </tr>
                  ) : departments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-muted py-5">
                        No departments yet. Click &ldquo;New Department&rdquo; to create one.
                      </td>
                    </tr>
                  ) : (
                    departments.map((dept) => (
                      <tr key={dept.id}>
                        <td className="fw-semibold">{dept.code || '-'}</td>
                        <td className="fw-semibold">{dept.name}</td>
                        <td>{dept.headName || '-'}</td>
                        <td className="text-muted small">{dept.description || '-'}</td>
                        <td className="text-end">
                          <span className="badge bg-primary-subtle text-primary">
                            {dept._count?.employees ?? 0}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button
                              className="btn btn-outline-secondary"
                              onClick={() => openEditDept(dept)}
                              title="Edit"
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button
                              className="btn btn-outline-danger"
                              onClick={() => void deleteDept(dept)}
                              title="Delete"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Shift Name</th>
                    <th>Hours</th>
                    <th>Grace (min)</th>
                    <th>Days/Month</th>
                    <th>OT Rates (WD / WE / HOL)</th>
                    <th className="text-end">Staff</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        Loading work shifts...
                      </td>
                    </tr>
                  ) : shifts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        No work shifts yet. Click &ldquo;New Work Shift&rdquo; to create one.
                      </td>
                    </tr>
                  ) : (
                    shifts.map((shift) => (
                      <tr key={shift.id}>
                        <td className="fw-semibold">{shift.name}</td>
                        <td>
                          {shift.startTime} – {shift.endTime}
                        </td>
                        <td>{shift.graceMinutes} min</td>
                        <td>{shift.workingDaysPerMonth}</td>
                        <td>
                          {shift.overtimeWeekdayRate}x / {shift.overtimeWeekendRate}x /{' '}
                          {shift.overtimeHolidayRate}x
                        </td>
                        <td className="text-end">
                          <span className="badge bg-primary-subtle text-primary">
                            {shift._count?.employees ?? 0}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button
                              className="btn btn-outline-secondary"
                              onClick={() => openEditShift(shift)}
                              title="Edit"
                            >
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button
                              className="btn btn-outline-danger"
                              onClick={() => void deleteShift(shift)}
                              title="Delete"
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {showDeptModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveDept}>
                <div className="modal-header">
                  <h5 className="modal-title">
                    {editingDept ? `Edit ${editingDept.name}` : 'New Department'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowDeptModal(false)}
                    aria-label="Close"
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Department Name *</label>
                    <input
                      className="form-control form-control-sm"
                      value={deptForm.name}
                      onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Code</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. MECH"
                        value={deptForm.code}
                        onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Department Head</label>
                      <input
                        className="form-control form-control-sm"
                        value={deptForm.headName}
                        onChange={(e) => setDeptForm({ ...deptForm, headName: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={deptForm.description}
                      onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowDeptModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Department'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showShiftModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveShift}>
                <div className="modal-header">
                  <h5 className="modal-title">
                    {editingShift ? `Edit ${editingShift.name}` : 'New Work Shift'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowShiftModal(false)}
                    aria-label="Close"
                  ></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Shift Name *</label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="e.g. Regular Day Shift"
                      value={shiftForm.name}
                      onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Start Time</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={shiftForm.startTime}
                        onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">End Time</label>
                      <input
                        type="time"
                        className="form-control form-control-sm"
                        value={shiftForm.endTime}
                        onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Grace Period (Minutes)</label>
                      <NumberInput
                        min={0}
                        className="form-control form-control-sm"
                        value={shiftForm.graceMinutes}
                        onValueChange={(val) =>
                          setShiftForm({ ...shiftForm, graceMinutes: Math.max(0, val) })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Working Days / Month</label>
                      <NumberInput
                        min={1}
                        max={31}
                        fallbackValue={26}
                        className="form-control form-control-sm"
                        value={shiftForm.workingDaysPerMonth}
                        onValueChange={(val) =>
                          setShiftForm({
                            ...shiftForm,
                            workingDaysPerMonth: Math.min(31, Math.max(1, val)),
                          })
                        }
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Weekday OT (x)</label>
                      <NumberInput
                        min={1}
                        step="0.05"
                        allowDecimal
                        fallbackValue={1.5}
                        className="form-control form-control-sm"
                        value={shiftForm.overtimeWeekdayRate}
                        onValueChange={(val) =>
                          setShiftForm({ ...shiftForm, overtimeWeekdayRate: Math.max(1, val) })
                        }
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Weekend OT (x)</label>
                      <NumberInput
                        min={1}
                        step="0.05"
                        allowDecimal
                        fallbackValue={2.0}
                        className="form-control form-control-sm"
                        value={shiftForm.overtimeWeekendRate}
                        onValueChange={(val) =>
                          setShiftForm({ ...shiftForm, overtimeWeekendRate: Math.max(1, val) })
                        }
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Holiday OT (x)</label>
                      <NumberInput
                        min={1}
                        step="0.05"
                        allowDecimal
                        fallbackValue={2.5}
                        className="form-control form-control-sm"
                        value={shiftForm.overtimeHolidayRate}
                        onValueChange={(val) =>
                          setShiftForm({ ...shiftForm, overtimeHolidayRate: Math.max(1, val) })
                        }
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowShiftModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Shift'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
