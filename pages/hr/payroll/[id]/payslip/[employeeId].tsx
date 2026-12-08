import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';

export default function EmployeePayslipPrintPage() {
  const router = useRouter();
  const { id, employeeId } = router.query;
  const { token, loading: authLoading } = useAuth();
  const [run, setRun] = useState<any>(null);
  const [item, setItem] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id || !employeeId || authLoading || !token) return;
    axios
      .get(`/api/hr/payroll/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => {
        setRun(data);
        const found = (data.items || []).find((row: any) => row.employeeId === employeeId);
        if (!found) setError('Payslip not found for this employee in this payroll run');
        else setItem(found);
      })
      .catch((err) => setError(err.response?.data?.error || 'Unable to load payslip'));
  }, [id, employeeId, authLoading, token]);

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!authLoading && !token) {
    return <div className="alert alert-warning m-4">Please sign in to view this payslip.</div>;
  }
  if (!run || !item) return <div className="text-center py-5">Preparing payslip...</div>;

  const garageName = process.env.NEXT_PUBLIC_GARAGE_NAME || 'Wise Digital Motors Engineering';
  const tin = process.env.NEXT_PUBLIC_TIN || '0033301934';
  const phone = process.env.NEXT_PUBLIC_PHONE || '011-465 15 53';
  const fax = process.env.NEXT_PUBLIC_FAX || '011-466 14 46';

  return (
    <>
      <Head>
        <title>
          Payslip - {item.employee.employeeCode} ({run.payrollNumber})
        </title>
        <style>{`
          @page { size: A4 portrait; margin: 10mm; }
          body { background: #e5e7eb; }
          .payslip-print {
            width: 190mm; margin: 12px auto; padding: 10mm;
            box-sizing: border-box; background: #fff; color: #111;
            font: 11px Arial, sans-serif;
          }
          .payslip-print table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          .payslip-print th, .payslip-print td { border: 1px solid #444; padding: 6px 8px; }
          .payslip-print th { background: #f1f3f5; text-align: left; }
          .payslip-print .logo-circle {
            width: 58px; height: 58px; border: 2px solid #333; border-radius: 50%;
            display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700;
          }
          .signature-line { border-bottom: 1px solid #333; height: 34px; }
          @media print {
            body { background: #fff !important; }
            .no-print { display: none !important; }
            .payslip-print { width: 100%; margin: 0; padding: 0; }
          }
        `}</style>
      </Head>
      <div className="no-print d-flex justify-content-between align-items-center p-3 bg-light">
        <button className="btn btn-outline-secondary btn-sm" onClick={() => router.back()}>
          Back
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
          <i className="bi bi-printer me-1"></i>Print A4 Payslip
        </button>
      </div>
      <main className="payslip-print">
        <header className="d-flex align-items-center justify-content-between border-bottom border-dark pb-2 mb-3">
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
            <h4 className="fw-bold mb-1">{garageName}</h4>
            <div className="fw-semibold">ዋይዝ ዲጂታል ሞተርስ ኢንጂነሪንግ</div>
            <div>
              Phone: {phone} &nbsp;|&nbsp; Fax: {fax} &nbsp;|&nbsp; TIN: {tin}
            </div>
          </div>
          <div className="text-end small">
            <strong>{run.payrollNumber}</strong>
            <br />
            Period: {String(run.month).padStart(2, '0')}/{run.year}
          </div>
        </header>

        <h5 className="text-center fw-bold mb-3">EMPLOYEE PAYSLIP / የደመወዝ ወረቀት</h5>

        <table>
          <tbody>
            <tr>
              <th>Employee Name</th>
              <td>{item.employee.fullName}</td>
              <th>Employee Code</th>
              <td>{item.employee.employeeCode}</td>
            </tr>
            <tr>
              <th>Department</th>
              <td>{item.employee.department?.name || '-'}</td>
              <th>Job Title</th>
              <td>{item.employee.jobTitle}</td>
            </tr>
            <tr>
              <th>TIN / Pension No.</th>
              <td>
                {item.employee.tinNumber || '-'} / {item.employee.pensionNumber || '-'}
              </td>
              <th>Bank Account</th>
              <td>
                {item.employee.bankName || '-'} {item.employee.bankAccount ? `— ${item.employee.bankAccount}` : ''}
              </td>
            </tr>
            <tr>
              <th>Worked / Absent Days</th>
              <td>
                {item.workedDays} worked · {item.absentDays} absent
              </td>
              <th>Overtime Hours</th>
              <td>{item.overtimeHours} hrs</td>
            </tr>
          </tbody>
        </table>

        <div className="row g-3">
          <div className="col-6">
            <table>
              <thead>
                <tr>
                  <th>Earnings</th>
                  <th className="text-end">Amount (ETB)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Base Salary</td>
                  <td className="text-end">{item.baseSalary.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Allowances</td>
                  <td className="text-end">{item.allowances.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Overtime Pay</td>
                  <td className="text-end">{item.overtimePay.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Mechanic Commission</td>
                  <td className="text-end">{item.commissionPay.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Bonus</td>
                  <td className="text-end">{item.bonusPay.toLocaleString()}</td>
                </tr>
                <tr className="fw-bold">
                  <td>Gross Pay</td>
                  <td className="text-end">{item.grossPay.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="col-6">
            <table>
              <thead>
                <tr>
                  <th>Deductions</th>
                  <th className="text-end">Amount (ETB)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Income Tax</td>
                  <td className="text-end">{item.incomeTax.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Employee Pension (7%)</td>
                  <td className="text-end">{item.employeePension.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Salary Advance / Loan</td>
                  <td className="text-end">{item.advanceDeduction.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Absence / Unpaid Leave</td>
                  <td className="text-end">{item.absenceDeduction.toLocaleString()}</td>
                </tr>
                <tr>
                  <td>Other Deductions</td>
                  <td className="text-end">{item.otherDeductions.toLocaleString()}</td>
                </tr>
                <tr className="fw-bold">
                  <td>Total Deductions</td>
                  <td className="text-end">{item.totalDeductions.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-dark p-3 d-flex justify-content-between align-items-center mb-4">
          <span className="fw-bold fs-6">NET PAYABLE (ETB) / የተጣራ ተከፋይ</span>
          <span className="fw-bold fs-5">ETB {item.netPay.toLocaleString()}</span>
        </div>

        <div className="small text-muted mb-4">
          Employer Pension Contribution (11%): ETB {item.employerPension.toLocaleString()}
        </div>

        <div className="row g-4 mt-3 text-center">
          {['Employee Signature', 'Prepared By (HR / Finance)', 'Approved By'].map((label) => (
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
