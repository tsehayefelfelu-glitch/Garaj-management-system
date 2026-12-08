import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';

export default function PayrollMasterPrintPage() {
  const router = useRouter();
  const { id } = router.query;
  const { token, loading: authLoading } = useAuth();
  const [run, setRun] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id || authLoading || !token) return;
    axios
      .get(`/api/hr/payroll/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => setRun(data))
      .catch((err) => setError(err.response?.data?.error || 'Unable to load payroll sheet'));
  }, [id, authLoading, token]);

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!authLoading && !token) {
    return <div className="alert alert-warning m-4">Please sign in to view this payroll sheet.</div>;
  }
  if (!run) return <div className="text-center py-5">Preparing payroll master sheet...</div>;

  const garageName = process.env.NEXT_PUBLIC_GARAGE_NAME || 'Wise Digital Motors Engineering';
  const tin = process.env.NEXT_PUBLIC_TIN || '0033301934';
  const phone = process.env.NEXT_PUBLIC_PHONE || '011-465 15 53';
  const fax = process.env.NEXT_PUBLIC_FAX || '011-466 14 46';

  const exportCsv = () => {
    const header = [
      'Code',
      'Employee',
      'TIN',
      'Bank',
      'Account',
      'Base',
      'Allowances',
      'OT',
      'Comm',
      'Bonus',
      'Gross',
      'Tax',
      'EmpPension7%',
      'AdvanceDed',
      'AbsenceDed',
      'OtherDed',
      'NetPay',
    ];
    const rows = run.items.map((it: any) =>
      [
        it.employee.employeeCode,
        `"${it.employee.fullName}"`,
        it.employee.tinNumber || '',
        it.employee.bankName || '',
        it.employee.bankAccount || '',
        it.baseSalary,
        it.allowances,
        it.overtimePay,
        it.commissionPay,
        it.bonusPay,
        it.grossPay,
        it.incomeTax,
        it.employeePension,
        it.advanceDeduction,
        it.absenceDeduction,
        it.otherDeductions,
        it.netPay,
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${run.payrollNumber}.csv`;
    link.click();
  };

  return (
    <>
      <Head>
        <title>Payroll Master - {run.payrollNumber}</title>
        <style>{`
          @page { size: A4 landscape; margin: 8mm; }
          body { background: #e5e7eb; }
          .payroll-print {
            width: 281mm; min-height: 194mm; margin: 12px auto; padding: 8mm;
            box-sizing: border-box; background: #fff; color: #111;
            font: 9px Arial, sans-serif;
          }
          .payroll-print table { width: 100%; border-collapse: collapse; }
          .payroll-print th, .payroll-print td { border: 1px solid #444; padding: 3px 4px; vertical-align: middle; }
          .payroll-print th { text-align: center; background: #f1f3f5; }
          .payroll-print .logo-circle {
            width: 54px; height: 54px; border: 2px solid #333; border-radius: 50%;
            display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700;
          }
          .signature-line { border-bottom: 1px solid #333; height: 28px; }
          @media print {
            body { background: #fff !important; }
            .no-print { display: none !important; }
            .payroll-print { width: 100%; min-height: 0; margin: 0; padding: 0; }
          }
        `}</style>
      </Head>
      <div className="no-print d-flex justify-content-between align-items-center p-3 bg-light">
        <button className="btn btn-outline-secondary btn-sm" onClick={() => router.back()}>
          Back
        </button>
        <div className="d-flex gap-2">
          <button className="btn btn-outline-primary btn-sm" onClick={exportCsv}>
            <i className="bi bi-download me-1"></i>Export CSV
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
            <i className="bi bi-printer me-1"></i>Print A4 Landscape
          </button>
        </div>
      </div>
      <main className="payroll-print">
        <header className="d-flex align-items-center justify-content-between border-bottom border-dark pb-2 mb-2">
          <div className="logo-circle" style={{ overflow: 'hidden' }}>
            <img
              src="/images/garage-workshop.jpg"
              alt="Garage Logo"
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
                if ((e.target as HTMLImageElement).parentElement) {
                  (e.target as HTMLImageElement).parentElement!.textContent = 'WD';
                }
              }}
            />
          </div>
          <div className="text-center flex-grow-1 px-2">
            <h5 className="fw-bold mb-0">{garageName}</h5>
            <div className="fw-semibold">ዋይዝ ዲጂታል ሞተርስ ኢንጂነሪንግ</div>
            <div>
              Phone: {phone} &nbsp;|&nbsp; Fax: {fax} &nbsp;|&nbsp; TIN: {tin}
            </div>
          </div>
          <div className="text-end small">
            <strong>{run.payrollNumber}</strong>
            <br />
            Period: {String(run.month).padStart(2, '0')}/{run.year}
            <br />
            Status: {run.status}
          </div>
        </header>

        <h6 className="text-center fw-bold mb-2">MONTHLY PAYROLL &amp; BANK TRANSFER SHEET / የወር ደመወዝ መክፈያ ቅጽ</h6>

        <table>
          <thead>
            <tr>
              <th>S/N</th>
              <th>Code</th>
              <th>Employee Name</th>
              <th>Bank / Account</th>
              <th>Base</th>
              <th>Allow.</th>
              <th>OT/Comm/Bonus</th>
              <th>Gross</th>
              <th>Tax</th>
              <th>Pen 7%</th>
              <th>Other Ded.</th>
              <th>Net Pay (ETB)</th>
              <th>Sign</th>
            </tr>
          </thead>
          <tbody>
            {run.items.map((it: any, i: number) => (
              <tr key={it.id}>
                <td className="text-center">{i + 1}</td>
                <td>{it.employee.employeeCode}</td>
                <td>{it.employee.fullName}</td>
                <td>
                  {it.employee.bankName || '-'} {it.employee.bankAccount ? `(${it.employee.bankAccount})` : ''}
                </td>
                <td className="text-end">{it.baseSalary.toLocaleString()}</td>
                <td className="text-end">{it.allowances.toLocaleString()}</td>
                <td className="text-end">
                  {(it.overtimePay + it.commissionPay + it.bonusPay).toLocaleString()}
                </td>
                <td className="text-end fw-semibold">{it.grossPay.toLocaleString()}</td>
                <td className="text-end">{it.incomeTax.toLocaleString()}</td>
                <td className="text-end">{it.employeePension.toLocaleString()}</td>
                <td className="text-end">
                  {(it.advanceDeduction + it.absenceDeduction + it.otherDeductions).toLocaleString()}
                </td>
                <td className="text-end fw-bold">{it.netPay.toLocaleString()}</td>
                <td style={{ width: 55 }}></td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="fw-bold">
              <td colSpan={7} className="text-end">
                TOTALS (ETB) — Employer 11% Pension: {run.totalEmployerPension.toLocaleString()}
              </td>
              <td className="text-end">{run.totalGross.toLocaleString()}</td>
              <td colSpan={3} className="text-end">
                Deductions: {run.totalDeductions.toLocaleString()}
              </td>
              <td className="text-end">{run.totalNet.toLocaleString()}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>

        <div className="row g-4 mt-3 text-center">
          {['Prepared By', 'Checked By (Finance / HR)', 'Approved By'].map((label) => (
            <div className="col-4" key={label}>
              <div className="signature-line"></div>
              <div className="mt-1">{label}</div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
