import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface LeaveType {
  id: string;
  name: string;
  daysPerYear: number;
  isPaid: boolean;
  description?: string | null;
  _count?: { requests: number };
}

interface LeaveRequest {
  id: string;
  requestNumber: string;
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason?: string | null;
  status: string;
  approvedBy?: string | null;
  rejectionReason?: string | null;
  employee: { id: string; employeeCode: string; fullName: string; department?: { name: string } | null };
  leaveType: LeaveType;
}

export default function HrLeavePage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'requests' | 'types'>('requests');
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; fullName: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showReqModal, setShowReqModal] = useState(false);
  const [reqForm, setReqForm] = useState({
    employeeId: '',
    leaveTypeId: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editingType, setEditingType] = useState<LeaveType | null>(null);
  const [typeForm, setTypeForm] = useState({ name: '', daysPerYear: 16, isPaid: true, description: '' });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [reqRes, typeRes, empRes] = await Promise.all([
        axios.get('/api/hr/leave', { params: { status: statusFilter, search: search || undefined } }),
        axios.get('/api/hr/leave-types'),
        axios.get('/api/hr/employees', { params: { status: 'ACTIVE' } }),
      ]);
      setRequests(reqRes.data || []);
      setLeaveTypes(typeRes.data || []);
      setEmployees(empRes.data || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load leave management');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAll(), 200);
    return () => window.clearTimeout(timer);
  }, [statusFilter, search]);

  const previewDays = useMemo(() => {
    if (!reqForm.startDate || !reqForm.endDate) return 0;
    const s = new Date(`${reqForm.startDate}T00:00:00Z`);
    const e = new Date(`${reqForm.endDate}T00:00:00Z`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
    return Math.floor((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000)) + 1;
  }, [reqForm.startDate, reqForm.endDate]);

  const openNewReq = () => {
    setReqForm({
      employeeId: employees[0]?.id || '',
      leaveTypeId: leaveTypes[0]?.id || '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      reason: '',
    });
    setShowReqModal(true);
  };

  const saveLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await axios.post('/api/hr/leave', reqForm);
      toast.success(`Leave request ${data.requestNumber} submitted`);
      setShowReqModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to submit leave request');
    } finally {
      setSaving(false);
    }
  };

  const updateLeaveStatus = async (reqRow: LeaveRequest, status: 'APPROVED' | 'REJECTED' | 'CANCELLED') => {
    try {
      await axios.put(`/api/hr/leave/${reqRow.id}`, { status });
      toast.success(`${reqRow.requestNumber} ${status.toLowerCase()}`);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to update leave request');
    }
  };

  const deleteLeaveRequest = async (reqRow: LeaveRequest) => {
    const ok = await confirmModal(
      `Delete leave request ${reqRow.requestNumber}?`,
      'Delete Leave Request',
      'error',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/leave/${reqRow.id}`);
      toast.success(`${reqRow.requestNumber} deleted`);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete leave request');
    }
  };

  const seedDefaultTypes = async () => {
    try {
      const { data } = await axios.post('/api/hr/leave-types', { seedDefaults: true });
      toast.success(data.message);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load default leave types');
    }
  };

  const openNewType = () => {
    setEditingType(null);
    setTypeForm({ name: '', daysPerYear: 16, isPaid: true, description: '' });
    setShowTypeModal(true);
  };

  const openEditType = (lt: LeaveType) => {
    setEditingType(lt);
    setTypeForm({
      name: lt.name,
      daysPerYear: lt.daysPerYear,
      isPaid: lt.isPaid,
      description: lt.description || '',
    });
    setShowTypeModal(true);
  };

  const saveLeaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingType) {
        await axios.put(`/api/hr/leave-types/${editingType.id}`, typeForm);
        toast.success(`Leave type "${typeForm.name}" updated`);
      } else {
        await axios.post('/api/hr/leave-types', typeForm);
        toast.success(`Leave type "${typeForm.name}" created`);
      }
      setShowTypeModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save leave type');
    } finally {
      setSaving(false);
    }
  };

  const deleteLeaveType = async (lt: LeaveType) => {
    const ok = await confirmModal(`Delete leave type "${lt.name}"?`, 'Delete Leave Type', 'error', 'Delete', 'Cancel');
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/leave-types/${lt.id}`);
      toast.success(`Leave type "${lt.name}" deleted`);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete leave type');
    }
  };

  return (
    <>
      <Head>
        <title>Leave Management | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Leave Management</h4>
            <p className="text-muted small mb-0">
              Manage staff leave requests, annual entitlements, approvals, and attendance sync.
            </p>
          </div>
          {tab === 'requests' ? (
            <button className="btn btn-primary btn-sm" onClick={openNewReq}>
              <i className="bi bi-plus-circle me-1"></i> Request Leave
            </button>
          ) : (
            <div className="d-flex gap-2">
              <button className="btn btn-outline-secondary btn-sm" onClick={() => void seedDefaultTypes()}>
                <i className="bi bi-lightning me-1"></i> Load Standard Leave Types
              </button>
              <button className="btn btn-primary btn-sm" onClick={openNewType}>
                <i className="bi bi-plus-circle me-1"></i> New Leave Type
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
                  className={`nav-link ${tab === 'requests' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('requests')}
                >
                  Leave Requests ({requests.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'types' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('types')}
                >
                  Leave Types &amp; Allowances ({leaveTypes.length})
                </button>
              </li>
            </ul>

            {tab === 'requests' && (
              <div className="d-flex flex-wrap gap-2">
                <div className="btn-group btn-group-sm">
                  {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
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
                  style={{ maxWidth: 220 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search leave..."
                />
              </div>
            )}
          </div>

          <div className="table-responsive">
            {tab === 'requests' ? (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Request #</th>
                    <th>Employee</th>
                    <th>Leave Type</th>
                    <th>Dates</th>
                    <th className="text-end">Days</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center text-muted py-5">
                        Loading leave requests...
                      </td>
                    </tr>
                  ) : requests.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center text-muted py-5">
                        No leave requests found.
                      </td>
                    </tr>
                  ) : (
                    requests.map((r) => (
                      <tr key={r.id}>
                        <td className="fw-semibold">{r.requestNumber}</td>
                        <td>
                          {r.employee.fullName}
                          <div className="small text-muted">{r.employee.employeeCode}</div>
                        </td>
                        <td>
                          {r.leaveType.name}{' '}
                          <span className="badge bg-light text-dark border">
                            {r.leaveType.isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                        </td>
                        <td className="small">
                          {new Date(r.startDate).toLocaleDateString()} –{' '}
                          {new Date(r.endDate).toLocaleDateString()}
                        </td>
                        <td className="text-end fw-semibold">{r.totalDays}</td>
                        <td className="small text-muted">{r.reason || '-'}</td>
                        <td>
                          <span
                            className={`badge ${
                              r.status === 'APPROVED'
                                ? 'bg-success'
                                : r.status === 'REJECTED'
                                  ? 'bg-danger'
                                  : r.status === 'CANCELLED'
                                    ? 'bg-secondary'
                                    : 'bg-warning text-dark'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            {r.status === 'PENDING' && (
                              <>
                                <button
                                  className="btn btn-outline-success"
                                  title="Approve"
                                  onClick={() => void updateLeaveStatus(r, 'APPROVED')}
                                >
                                  <i className="bi bi-check2"></i>
                                </button>
                                <button
                                  className="btn btn-outline-warning"
                                  title="Reject"
                                  onClick={() => void updateLeaveStatus(r, 'REJECTED')}
                                >
                                  <i className="bi bi-x"></i>
                                </button>
                              </>
                            )}
                            {r.status === 'APPROVED' && (
                              <button
                                className="btn btn-outline-secondary"
                                title="Cancel Leave"
                                onClick={() => void updateLeaveStatus(r, 'CANCELLED')}
                              >
                                <i className="bi bi-arrow-counterclockwise"></i>
                              </button>
                            )}
                            <button
                              className="btn btn-outline-danger"
                              title="Delete"
                              onClick={() => void deleteLeaveRequest(r)}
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
                    <th>Leave Type</th>
                    <th className="text-end">Days / Year</th>
                    <th>Pay Policy</th>
                    <th>Description</th>
                    <th className="text-end">Requests</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leaveTypes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-muted py-5">
                        No leave types yet. Click &ldquo;Load Standard Leave Types&rdquo; to begin.
                      </td>
                    </tr>
                  ) : (
                    leaveTypes.map((lt) => (
                      <tr key={lt.id}>
                        <td className="fw-semibold">{lt.name}</td>
                        <td className="text-end">{lt.daysPerYear}</td>
                        <td>
                          <span className={`badge ${lt.isPaid ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'}`}>
                            {lt.isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                        </td>
                        <td className="small text-muted">{lt.description || '-'}</td>
                        <td className="text-end">{lt._count?.requests ?? 0}</td>
                        <td className="text-end">
                          <div className="btn-group btn-group-sm">
                            <button className="btn btn-outline-secondary" onClick={() => openEditType(lt)}>
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button className="btn btn-outline-danger" onClick={() => void deleteLeaveType(lt)}>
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

      {showReqModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveLeaveRequest}>
                <div className="modal-header">
                  <h5 className="modal-title">New Leave Request</h5>
                  <button type="button" className="btn-close" onClick={() => setShowReqModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Employee *</label>
                    <select
                      className="form-select form-select-sm"
                      value={reqForm.employeeId}
                      onChange={(e) => setReqForm({ ...reqForm, employeeId: e.target.value })}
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
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Leave Type *</label>
                    <select
                      className="form-select form-select-sm"
                      value={reqForm.leaveTypeId}
                      onChange={(e) => setReqForm({ ...reqForm, leaveTypeId: e.target.value })}
                      required
                    >
                      <option value="">Select leave type...</option>
                      {leaveTypes.map((lt) => (
                        <option key={lt.id} value={lt.id}>
                          {lt.name} ({lt.daysPerYear}d/yr · {lt.isPaid ? 'Paid' : 'Unpaid'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Start Date *</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={reqForm.startDate}
                        onChange={(e) => setReqForm({ ...reqForm, startDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">End Date *</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={reqForm.endDate}
                        onChange={(e) => setReqForm({ ...reqForm, endDate: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="small text-primary fw-semibold mb-3">
                    Total Leave Days: {previewDays} day(s)
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Reason</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={reqForm.reason}
                      onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReqModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving || previewDays <= 0}>
                    {saving ? 'Submitting...' : 'Submit Request'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showTypeModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveLeaveType}>
                <div className="modal-header">
                  <h5 className="modal-title">{editingType ? `Edit ${editingType.name}` : 'New Leave Type'}</h5>
                  <button type="button" className="btn-close" onClick={() => setShowTypeModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Name *</label>
                    <input
                      className="form-control form-control-sm"
                      value={typeForm.name}
                      onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="row g-3 mb-3 align-items-end">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Days / Year</label>
                      <NumberInput
                        min={0}
                        fallbackValue={16}
                        className="form-control form-control-sm"
                        value={typeForm.daysPerYear}
                        onValueChange={(val) => setTypeForm({ ...typeForm, daysPerYear: Math.max(0, val) })}
                      />
                    </div>
                    <div className="col-6 pb-1">
                      <div className="form-check">
                        <input
                          id="leaveIsPaid"
                          type="checkbox"
                          className="form-check-input"
                          checked={typeForm.isPaid}
                          onChange={(e) => setTypeForm({ ...typeForm, isPaid: e.target.checked })}
                        />
                        <label htmlFor="leaveIsPaid" className="form-check-label small fw-semibold">
                          Paid Leave
                        </label>
                      </div>
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={typeForm.description}
                      onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowTypeModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Leave Type'}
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
