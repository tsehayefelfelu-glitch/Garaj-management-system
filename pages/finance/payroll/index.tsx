import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';

interface PayrollRun {
  id: string;
  payrollNumber: string;
  periodLabel?: string | null;
  month: number;
  year: number;
  status: string;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerPension: number;
  generatedBy?: string | null;
  paidAt?: string | null;
  _count?: { items: number };
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function FinancePayrollListPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [periodLabel, setPeriodLabel] = useState('');
  const [preparedByName, setPreparedByName] = useState('');
  const [approvedByName, setApprovedByName] = useState('');
  const [notes, setNotes] = useState('');
  const [generating, setGenerating] = useState(false);

  const loadRuns = async () => {
    setLoading(true);
    try {
      const { data } = await axios.get('/api/hr/payroll');
      setRuns(data || []);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load payroll runs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRuns();
  }, []);

  const generatePayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const { data } = await axios.post('/api/hr/payroll', {
        month,
        year,
        periodLabel,
        preparedByName,
        approvedByName,
        notes,
      });
      toast.success(`Generated ${data.payrollNumber}`);
      setShowModal(false);
      await router.push(`/finance/payroll/${data.id}`);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to generate payroll');
    } finally {
      setGenerating(false);
    }
  };

  const deleteRun = async (run: PayrollRun) => {
    const ok = await confirmModal(
      `Delete payroll run ${run.payrollNumber}?`,
      'Delete Payroll Run',
      'error',
      'Delete',
      'Cancel'
    );
    if (!ok) return;
    try {
      await axios.delete(`/api/hr/payroll/${run.id}`);
      toast.success(`${run.payrollNumber} deleted`);
      await loadRuns();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete payroll run');
    }
  };

  return (
    <>
      <Head>
        <title>Payroll | Finance</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Monthly Payroll</h4>
            <p className="text-muted small mb-0">
              Generate monthly payroll sheets with Ethiopian income tax, 7%/11% pension, overtime, and salary advance deductions.
            </p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
            <i className="bi bi-calculator me-1"></i> Generate Payroll
          </button>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Payroll #</th>
                  <th>Period</th>
                  <th className="text-end">Staff</th>
                  <th className="text-end">Total Earning</th>
                  <th className="text-end">Deductions</th>
                  <th className="text-end">Net Pay</th>
                  <th className="text-end">Company Pen. (11%)</th>
                  <th>Status</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center text-muted py-5">
                      Loading payroll runs...
                    </td>
                  </tr>
                ) : runs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center text-muted py-5">
                      No payroll runs generated yet. Click &ldquo;Generate Payroll&rdquo; to start.
                    </td>
                  </tr>
                ) : (
                  runs.map((run) => (
                    <tr key={run.id}>
                      <td className="fw-semibold">
                        <Link href={`/finance/payroll/${run.id}`} className="text-decoration-none">
                          {run.payrollNumber}
                        </Link>
                      </td>
                      <td>
                        {run.periodLabel || `${MONTH_NAMES[run.month - 1]} ${run.year}`}
                        {run.periodLabel && (
                          <div className="small text-muted">
                            {MONTH_NAMES[run.month - 1]} {run.year}
                          </div>
                        )}
                      </td>
                      <td className="text-end">{run._count?.items ?? 0}</td>
                      <td className="text-end">ETB {run.totalGross.toLocaleString()}</td>
                      <td className="text-end text-danger">ETB {run.totalDeductions.toLocaleString()}</td>
                      <td className="text-end fw-bold text-success">ETB {run.totalNet.toLocaleString()}</td>
                      <td className="text-end text-muted">ETB {run.totalEmployerPension.toLocaleString()}</td>
                      <td>
                        <span
                          className={`badge ${
                            run.status === 'PAID'
                              ? 'bg-success'
                              : run.status === 'APPROVED'
                                ? 'bg-primary'
                                : 'bg-warning text-dark'
                          }`}
                        >
                          {run.status}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="btn-group btn-group-sm">
                          <Link href={`/finance/payroll/${run.id}`} className="btn btn-outline-primary" title="Open Sheet">
                            <i className="bi bi-table"></i>
                          </Link>
                          <Link href={`/finance/payroll/${run.id}/print`} className="btn btn-outline-secondary" title="Print Payroll Sheet">
                            <i className="bi bi-printer"></i>
                          </Link>
                          {run.status !== 'PAID' && (
                            <button className="btn btn-outline-danger" title="Delete" onClick={() => void deleteRun(run)}>
                              <i className="bi bi-trash"></i>
                            </button>
                          )}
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
              <form onSubmit={generatePayroll}>
                <div className="modal-header">
                  <h5 className="modal-title">Generate Monthly Payroll</h5>
                  <button type="button" className="btn-close" onClick={() => setShowModal(false)}></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3 mb-3">
                    <div className="col-7">
                      <label className="form-label small fw-semibold">Month</label>
                      <select
                        className="form-select form-select-sm"
                        value={month}
                        onChange={(e) => setMonth(Number(e.target.value))}
                      >
                        {MONTH_NAMES.map((name, idx) => (
                          <option key={name} value={idx + 1}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-5">
                      <label className="form-label small fw-semibold">Year</label>
                      <input
                        type="number"
                        min={2020}
                        max={2100}
                        className="form-control form-control-sm"
                        value={year}
                        onChange={(e) => setYear(Number(e.target.value))}
                        required
                      />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Sheet Period Title (Ethiopian / Display)</label>
                    <input
                      className="form-control form-control-sm"
                      placeholder="e.g. NEHASE 2018 or MESKEREM 2019"
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                    />
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Prepared By</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Preparer name"
                        value={preparedByName}
                        onChange={(e) => setPreparedByName(e.target.value)}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Approved By</label>
                      <input
                        className="form-control form-control-sm"
                        placeholder="Approver name"
                        value={approvedByName}
                        onChange={(e) => setApprovedByName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Notes</label>
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={generating}>
                    {generating ? 'Generating...' : 'Generate Draft Payroll'}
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
