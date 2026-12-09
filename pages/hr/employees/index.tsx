import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface Employee {
  id: string;
  employeeCode: string;
  userId?: string | null;
  departmentId?: string | null;
  shiftId?: string | null;
  fullName: string;
  phone: string;
  emergencyContact?: string | null;
  emergencyPhone?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  address?: string | null;
  nationalId?: string | null;
  tinNumber?: string | null;
  pensionNumber?: string | null;
  jobTitle: string;
  employeeGroup: string;
  employmentType: string;
  status: string;
  hireDate: string;
  probationEndDate?: string | null;
  contractEndDate?: string | null;
  terminationDate?: string | null;
  baseSalary: number;
  transportAllowance: number;
  telephoneAllowance: number;
  housingAllowance: number;
  otherAllowance: number;
  nonTaxableTransportAllowance: number;
  commissionRate: number;
  taxExempt: boolean;
  pensionExempt: boolean;
  bankName?: string | null;
  bankAccount?: string | null;
  notes?: string | null;
  department?: { id: string; name: string } | null;
  shift?: { id: string; name: string } | null;
  user?: { id: string; username: string; role: string } | null;
}

const toDateInput = (value?: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : '';

const blankForm = () => ({
  fullName: '',
  phone: '',
  emergencyContact: '',
  emergencyPhone: '',
  gender: '',
  dateOfBirth: '',
  address: '',
  nationalId: '',
  tinNumber: '',
  pensionNumber: '',
  departmentId: '',
  shiftId: '',
  userId: '',
  jobTitle: '',
  employeeGroup: 'WORKSHOP',
  employmentType: 'PERMANENT',
  status: 'ACTIVE',
  hireDate: new Date().toISOString().slice(0, 10),
  probationEndDate: '',
  contractEndDate: '',
  terminationDate: '',
  baseSalary: 0,
  transportAllowance: 0,
  telephoneAllowance: 0,
  housingAllowance: 0,
  otherAllowance: 0,
  nonTaxableTransportAllowance: 600,
  commissionRate: 0,
  taxExempt: false,
  pensionExempt: false,
  bankName: '',
  bankAccount: '',
  notes: '',
});

export default function HrEmployeesPage() {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [shifts, setShifts] = useState<Array<{ id: string; name: string }>>([]);
  const [systemUsers, setSystemUsers] = useState<Array<{ id: string; username: string; fullName: string; role: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState(blankForm);
  const [saving, setSaving] = useState(false);

  const fetchEmployees = async () => {
    try {
      const { data } = await axios.get('/api/hr/employees', {
        params: {
          search: search || undefined,
          departmentId: departmentFilter,
          status: statusFilter,
        },
      });
      setEmployees(data);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([
      axios.get('/api/hr/departments'),
      axios.get('/api/hr/shifts'),
      axios.get('/api/users').catch(() => ({ data: [] })),
    ])
      .then(([deptRes, shiftRes, usersRes]) => {
        setDepartments(deptRes.data || []);
        setShifts(shiftRes.data || []);
        setSystemUsers(usersRes.data || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => void fetchEmployees(), 200);
    return () => window.clearTimeout(timer);
  }, [search, departmentFilter, statusFilter]);

  const linkedUserIds = useMemo(
    () => new Set(employees.map((e) => e.userId).filter(Boolean) as string[]),
    [employees]
  );

  const availableUsers = useMemo(
    () => systemUsers.filter((u) => !linkedUserIds.has(u.id) || u.id === editing?.userId),
    [systemUsers, linkedUserIds, editing]
  );

  const openNew = () => {
    setEditing(null);
    setForm(blankForm());
    setShowModal(true);
  };

  const openEdit = (emp: Employee) => {
    setEditing(emp);
    setForm({
      fullName: emp.fullName,
      phone: emp.phone,
      emergencyContact: emp.emergencyContact || '',
      emergencyPhone: emp.emergencyPhone || '',
      gender: emp.gender || '',
      dateOfBirth: toDateInput(emp.dateOfBirth),
      address: emp.address || '',
      nationalId: emp.nationalId || '',
      tinNumber: emp.tinNumber || '',
      pensionNumber: emp.pensionNumber || '',
      departmentId: emp.departmentId || '',
      shiftId: emp.shiftId || '',
      userId: emp.userId || '',
      jobTitle: emp.jobTitle,
      employeeGroup: emp.employeeGroup || 'WORKSHOP',
      employmentType: emp.employmentType,
      status: emp.status,
      hireDate: toDateInput(emp.hireDate),
      probationEndDate: toDateInput(emp.probationEndDate),
      contractEndDate: toDateInput(emp.contractEndDate),
      terminationDate: toDateInput(emp.terminationDate),
      baseSalary: emp.baseSalary,
      transportAllowance: emp.transportAllowance,
      telephoneAllowance: emp.telephoneAllowance ?? 0,
      housingAllowance: emp.housingAllowance,
      otherAllowance: emp.otherAllowance,
      nonTaxableTransportAllowance: emp.nonTaxableTransportAllowance ?? 600,
      commissionRate: emp.commissionRate,
      taxExempt: emp.taxExempt,
      pensionExempt: emp.pensionExempt,
      bankName: emp.bankName || '',
      bankAccount: emp.bankAccount || '',
      notes: emp.notes || '',
    });
    setShowModal(true);
  };

  const saveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await axios.put(`/api/hr/employees/${editing.id}`, form);
        toast.success(`${editing.employeeCode} updated`);
      } else {
        const { data } = await axios.post('/api/hr/employees', form);
        toast.success(`${data.employeeCode} (${data.fullName}) registered`);
      }
      setShowModal(false);
      await fetchEmployees();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  const deleteEmployee = async (emp: Employee) => {
    const ok = await confirmModal(
      `Delete employee ${emp.employeeCode} (${emp.fullName})? This cannot be undone.`,
      'Delete Employee',
      'error',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/employees/${emp.id}`);
      toast.success(`${emp.employeeCode} deleted`);
      await fetchEmployees();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete employee');
    }
  };

  const statusBadge = (status: string) => {
    if (status === 'ACTIVE') return 'bg-success';
    if (status === 'ON_LEAVE') return 'bg-info text-dark';
    if (status === 'SUSPENDED') return 'bg-warning text-dark';
    return 'bg-secondary';
  };

  return (
    <>
      <Head>
        <title>Employees | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Employee Directory</h4>
            <p className="text-muted small mb-0">
              Complete staff profiles, compensation packages, shifts, and system user links.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Link href="/hr/departments" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-diagram-3 me-1"></i> Departments &amp; Shifts
            </Link>
            <button className="btn btn-primary btn-sm" onClick={openNew}>
              <i className="bi bi-person-plus me-1"></i> Add Employee
            </button>
          </div>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="d-flex flex-wrap gap-2">
              <select
                className="form-select form-select-sm"
                style={{ width: 170 }}
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                className="form-select form-select-sm"
                style={{ width: 150 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="SUSPENDED">Suspended</option>
                <option value="TERMINATED">Terminated</option>
              </select>
            </div>
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 280 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, name, phone, title..."
            />
          </div>

          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Code</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Job Title</th>
                  <th>Type</th>
                  <th className="text-end">Base Salary</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="text-center text-muted py-5">
                      Loading employees...
                    </td>
                  </tr>
                ) : employees.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center text-muted py-5">
                      No employees found.
                    </td>
                  </tr>
                ) : (
                  employees.map((emp) => (
                    <tr key={emp.id}>
                      <td className="fw-semibold">{emp.employeeCode}</td>
                      <td>
                        <Link href={`/hr/employees/${emp.id}`} className="fw-semibold text-decoration-none">
                          {emp.fullName}
                        </Link>
                        <div className="small text-muted">
                          {emp.phone}
                          {emp.user ? ` · @${emp.user.username}` : ''}
                        </div>
                      </td>
                      <td>{emp.department?.name || '-'}</td>
                      <td>{emp.jobTitle}</td>
                      <td>
                        <span className="badge bg-light text-dark border">{emp.employmentType}</span>
                      </td>
                      <td className="text-end">ETB {emp.baseSalary.toLocaleString()}</td>
                      <td>
                        <span className={`badge ${statusBadge(emp.status)}`}>{emp.status}</span>
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <Link
                            className="btn btn-outline-primary"
                            href={`/hr/employees/${emp.id}`}
                            title="View profile"
                          >
                            <i className="bi bi-eye"></i>
                          </Link>
                          <Link
                            className="btn btn-outline-secondary"
                            href={`/hr/employees/${emp.id}/print`}
                            title="Print A4 file"
                          >
                            <i className="bi bi-printer"></i>
                          </Link>
                          <button
                            className="btn btn-outline-secondary"
                            onClick={() => openEdit(emp)}
                            title="Edit"
                          >
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button
                            className="btn btn-outline-danger"
                            onClick={() => void deleteEmployee(emp)}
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
          </div>
        </div>
      </div>

      {showModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-xl modal-dialog-scrollable">
            <div className="modal-content" style={{ maxHeight: '90vh' }}>
              <form
                onSubmit={saveEmployee}
                className="d-flex flex-column overflow-hidden"
                style={{ minHeight: 0, flex: '1 1 auto' }}
              >
                <div className="modal-header">
                  <h5 className="modal-title">
                    {editing ? `Edit ${editing.employeeCode} — ${editing.fullName}` : 'Register New Employee'}
                  </h5>
                  <button
                    type="button"
                    className="btn-close"
                    onClick={() => setShowModal(false)}
                    aria-label="Close"
                  ></button>
                </div>
                <div className="modal-body overflow-auto">
                  <h6 className="fw-bold text-primary border-bottom pb-2 mb-3">1. Personal &amp; Identity</h6>
                  <div className="row g-3 mb-4">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Full Name *</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Phone Number *</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Gender</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.gender}
                        onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      >
                        <option value="">Select...</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Date of Birth</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={form.dateOfBirth}
                        onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Emergency Contact</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.emergencyContact}
                        onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Emergency Phone</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.emergencyPhone}
                        onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Address</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.address}
                        onChange={(e) => setForm({ ...form, address: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">National / Kebele ID</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.nationalId}
                        onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">TIN Number</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.tinNumber}
                        onChange={(e) => setForm({ ...form, tinNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Pension / POESSA No.</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.pensionNumber}
                        onChange={(e) => setForm({ ...form, pensionNumber: e.target.value })}
                      />
                    </div>
                  </div>

                  <h6 className="fw-bold text-primary border-bottom pb-2 mb-3">2. Employment &amp; Schedule</h6>
                  <div className="row g-3 mb-4">
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Job Title *</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. Senior Mechanic"
                        value={form.jobTitle}
                        onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Department</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.departmentId}
                        onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                      >
                        <option value="">Unassigned</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Work Shift</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.shiftId}
                        onChange={(e) => setForm({ ...form, shiftId: e.target.value })}
                      >
                        <option value="">Default Shift</option>
                        {shifts.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">System Login Link</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.userId}
                        onChange={(e) => setForm({ ...form, userId: e.target.value })}
                      >
                        <option value="">No system account</option>
                        {availableUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            @{u.username} — {u.fullName} ({u.role})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Payroll Group</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.employeeGroup}
                        onChange={(e) => setForm({ ...form, employeeGroup: e.target.value })}
                      >
                        <option value="WORKSHOP">Workshop</option>
                        <option value="OFFICE">Office / Admin</option>
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Employment Type</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.employmentType}
                        onChange={(e) => setForm({ ...form, employmentType: e.target.value })}
                      >
                        <option value="PERMANENT">Permanent</option>
                        <option value="CONTRACT">Contract</option>
                        <option value="DAILY_WORKER">Daily Worker</option>
                        <option value="INTERN">Intern / Apprentice</option>
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Status</label>
                      <select
                        className="form-select form-select-sm"
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                      >
                        <option value="ACTIVE">Active</option>
                        <option value="ON_LEAVE">On Leave</option>
                        <option value="SUSPENDED">Suspended</option>
                        <option value="TERMINATED">Terminated</option>
                      </select>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Hire Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={form.hireDate}
                        onChange={(e) => setForm({ ...form, hireDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Probation End</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={form.probationEndDate}
                        onChange={(e) => setForm({ ...form, probationEndDate: e.target.value })}
                      />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold">Contract End</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={form.contractEndDate}
                        onChange={(e) => setForm({ ...form, contractEndDate: e.target.value })}
                      />
                    </div>
                  </div>

                  <h6 className="fw-bold text-primary border-bottom pb-2 mb-3">3. Compensation &amp; Banking</h6>
                  <div className="row g-3 mb-3">
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Basic Salary (ETB)</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.baseSalary}
                        onValueChange={(val) => setForm({ ...form, baseSalary: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Taxable Transport</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.transportAllowance}
                        onValueChange={(val) => setForm({ ...form, transportAllowance: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Telephone Allow.</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.telephoneAllowance}
                        onValueChange={(val) => setForm({ ...form, telephoneAllowance: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Housing Allow.</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.housingAllowance}
                        onValueChange={(val) => setForm({ ...form, housingAllowance: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Other Taxable Allow.</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.otherAllowance}
                        onValueChange={(val) => setForm({ ...form, otherAllowance: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Non-Taxable Transport</label>
                      <NumberInput
                        min={0}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.nonTaxableTransportAllowance}
                        onValueChange={(val) =>
                          setForm({ ...form, nonTaxableTransportAllowance: Math.max(0, val) })
                        }
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Commission (% Optional)</label>
                      <NumberInput
                        min={0}
                        max={100}
                        step="0.5"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.commissionRate}
                        onValueChange={(val) =>
                          setForm({ ...form, commissionRate: Math.min(100, Math.max(0, val)) })
                        }
                      />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Bank Name</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. CBE / Awash"
                        value={form.bankName}
                        onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Bank Account No.</label>
                      <input
                        className="form-control form-control-sm"
                        value={form.bankAccount}
                        onChange={(e) => setForm({ ...form, bankAccount: e.target.value })}
                      />
                    </div>
                    <div className="col-md-5 d-flex align-items-end gap-4 pb-1">
                      <div className="form-check">
                        <input
                          id="taxExempt"
                          type="checkbox"
                          className="form-check-input"
                          checked={form.taxExempt}
                          onChange={(e) => setForm({ ...form, taxExempt: e.target.checked })}
                        />
                        <label htmlFor="taxExempt" className="form-check-label small">
                          Income Tax Exempt
                        </label>
                      </div>
                      <div className="form-check">
                        <input
                          id="pensionExempt"
                          type="checkbox"
                          className="form-check-input"
                          checked={form.pensionExempt}
                          onChange={(e) => setForm({ ...form, pensionExempt: e.target.checked })}
                        />
                        <label htmlFor="pensionExempt" className="form-check-label small">
                          Pension Exempt
                        </label>
                      </div>
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold">Notes</label>
                      <textarea
                        className="form-control form-control-sm"
                        rows={2}
                        value={form.notes}
                        onChange={(e) => setForm({ ...form, notes: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : editing ? 'Save Changes' : 'Register Employee'}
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
