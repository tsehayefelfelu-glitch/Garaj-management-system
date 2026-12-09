import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface SalaryAdvance {
  id: string;
  advanceNumber: string;
  employeeId: string;
  amount: number;
  installments: number;
  monthlyDeduction: number;
  remainingBalance: number;
  issueDate: string;
  reason?: string | null;
  status: string;
  approvedBy?: string | null;
  employee: { id: string; employeeCode: string; fullName: string; baseSalary: number };
}

export default function FinanceAdvancesPage() {
  const { toast } = useToast();
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; fullName: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    amount: 0,
    installments: 1,
    issueDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [advRes, empRes] = await Promise.all([
        axios.get('/api/hr/advances', { params: { status: statusFilter, search: search || undefined } }),
        axios.get('/api/hr/employees', { params: { status: 'ACTIVE' } }),
      ]);
      setAdvances(advRes.data || []);
      setEmployees(empRes.data || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load salary advances');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 200);
    return () => window.clearTimeout(timer);
  }, [statusFilter, search]);

  const openNew = () => {
    setForm({
      employeeId: employees[0]?.id || '',
      amount: 0,
      installments: 1,
      issueDate: new Date().toISOString().slice(0, 10),
      reason: '',
    });
    setShowModal(true);
  };

  const saveAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await axios.post('/api/hr/advances', form);
      toast.success(`Advance ${data.advanceNumber} issued`);
      setShowModal(false);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to issue salary advance');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (adv: SalaryAdvance, status: 'SETTLED' | 'CANCELLED') => {
    try {
      await axios.put(`/api/hr/advances/${adv.id}`, { status });
      toast.success(`${adv.advanceNumber} marked ${status.toLowerCase()}`);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to update salary advance');
    }
  };

  const deleteAdvance = async (adv: SalaryAdvance) => {
    const ok = await confirmModal(`Delete ${adv.advanceNumber}?`, 'Delete Salary Advance', 'error', 'Delete', 'Cancel');
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/advances/${adv.id}`);
      toast.success(`${adv.advanceNumber} deleted`);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete salary advance');
    }
  };

  const monthlyPreview = form.installments > 0 ? form.amount / form.installments : form.amount;

  return (
    <>
      <Head>
        <title>Salary Advances &amp; Loans | Finance</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Salary Advances &amp; Staff Loans</h4>
            <p className="text-muted small mb-0">
              Issue staff salary advances and deduct installments automatically on monthly payroll.
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={openNew}>
            <i className="bi bi-plus-circle me-1"></i> Issue Advance / Loan
          </button>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div className="btn-group btn-group-sm">
              {['ALL', 'ACTIVE', 'SETTLED', 'CANCELLED'].map((st) => (
                <button
                  type="button"
                  key={st}
                  className={`btn ${statusFilter === st ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'ALL' ? 'All' : st[0] + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 260 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search advance #, employee..."
            />
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Advance #</th>
                  <th>Employee</th>
                  <th>Date</th>
                  <th className="text-end">Amount</th>
                  <th className="text-end">Installments</th>
                  <th className="text-end">Monthly Ded.</th>
                  <th className="text-end">Remaining</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center text-muted py-5">
                      Loading salary advances...
                    </td>
                  </tr>
                ) : advances.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center text-muted py-5">
                      No salary advances found.
                    </td>
                  </tr>
                ) : (
                  advances.map((adv) => (
                    <tr key={adv.id}>
                      <td className="fw-semibold">{adv.advanceNumber}</td>
                      <td>
                        {adv.employee.fullName}
                        <div className="small text-muted">{adv.employee.employeeCode}</div>
                      </td>
                      <td className="small">{new Date(adv.issueDate).toLocaleDateString()}</td>
                      <td className="text-end">ETB {adv.amount.toLocaleString()}</td>
                      <td className="text-end">{adv.installments} mo</td>
                      <td className="text-end">ETB {adv.monthlyDeduction.toLocaleString()}</td>
                      <td className="text-end fw-semibold">ETB {adv.remainingBalance.toLocaleString()}</td>
                      <td>
                        <span
                          className={`badge ${
                            adv.status === 'ACTIVE'
                              ? 'bg-warning text-dark'
                              : adv.status === 'SETTLED'
                                ? 'bg-success'
                                : 'bg-secondary'
                          }`}
                        >
                          {adv.status}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          {adv.status === 'ACTIVE' && (
                            <>
                              <button
                                className="btn btn-outline-success"
                                title="Mark Settled"
                                onClick={() => void updateStatus(adv, 'SETTLED')}
                              >
                                <i className="bi bi-check2"></i>
                              </button>
                              <button
                                className="btn btn-outline-secondary"
                                title="Cancel"
                                onClick={() => void updateStatus(adv, 'CANCELLED')}
                              >
                                <i className="bi bi-x"></i>
                              </button>
                            </>
                          )}
                          <button
                            className="btn btn-outline-danger"
                            title="Delete"
                            onClick={() => void deleteAdvance(adv)}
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
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveAdvance}>
                <div className="modal-header">
                  <h5 className="modal-title">Issue Salary Advance / Loan</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Employee *</label>
                    <select
                      className="form-select form-select-sm"
                      value={form.employeeId}
                      onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                      required
                    >
                      <option value="">Select employee...</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.employeeCode} — {emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Amount (ETB) *</label>
                      <NumberInput
                        min={1}
                        step="0.01"
                        allowDecimal
                        className="form-control form-control-sm"
                        value={form.amount}
                        onValueChange={(val) => setForm({ ...form, amount: Math.max(0, val) })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Installments (Months)</label>
                      <NumberInput
                        min={1}
                        max={36}
                        fallbackValue={1}
                        className="form-control form-control-sm"
                        value={form.installments}
                        onValueChange={(val) =>
                          setForm({ ...form, installments: Math.min(36, Math.max(1, val)) })
                        }
                      />
                    </div>
                  </div>
                  <div className="small text-primary fw-semibold mb-3">
                    Monthly Payroll Deduction: ETB{' '}
                    {monthlyPreview.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Issue Date</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={form.issueDate}
                      onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Reason / Notes</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={form.reason}
                      onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || form.amount <= 0}>
                    {saving ? 'Issuing...' : 'Issue Advance'}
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
