import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';

const fmt = (n: number) =>
  n === 0
    ? '-'
    : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const sumField = (rows: any[], fn: (r: any) => number) =>
  rows.reduce((acc, row) => acc + fn(row), 0);

const MONTH_NAMES = [
  'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
  'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER',
];

export default function FinancePayrollPrintPage() {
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
  if (!run) return <div className="text-center py-5">Preparing payroll sheet...</div>;

  const garageName = (
    process.env.NEXT_PUBLIC_GARAGE_NAME || 'ABEGAZ MOTORS ENGINEERING'
  ).toUpperCase();
  const periodText = run.periodLabel
    ? run.periodLabel.toUpperCase()
    : `${MONTH_NAMES[(run.month || 1) - 1]} ${run.year}`;

  const allItems: any[] = run.items || [];
  const workshopItems = allItems.filter((it) => it.employee?.employeeGroup !== 'OFFICE');
  const officeItems = allItems.filter((it) => it.employee?.employeeGroup === 'OFFICE');

  const groups: Array<{ title: string; totalLabel: string; rows: any[] }> = [];
  if (workshopItems.length > 0) {
    groups.push({ title: 'WORKSHOP EMPLOYEES', totalLabel: 'WORKSHOP TOTAL', rows: workshopItems });
  }
  if (officeItems.length > 0) {
    groups.push({ title: 'OFFICE EMPLOYEES', totalLabel: 'OFFICE TOTAL', rows: officeItems });
  }

  const exportCsv = () => {
    const header = [
      'Group',
      'Employee Name',
      'Basic Salary',
      'Absent Days',
      'Absent Amount',
      'Over time',
      'Taxable Transport',
      'Telephone',
      'House',
      'Others',
      'Total Taxable',
      'Non Taxable Transport',
      'Total Earning',
      'Income Tax',
      'Pension 7%',
      'Salary Advance',
      'Total Deduction',
      'Company Pension 11%',
      'Total Pension 18%',
      'Net Pay',
    ];
    const rows = allItems.map((it) =>
      [
        it.employee.employeeGroup,
        `"${it.employee.fullName}"`,
        it.baseSalary,
        it.absentDays,
        it.absenceDeduction,
        it.overtimePay,
        it.taxableTransport,
        it.telephoneAllowance,
        it.housingAllowance,
        it.otherTaxableAllowance + it.commissionPay + it.bonusPay,
        it.totalTaxable,
        it.nonTaxableTransport,
        it.grossPay,
        it.incomeTax,
        it.employeePension,
        it.advanceDeduction,
        it.totalDeductions,
        it.employerPension,
        it.employeePension + it.employerPension,
        it.netPay,
      ].join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${run.payrollNumber}.csv`;
    link.click();
  };

  const renderSummaryCells = (rows: any[]) => (
    <>
      <td className="text-end">{fmt(sumField(rows, (r) => r.baseSalary))}</td>
      <td className="text-center">{sumField(rows, (r) => r.absentDays) || '-'}</td>
      <td className="text-end">
        {sumField(rows, (r) => r.absenceDeduction) > 0
          ? `(${fmt(sumField(rows, (r) => r.absenceDeduction))})`
          : '-'}
      </td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.overtimePay))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.taxableTransport))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.telephoneAllowance))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.housingAllowance))}</td>
      <td className="text-end">
        {fmt(sumField(rows, (r) => r.otherTaxableAllowance + r.commissionPay + r.bonusPay))}
      </td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.totalTaxable))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.nonTaxableTransport))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.grossPay))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.incomeTax))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.employeePension))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.advanceDeduction + r.otherDeductions))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.totalDeductions))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.employerPension))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.employeePension + r.employerPension))}</td>
      <td className="text-end">{fmt(sumField(rows, (r) => r.netPay))}</td>
    </>
  );

  return (
    <>
      <Head>
        <title>Payroll Sheet - {periodText}</title>
        <style>{`
          @page { size: A4 landscape; margin: 6mm; }
          body { background: #e5e7eb; }
          .sheet-print {
            width: 285mm; min-height: 198mm; margin: 10px auto; padding: 6mm;
            box-sizing: border-box; background: #fff; color: #000;
            font: 8px Arial, sans-serif;
          }
          .sheet-print table { width: 100%; border-collapse: collapse; }
          .sheet-print th, .sheet-print td { border: 1px solid #222; padding: 2px 3px; vertical-align: middle; }
          .sheet-print th { text-align: center; background: #eef1f4; font-weight: 700; }
          .sheet-print .group-row td { background: #f8f9fa; font-weight: 700; font-size: 8.5px; }
          .sheet-print .subtotal-row td { background: #eef1f4; font-weight: 700; }
          .sheet-print .grand-row td { background: #e2e8f0; font-weight: 700; font-size: 8.5px; }
          @media print {
            body { background: #fff !important; }
            .no-print { display: none !important; }
            .sheet-print { width: 100%; min-height: 0; margin: 0; padding: 0; }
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

      <main className="sheet-print">
        <div className="text-center mb-2">
          <div className="fw-bold" style={{ fontSize: '12px' }}>{garageName}</div>
          <div className="fw-bold" style={{ fontSize: '11px' }}>PAYROLL SHEET</div>
          <div className="fw-bold text-decoration-underline" style={{ fontSize: '10px' }}>
            FOR THE MONTH OF {periodText}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th rowSpan={2} style={{ width: 22 }}>S/N</th>
              <th rowSpan={2} style={{ minWidth: 95 }}>Employee name</th>
              <th rowSpan={2}>Basic salary<br />[2]</th>
              <th colSpan={2}>Absent</th>
              <th rowSpan={2}>Over time<br />[5]</th>
              <th colSpan={4}>Taxable allowances</th>
              <th rowSpan={2}>Total taxable<br />[9=2-8]</th>
              <th rowSpan={2}>Non taxable<br />Transport<br />[10]</th>
              <th rowSpan={2}>Total earning</th>
              <th colSpan={4}>Deductions</th>
              <th rowSpan={2}>Company<br />pension (11%)<br />[16=2*11%]</th>
              <th rowSpan={2}>Total pension<br />18%<br />[17=13+16]</th>
              <th rowSpan={2}>Net Pay<br />[18]</th>
            </tr>
            <tr>
              <th>Days<br />[3]</th>
              <th>Amount<br />[4]</th>
              <th>Transport<br />[6]</th>
              <th>Telephone<br />[7]</th>
              <th>House</th>
              <th>Others<br />[8]</th>
              <th>Income tax</th>
              <th>Pension (7%)<br />[13=2*7%]</th>
              <th>Salary advance<br />[14]</th>
              <th>Total deduction<br />[15=12+14]</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((grp) => (
              <React.Fragment key={grp.title}>
                <tr className="group-row">
                  <td colSpan={20}>{grp.title}</td>
                </tr>
                {grp.rows.map((it, idx) => {
                  const othersAmt = it.otherTaxableAllowance + it.commissionPay + it.bonusPay;
                  const advOtherDed = it.advanceDeduction + it.otherDeductions;
                  return (
                    <tr key={it.id}>
                      <td className="text-center">{idx + 1}</td>
                      <td>{it.employee.fullName}</td>
                      <td className="text-end">{fmt(it.baseSalary)}</td>
                      <td className="text-center">{it.absentDays || '-'}</td>
                      <td className="text-end">{it.absenceDeduction > 0 ? `(${fmt(it.absenceDeduction)})` : '-'}</td>
                      <td className="text-end">{fmt(it.overtimePay)}</td>
                      <td className="text-end">{fmt(it.taxableTransport)}</td>
                      <td className="text-end">{fmt(it.telephoneAllowance)}</td>
                      <td className="text-end">{fmt(it.housingAllowance)}</td>
                      <td className="text-end">{fmt(othersAmt)}</td>
                      <td className="text-end fw-semibold">{fmt(it.totalTaxable)}</td>
                      <td className="text-end">{fmt(it.nonTaxableTransport)}</td>
                      <td className="text-end fw-semibold">{fmt(it.grossPay)}</td>
                      <td className="text-end">{fmt(it.incomeTax)}</td>
                      <td className="text-end">{fmt(it.employeePension)}</td>
                      <td className="text-end">{fmt(advOtherDed)}</td>
                      <td className="text-end fw-semibold">{fmt(it.totalDeductions)}</td>
                      <td className="text-end">{fmt(it.employerPension)}</td>
                      <td className="text-end">{fmt(it.employeePension + it.employerPension)}</td>
                      <td className="text-end fw-bold">{fmt(it.netPay)}</td>
                    </tr>
                  );
                })}
                <tr className="subtotal-row">
                  <td colSpan={2}>{grp.totalLabel}</td>
                  {renderSummaryCells(grp.rows)}
                </tr>
              </React.Fragment>
            ))}
            <tr className="grand-row">
              <td colSpan={2}>Grand Total ({allItems.length})</td>
              {renderSummaryCells(allItems)}
            </tr>
          </tbody>
        </table>

        <div className="row mt-4 pt-2" style={{ fontSize: '9.5px' }}>
          <div className="col-6">
            <div>
              Prepared by: Name <strong>{run.preparedByName || run.generatedBy || '______________________'}</strong>
            </div>
            <div className="mt-3">Signature : ______________________________</div>
          </div>
          <div className="col-6 text-end">
            <div>
              Approved by Name <strong>{run.approvedByName || run.approvedBy || '______________________'}</strong>
            </div>
            <div className="mt-3">Signature : ______________________________</div>
          </div>
        </div>
      </main>
    </>
  );
}
