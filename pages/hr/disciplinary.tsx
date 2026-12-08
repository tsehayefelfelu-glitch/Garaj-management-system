import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';

interface DisciplinaryRecord {
  id: string;
  employeeId: string;
  recordType: string;
  severity?: string | null;
  incidentDate: string;
  title: string;
  description?: string | null;
  actionTaken?: string | null;
  recordedBy?: string | null;
  employee: { id: string; employeeCode: string; fullName: string };
}

interface EmployeeDocument {
  id: string;
  employeeId: string;
  title: string;
  docType: string;
  referenceNumber?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  notes?: string | null;
  employee: { id: string; employeeCode: string; fullName: string };
}

export default function HrDisciplinaryAndDocsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'disciplinary' | 'documents'>('disciplinary');
  const [records, setRecords] = useState<DisciplinaryRecord[]>([]);
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; employeeCode: string; fullName: string }>>([]);
  const [recordFilter, setRecordFilter] = useState('ALL');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [showDiscModal, setShowDiscModal] = useState(false);
  const [discForm, setDiscForm] = useState({
    employeeId: '',
    recordType: 'WARNING',
    severity: 'VERBAL',
    incidentDate: new Date().toISOString().slice(0, 10),
    title: '',
    description: '',
    actionTaken: '',
  });

  const [showDocModal, setShowDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    employeeId: '',
    title: '',
    docType: 'CONTRACT',
    referenceNumber: '',
    issueDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    notes: '',
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [recRes, docRes, empRes] = await Promise.all([
        axios.get('/api/hr/disciplinary', {
          params: { recordType: recordFilter, search: search || undefined },
        }),
        axios.get('/api/hr/documents', {
          params: { expiring: expiringOnly ? 'true' : undefined },
        }),
        axios.get('/api/hr/employees'),
      ]);
      setRecords(recRes.data || []);
      setDocs(docRes.data || []);
      setEmployees(empRes.data || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load HR records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => void loadAll(), 200);
    return () => window.clearTimeout(timer);
  }, [recordFilter, expiringOnly, search]);

  const openNewDisc = () => {
    setDiscForm({
      employeeId: employees[0]?.id || '',
      recordType: 'WARNING',
      severity: 'VERBAL',
      incidentDate: new Date().toISOString().slice(0, 10),
      title: '',
      description: '',
      actionTaken: '',
    });
    setShowDiscModal(true);
  };

  const saveDisciplinary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axios.post('/api/hr/disciplinary', discForm);
      toast.success('HR log entry recorded');
      setShowDiscModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save record');
    } finally {
      setSaving(false);
    }
  };

  const deleteDisciplinary = async (rec: DisciplinaryRecord) => {
    const ok = await confirmModal(`Delete "${rec.title}"?`, 'Delete Record', 'error', 'Delete', 'Cancel');
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/disciplinary/${rec.id}`);
      toast.success('Record deleted');
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete record');
    }
  };

  const openNewDoc = () => {
    setDocForm({
      employeeId: employees[0]?.id || '',
      title: '',
      docType: 'CONTRACT',
      referenceNumber: '',
      issueDate: new Date().toISOString().slice(0, 10),
      expiryDate: '',
      notes: '',
    });
    setShowDocModal(true);
  };

  const saveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axios.post('/api/hr/documents', docForm);
      toast.success('Document added');
      setShowDocModal(false);
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save document');
    } finally {
      setSaving(false);
    }
  };

  const deleteDoc = async (doc: EmployeeDocument) => {
    const ok = await confirmModal(`Delete document "${doc.title}"?`, 'Delete Document', 'error', 'Delete', 'Cancel');
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/documents/${doc.id}`);
      toast.success('Document deleted');
      await loadAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete document');
    }
  };

  const isExpiringSoon = (expiryDate?: string | null) => {
    if (!expiryDate) return false;
    return new Date(expiryDate).getTime() <= Date.now() + 30 * 24 * 60 * 60 * 1000;
  };

  return (
    <>
      <Head>
        <title>Documents &amp; Disciplinary | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Documents &amp; Disciplinary Log</h4>
            <p className="text-muted small mb-0">
              Track warnings, commendations, performance evaluations, contracts, licenses, and expiry alerts.
            </p>
          </div>
          {tab === 'disciplinary' ? (
            <button className="btn btn-primary btn-sm" onClick={openNewDisc}>
              <i className="bi bi-plus-circle me-1"></i> Record Disciplinary / Review
            </button>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={openNewDoc}>
              <i className="bi bi-file-earmark-plus me-1"></i> Add Staff Document
            </button>
          )}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <ul className="nav nav-tabs card-header-tabs">
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'disciplinary' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('disciplinary')}
                >
                  Disciplinary &amp; Performance ({records.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link ${tab === 'documents' ? 'active fw-semibold' : ''}`}
                  onClick={() => setTab('documents')}
                >
                  Documents &amp; Licenses ({docs.length})
                </button>
              </li>
            </ul>

            {tab === 'disciplinary' ? (
              <div className="d-flex flex-wrap gap-2">
                <div className="btn-group btn-group-sm">
                  {['ALL', 'WARNING', 'COMMENDATION', 'EVALUATION'].map((rt) => (
                    <button
                      type="button"
                      key={rt}
                      className={`btn ${recordFilter === rt ? 'btn-primary' : 'btn-outline-primary'}`}
                      onClick={() => setRecordFilter(rt)}
                    >
                      {rt === 'ALL' ? 'All' : rt[0] + rt.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
                <input
                  className="form-control form-control-sm"
                  style={{ maxWidth: 220 }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee or title..."
                />
              </div>
            ) : (
              <div className="form-check form-switch mb-0">
                <input
                  id="expiringOnly"
                  type="checkbox"
                  className="form-check-input"
                  checked={expiringOnly}
                  onChange={(e) => setExpiringOnly(e.target.checked)}
                />
                <label htmlFor="expiringOnly" className="form-check-label small fw-semibold">
                  Expiring within 30 days only
                </label>
              </div>
            )}
          </div>

          <div className="table-responsive">
            {tab === 'disciplinary' ? (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Date</th>
                    <th>Employee</th>
                    <th>Type</th>
                    <th>Severity</th>
                    <th>Title &amp; Notes</th>
                    <th>Action Taken</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        Loading records...
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        No disciplinary or performance records found.
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => (
                      <tr key={rec.id}>
                        <td className="small">{new Date(rec.incidentDate).toLocaleDateString()}</td>
                        <td>
                          {rec.employee.fullName}
                          <div className="small text-muted">{rec.employee.employeeCode}</div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              rec.recordType === 'WARNING'
                                ? 'bg-danger'
                                : rec.recordType === 'COMMENDATION'
                                  ? 'bg-success'
                                  : 'bg-info text-dark'
                            }`}
                          >
                            {rec.recordType}
                          </span>
                        </td>
                        <td className="small">{rec.severity || '-'}</td>
                        <td>
                          <div className="fw-semibold">{rec.title}</div>
                          {rec.description && <div className="small text-muted">{rec.description}</div>}
                        </td>
                        <td className="small">{rec.actionTaken || '-'}</td>
                        <td className="text-end">
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => void deleteDisciplinary(rec)}
                            title="Delete"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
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
                    <th>Employee</th>
                    <th>Type</th>
                    <th>Document Title</th>
                    <th>Reference #</th>
                    <th>Issue Date</th>
                    <th>Expiry Date</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        Loading documents...
                      </td>
                    </tr>
                  ) : docs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center text-muted py-5">
                        No documents recorded yet.
                      </td>
                    </tr>
                  ) : (
                    docs.map((doc) => (
                      <tr key={doc.id} className={isExpiringSoon(doc.expiryDate) ? 'table-warning' : ''}>
                        <td>
                          {doc.employee.fullName}
                          <div className="small text-muted">{doc.employee.employeeCode}</div>
                        </td>
                        <td>
                          <span className="badge bg-light text-dark border">{doc.docType}</span>
                        </td>
                        <td>
                          <div className="fw-semibold">{doc.title}</div>
                          {doc.notes && <div className="small text-muted">{doc.notes}</div>}
                        </td>
                        <td className="small">{doc.referenceNumber || '-'}</td>
                        <td className="small">
                          {doc.issueDate ? new Date(doc.issueDate).toLocaleDateString() : '-'}
                        </td>
                        <td className={`small ${isExpiringSoon(doc.expiryDate) ? 'text-danger fw-bold' : ''}`}>
                          {doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString() : 'No expiry'}
                        </td>
                        <td className="text-end">
                          <button
                            className="btn btn-sm btn-outline-danger"
                            onClick={() => void deleteDoc(doc)}
                            title="Delete"
                          >
                            <i className="bi bi-trash"></i>
                          </button>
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

      {showDiscModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveDisciplinary}>
                <div className="modal-header">
                  <h5 className="modal-title">Record Disciplinary / Performance Entry</h5>
                  <button type="button" className="btn-close" onClick={() => setShowDiscModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Employee *</label>
                    <select
                      className="form-select form-select-sm"
                      value={discForm.employeeId}
                      onChange={(e) => setDiscForm({ ...discForm, employeeId: e.target.value })}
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
                      <label className="form-label small fw-semibold">Record Type</label>
                      <select
                        className="form-select form-select-sm"
                        value={discForm.recordType}
                        onChange={(e) => setDiscForm({ ...discForm, recordType: e.target.value })}
                      >
                        <option value="WARNING">Warning</option>
                        <option value="COMMENDATION">Commendation</option>
                        <option value="EVALUATION">Evaluation</option>
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Severity / Level</label>
                      <select
                        className="form-select form-select-sm"
                        value={discForm.severity}
                        onChange={(e) => setDiscForm({ ...discForm, severity: e.target.value })}
                      >
                        <option value="VERBAL">Verbal</option>
                        <option value="WRITTEN">Written</option>
                        <option value="FINAL_WARNING">Final Warning</option>
                        <option value="POSITIVE">Positive / Award</option>
                        <option value="REVIEW">Annual / Probation Review</option>
                      </select>
                    </div>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-5">
                      <label className="form-label small fw-semibold">Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={discForm.incidentDate}
                        onChange={(e) => setDiscForm({ ...discForm, incidentDate: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-7">
                      <label className="form-label small fw-semibold">Title *</label>
                      <input
                        className="form-control form-control-sm"
                        value={discForm.title}
                        onChange={(e) => setDiscForm({ ...discForm, title: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Description</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={discForm.description}
                      onChange={(e) => setDiscForm({ ...discForm, description: e.target.value })}
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Action Taken</label>
                    <input
                      className="form-control form-control-sm"
                      value={discForm.actionTaken}
                      onChange={(e) => setDiscForm({ ...discForm, actionTaken: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowDiscModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Entry'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {showDocModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content">
              <form onSubmit={saveDoc}>
                <div className="modal-header">
                  <h5 className="modal-title">Add Staff Document</h5>
                  <button type="button" className="btn-close" onClick={() => setShowDocModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Employee *</label>
                    <select
                      className="form-select form-select-sm"
                      value={docForm.employeeId}
                      onChange={(e) => setDocForm({ ...docForm, employeeId: e.target.value })}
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
                    <div className="col-5">
                      <label className="form-label small fw-semibold">Document Type</label>
                      <select
                        className="form-select form-select-sm"
                        value={docForm.docType}
                        onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })}
                      >
                        <option value="CONTRACT">Contract</option>
                        <option value="LICENSE">Driving / Trade License</option>
                        <option value="ID_CARD">National / Kebele ID</option>
                        <option value="CERTIFICATE">Certificate</option>
                        <option value="MEDICAL">Medical Clearance</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div className="col-7">
                      <label className="form-label small fw-semibold">Document Title *</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="e.g. 1-Year Employment Contract"
                        value={docForm.title}
                        onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Reference #</label>
                      <input
                        className="form-control form-control-sm"
                        value={docForm.referenceNumber}
                        onChange={(e) => setDocForm({ ...docForm, referenceNumber: e.target.value })}
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Issue Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={docForm.issueDate}
                        onChange={(e) => setDocForm({ ...docForm, issueDate: e.target.value })}
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Expiry Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={docForm.expiryDate}
                        onChange={(e) => setDocForm({ ...docForm, expiryDate: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Notes</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={docForm.notes}
                      onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowDocModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Document'}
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
