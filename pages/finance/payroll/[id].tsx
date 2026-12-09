import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface PayrollItemRow {
  id: string;
  employeeId: string;
  baseSalary: number;
  taxableTransport: number;
  telephoneAllowance: number;
  housingAllowance: number;
  otherTaxableAllowance: number;
  allowances: number;
  overtimePay: number;
  commissionPay: number;
  bonusPay: number;
  totalTaxable: number;
  nonTaxableTransport: number;
  grossPay: number;
  incomeTax: number;
  employeePension: number;
  employerPension: number;
  advanceDeduction: number;
  absenceDeduction: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  absentDays: number;
  overtimeHours: number;
  notes?: string | null;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    jobTitle: string;
    employeeGroup: string;
    department?: { name: string } | null;
  };
}

export default function FinancePayrollDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const { toast } = useToast();
  const [run, setRun] = useState<any>(null);
  const [items, setItems] = useState<PayrollItemRow[]>([]);
  const [periodLabel, setPeriodLabel] = useState('');
  const [preparedByName, setPreparedByName] = useState('');
  const [approvedByName, setApprovedByName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const syncState = (data: any) => {
    setRun(data);
    setItems(data.items || []);
    setPeriodLabel(data.periodLabel || '');
    setPreparedByName(data.preparedByName || '');
    setApprovedByName(data.approvedByName || '');
  };

  const loadRun = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await axios.get(`/api/hr/payroll/${id}`);
      syncState(data);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load payroll run');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRun();
  }, [id]);

  const updateLine = (index: number, patch: Partial<PayrollItemRow>) => {
    setItems((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const saveAdjustments = async () => {
    setSaving(true);
    try {
      const { data } = await axios.put(`/api/hr/payroll/${id}`, {
        periodLabel,
        preparedByName,
        approvedByName,
        items: items.map((it) => ({
          id: it.id,
          overtimePay: it.overtimePay,
          bonusPay: it.bonusPay,
          nonTaxableTransport: it.nonTaxableTransport,
          advanceDeduction: it.advanceDeduction,
          otherDeductions: it.otherDeductions,
          notes: it.notes,
        })),
      });
      syncState(data);
      toast.success('Payroll sheet recalculated and saved');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save payroll adjustments');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status: 'APPROVED' | 'PAID') => {
    if (status === 'PAID') {
      const ok = await confirmModal(
        `Mark ${run.payrollNumber} as PAID? This will lock the payroll and deduct active salary advance balances.`,
        'Confirm Payroll Payment',
        'warning',
        'Mark Paid',
        'Cancel'
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      const { data } = await axios.put(`/api/hr/payroll/${id}`, {
        status,
        periodLabel,
        preparedByName,
        approvedByName,
      });
      syncState(data);
      toast.success(`${run.payrollNumber} marked ${status}`);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to update payroll status');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center py-5 text-muted">Loading payroll sheet...</div>;
  if (!run) return <div className="alert alert-warning">Payroll run not found.</div>;

  const isDraft = run.status === 'DRAFT';

  return (
    <>
      <Head>
        <title>{run.payrollNumber} | Payroll Sheet</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
          <div>
            <div className="d-flex align-items-center gap-2">
              <h4 className="fw-bold mb-0">{run.payrollNumber}</h4>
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
            </div>
            <p className="text-muted small mb-0 mt-1">
              Total Earning: ETB {run.totalGross.toLocaleString()} · Deductions: ETB{' '}
              {run.totalDeductions.toLocaleString()} ·{' '}
              <strong>Net Pay: ETB {run.totalNet.toLocaleString()}</strong> · Company Pen. (11%): ETB{' '}
              {run.totalEmployerPension.toLocaleString()}
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Link href="/finance/payroll" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-arrow-left me-1"></i> Back
            </Link>
            <Link href={`/finance/payroll/${run.id}/print`} className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-printer me-1"></i> Print Payroll Sheet
            </Link>
            {isDraft && (
              <>
                <button className="btn btn-outline-primary btn-sm" disabled={saving} onClick={() => void saveAdjustments()}>
                  <i className="bi bi-save me-1"></i> Save Adjustments
                </button>
                <button className="btn btn-primary btn-sm" disabled={saving} onClick={() => void changeStatus('APPROVED')}>
                  <i className="bi bi-check2-circle me-1"></i> Approve Payroll
                </button>
              </>
            )}
            {run.status === 'APPROVED' && (
              <button className="btn btn-success btn-sm" disabled={saving} onClick={() => void changeStatus('PAID')}>
                <i className="bi bi-cash-coin me-1"></i> Mark Paid &amp; Settle Advances
              </button>
            )}
          </div>
        </div>

        <div className="card border-0 shadow-sm mb-3">
          <div className="card-body py-2">
            <div className="row g-2 align-items-end">
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Sheet Period Label</label>
                <input
                  className="form-control form-control-sm"
                  placeholder="e.g. NEHASE 2018"
                  disabled={!isDraft}
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Prepared By</label>
                <input
                  className="form-control form-control-sm"
                  disabled={!isDraft}
                  value={preparedByName}
                  onChange={(e) => setPreparedByName(e.target.value)}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold mb-1">Approved By</label>
                <input
                  className="form-control form-control-sm"
                  disabled={run.status === 'PAID'}
                  value={approvedByName}
                  onChange={(e) => setApprovedByName(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0 table-sm">
              <thead className="table-light">
                <tr>
                  <th>Employee</th>
                  <th>Group</th>
                  <th className="text-end">Basic</th>
                  <th className="text-end">Absent</th>
                  <th className="text-end" style={{ width: 95 }}>Overtime</th>
                  <th className="text-end">Tax. Allow</th>
                  <th className="text-end" style={{ width: 90 }}>Bonus</th>
                  <th className="text-end">Taxable [9]</th>
                  <th className="text-end" style={{ width: 95 }}>Non-Tax [10]</th>
                  <th className="text-end">Total Earn</th>
                  <th className="text-end">Tax</th>
                  <th className="text-end">Pen 7%</th>
                  <th className="text-end" style={{ width: 95 }}>Advance</th>
                  <th className="text-end">Net Pay</th>
                  <th className="text-end">Slip</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => {
                  const taxableAllow =
                    item.taxableTransport +
                    item.telephoneAllowance +
                    item.housingAllowance +
                    item.otherTaxableAllowance;
                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="fw-semibold">{item.employee.fullName}</div>
                        <div className="small text-muted">{item.employee.employeeCode}</div>
                      </td>
                      <td>
                        <span className="badge bg-light text-dark border">{item.employee.employeeGroup}</span>
                      </td>
                      <td className="text-end">{item.baseSalary.toLocaleString()}</td>
                      <td className="text-end text-danger">
                        {item.absenceDeduction > 0 ? `(${item.absenceDeduction.toLocaleString()})` : '-'}
                      </td>
                      <td>
                        <NumberInput
                          min={0}
                          step="0.01"
                          allowDecimal
                          disabled={!isDraft}
                          className="form-control form-control-sm text-end"
                          value={item.overtimePay}
                          onValueChange={(val) => updateLine(idx, { overtimePay: Math.max(0, val) })}
                        />
                      </td>
                      <td className="text-end">{taxableAllow.toLocaleString()}</td>
                      <td>
                        <NumberInput
                          min={0}
                          step="0.01"
                          allowDecimal
                          disabled={!isDraft}
                          className="form-control form-control-sm text-end"
                          value={item.bonusPay}
                          onValueChange={(val) => updateLine(idx, { bonusPay: Math.max(0, val) })}
                        />
                      </td>
                      <td className="text-end fw-semibold">{item.totalTaxable.toLocaleString()}</td>
                      <td>
                        <NumberInput
                          min={0}
                          step="0.01"
                          allowDecimal
                          disabled={!isDraft}
                          className="form-control form-control-sm text-end"
                          value={item.nonTaxableTransport}
                          onValueChange={(val) => updateLine(idx, { nonTaxableTransport: Math.max(0, val) })}
                        />
                      </td>
                      <td className="text-end fw-semibold">{item.grossPay.toLocaleString()}</td>
                      <td className="text-end text-danger">{item.incomeTax.toLocaleString()}</td>
                      <td className="text-end text-danger">{item.employeePension.toLocaleString()}</td>
                      <td>
                        <NumberInput
                          min={0}
                          step="0.01"
                          allowDecimal
                          disabled={!isDraft}
                          className="form-control form-control-sm text-end"
                          value={item.advanceDeduction}
                          onValueChange={(val) => updateLine(idx, { advanceDeduction: Math.max(0, val) })}
                        />
                      </td>
                      <td className="text-end fw-bold text-success">ETB {item.netPay.toLocaleString()}</td>
                      <td className="text-end">
                        <Link
                          href={`/finance/payroll/${run.id}/payslip/${item.employeeId}`}
                          className="btn btn-sm btn-outline-secondary"
                          title="Print Payslip"
                        >
                          <i className="bi bi-printer"></i>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
