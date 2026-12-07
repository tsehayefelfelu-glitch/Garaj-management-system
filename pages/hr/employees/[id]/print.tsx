import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';

export default function EmployeePrintPage() {
  const router = useRouter();
  const { id } = router.query;
  const { token, loading: authLoading } = useAuth();
  const [employee, setEmployee] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id || authLoading || !token) return;
    axios
      .get(`/api/hr/employees/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => setEmployee(data))
      .catch((err) => setError(err.response?.data?.error || 'Unable to load employee profile'));
  }, [id, authLoading, token]);

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!authLoading && !token) {
    return <div className="alert alert-warning m-4">Please sign in to view this employee profile.</div>;
  }
  if (!employee) return <div className="text-center py-5">Preparing employee profile...</div>;

  const garageName = process.env.NEXT_PUBLIC_GARAGE_NAME || 'Wise Digital Motors Engineering';
  const tin = process.env.NEXT_PUBLIC_TIN || '0033301934';
  const phone = process.env.NEXT_PUBLIC_PHONE || '011-465 15 53';
  const fax = process.env.NEXT_PUBLIC_FAX || '011-466 14 46';
  const totalPackage =
    (employee.baseSalary || 0) +
    (employee.transportAllowance || 0) +
    (employee.housingAllowance || 0) +
    (employee.otherAllowance || 0);

  return (
    <>
      <Head>
        <title>Employee Record - {employee.employeeCode}</title>
        <style>{`
          @page { size: A4 portrait; margin: 10mm; }
          body { background: #e5e7eb; }
          .hr-print {
            width: 190mm; min-height: 277mm; margin: 12px auto; padding: 10mm;
            box-sizing: border-box; background: #fff; color: #111;
            font: 11px Arial, sans-serif;
          }
          .hr-print table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
          .hr-print th, .hr-print td { border: 1px solid #444; padding: 6px 8px; vertical-align: top; }
          .hr-print th { background: #f1f3f5; text-align: left; width: 26%; }
          .hr-print .logo-circle {
            width: 58px; height: 58px; border: 2px solid #333; border-radius: 50%;
            display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700;
          }
          .signature-line { border-bottom: 1px solid #333; height: 34px; }
          @media print {
            body { background: #fff !important; }
            .no-print { display: none !important; }
            .hr-print { width: 100%; min-height: 0; margin: 0; padding: 0; }
          }
        `}</style>
      </Head>
      <div className="no-print d-flex justify-content-between align-items-center p-3 bg-light">
        <button className="btn btn-outline-secondary btn-sm" onClick={() => router.back()}>
          Back
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
          <i className="bi bi-printer me-1"></i>Print A4 Employee Record
        </button>
      </div>
      <main className="hr-print">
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
              Phone: {phone} &nbsp; | &nbsp; Fax: {fax} &nbsp; | &nbsp; TIN: {tin}
            </div>
          </div>
          <div className="text-end small">
            Human
            <br />
            Resources
          </div>
        </header>

        <h5 className="text-center fw-bold mb-3">
          EMPLOYEE PERSONNEL FILE / የሠራተኛ መረጃ ቅጽ
        </h5>

        <table>
          <tbody>
            <tr>
              <th>Employee Code</th>
              <td>{employee.employeeCode}</td>
              <th>Status</th>
              <td>{employee.status}</td>
            </tr>
            <tr>
              <th>Full Name</th>
              <td>{employee.fullName}</td>
              <th>Gender</th>
              <td>{employee.gender || '-'}</td>
            </tr>
            <tr>
              <th>Phone</th>
              <td>{employee.phone}</td>
              <th>Date of Birth</th>
              <td>{employee.dateOfBirth ? new Date(employee.dateOfBirth).toLocaleDateString() : '-'}</td>
            </tr>
            <tr>
              <th>Emergency Contact</th>
              <td>
                {employee.emergencyContact || '-'}
                {employee.emergencyPhone ? ` (${employee.emergencyPhone})` : ''}
              </td>
              <th>Address</th>
              <td>{employee.address || '-'}</td>
            </tr>
            <tr>
              <th>National / Kebele ID</th>
              <td>{employee.nationalId || '-'}</td>
              <th>TIN / Pension No.</th>
              <td>
                TIN: {employee.tinNumber || '-'} &nbsp;|&nbsp; Pension: {employee.pensionNumber || '-'}
              </td>
            </tr>
          </tbody>
        </table>

        <table>
          <tbody>
            <tr>
              <th>Department</th>
              <td>{employee.department?.name || 'Unassigned'}</td>
              <th>Job Title</th>
              <td>{employee.jobTitle}</td>
            </tr>
            <tr>
              <th>Employment Type</th>
              <td>{employee.employmentType}</td>
              <th>Work Shift</th>
              <td>
                {employee.shift
                  ? `${employee.shift.name} (${employee.shift.startTime} - ${employee.shift.endTime})`
                  : 'Default'}
              </td>
            </tr>
            <tr>
              <th>Hire Date</th>
              <td>{new Date(employee.hireDate).toLocaleDateString()}</td>
              <th>Contract End Date</th>
              <td>
                {employee.contractEndDate ? new Date(employee.contractEndDate).toLocaleDateString() : '-'}
              </td>
            </tr>
          </tbody>
        </table>

        <table>
          <tbody>
            <tr>
              <th>Base Salary</th>
              <td>ETB {(employee.baseSalary || 0).toLocaleString()}</td>
              <th>Transport Allowance</th>
              <td>ETB {(employee.transportAllowance || 0).toLocaleString()}</td>
            </tr>
            <tr>
              <th>Housing Allowance</th>
              <td>ETB {(employee.housingAllowance || 0).toLocaleString()}</td>
              <th>Other Allowance</th>
              <td>ETB {(employee.otherAllowance || 0).toLocaleString()}</td>
            </tr>
            <tr>
              <th>Total Monthly Package</th>
              <td className="fw-bold">ETB {totalPackage.toLocaleString()}</td>
              <th>Bank Account</th>
              <td>
                {employee.bankName || '-'} {employee.bankAccount ? `— ${employee.bankAccount}` : ''}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mb-4">
          <strong>Notes:</strong> {employee.notes || '—'}
        </div>

        <div className="row g-4 mt-4 text-center">
          {['Employee Signature', 'HR / Manager', 'Approved By'].map((label) => (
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
