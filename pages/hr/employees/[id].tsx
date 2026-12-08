import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';

export default function EmployeeProfilePage() {
  const router = useRouter();
  const { id } = router.query;
  const { toast } = useToast();
  const [employee, setEmployee] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    axios
      .get(`/api/hr/employees/${id}`)
      .then(({ data }) => setEmployee(data))
      .catch((error) => toast.error(error.response?.data?.error || 'Failed to load employee profile'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="text-center py-5 text-muted">Loading employee profile...</div>;
  if (!employee) return <div className="alert alert-warning">Employee not found.</div>;

  const totalPackage =
    (employee.baseSalary || 0) +
    (employee.transportAllowance || 0) +
    (employee.housingAllowance || 0) +
    (employee.otherAllowance || 0);

  return (
    <>
      <Head>
        <title>{employee.fullName} | HR Profile</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <div className="d-flex align-items-center gap-2">
              <h4 className="fw-bold mb-0">{employee.fullName}</h4>
              <span className="badge bg-primary">{employee.employeeCode}</span>
              <span
                className={`badge ${
                  employee.status === 'ACTIVE'
                    ? 'bg-success'
                    : employee.status === 'ON_LEAVE'
                      ? 'bg-info text-dark'
                      : 'bg-secondary'
                }`}
              >
                {employee.status}
              </span>
            </div>
            <p className="text-muted small mb-0 mt-1">
              {employee.jobTitle} · {employee.department?.name || 'Unassigned Department'}
            </p>
          </div>
          <div className="d-flex gap-2">
            <Link href="/hr/employees" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-arrow-left me-1"></i> Back to Directory
            </Link>
            <Link href={`/hr/employees/${employee.id}/print`} className="btn btn-primary btn-sm">
              <i className="bi bi-printer me-1"></i> Print A4 File
            </Link>
          </div>
        </div>

        <div className="row g-4">
          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white fw-bold py-3">Personal &amp; Identity Details</div>
              <div className="card-body">
                <dl className="row mb-0 small">
                  <dt className="col-5 text-muted">Phone</dt>
                  <dd className="col-7">{employee.phone}</dd>
                  <dt className="col-5 text-muted">Gender</dt>
                  <dd className="col-7">{employee.gender || '-'}</dd>
                  <dt className="col-5 text-muted">Date of Birth</dt>
                  <dd className="col-7">
                    {employee.dateOfBirth ? new Date(employee.dateOfBirth).toLocaleDateString() : '-'}
                  </dd>
                  <dt className="col-5 text-muted">Emergency Contact</dt>
                  <dd className="col-7">
                    {employee.emergencyContact || '-'}
                    {employee.emergencyPhone ? ` (${employee.emergencyPhone})` : ''}
                  </dd>
                  <dt className="col-5 text-muted">Address</dt>
                  <dd className="col-7">{employee.address || '-'}</dd>
                  <dt className="col-5 text-muted">National / Kebele ID</dt>
                  <dd className="col-7">{employee.nationalId || '-'}</dd>
                  <dt className="col-5 text-muted">TIN Number</dt>
                  <dd className="col-7">{employee.tinNumber || '-'}</dd>
                  <dt className="col-5 text-muted">Pension No.</dt>
                  <dd className="col-7">{employee.pensionNumber || '-'}</dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white fw-bold py-3">Employment, Shift &amp; Compensation</div>
              <div className="card-body">
                <dl className="row mb-0 small">
                  <dt className="col-5 text-muted">Employment Type</dt>
                  <dd className="col-7">{employee.employmentType}</dd>
                  <dt className="col-5 text-muted">Work Shift</dt>
                  <dd className="col-7">
                    {employee.shift
                      ? `${employee.shift.name} (${employee.shift.startTime}–${employee.shift.endTime})`
                      : 'Default'}
                  </dd>
                  <dt className="col-5 text-muted">Hire Date</dt>
                  <dd className="col-7">{new Date(employee.hireDate).toLocaleDateString()}</dd>
                  <dt className="col-5 text-muted">Contract End</dt>
                  <dd className="col-7">
                    {employee.contractEndDate ? new Date(employee.contractEndDate).toLocaleDateString() : '-'}
                  </dd>
                  <dt className="col-5 text-muted">System Account</dt>
                  <dd className="col-7">
                    {employee.user ? `@${employee.user.username} (${employee.user.role})` : 'None'}
                  </dd>
                  <dt className="col-5 text-muted">Base Salary</dt>
                  <dd className="col-7 fw-semibold">ETB {(employee.baseSalary || 0).toLocaleString()}</dd>
                  <dt className="col-5 text-muted">Allowances (T / H / O)</dt>
                  <dd className="col-7">
                    {(employee.transportAllowance || 0).toLocaleString()} /{' '}
                    {(employee.housingAllowance || 0).toLocaleString()} /{' '}
                    {(employee.otherAllowance || 0).toLocaleString()}
                  </dd>
                  <dt className="col-5 text-muted">Total Package</dt>
                  <dd className="col-7 fw-bold text-primary">ETB {totalPackage.toLocaleString()}</dd>
                  <dt className="col-5 text-muted">Commission / Tax / Pension</dt>
                  <dd className="col-7">
                    {employee.commissionRate || 0}% · {employee.taxExempt ? 'Tax Exempt' : 'Taxable'} ·{' '}
                    {employee.pensionExempt ? 'Pension Exempt' : 'Pensionable'}
                  </dd>
                  <dt className="col-5 text-muted">Bank Details</dt>
                  <dd className="col-7">
                    {employee.bankName || '-'} {employee.bankAccount ? `— ${employee.bankAccount}` : ''}
                  </dd>
                </dl>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white fw-bold py-3 d-flex justify-content-between align-items-center">
                <span>Recent Attendance</span>
                <Link href="/hr/attendance" className="small fw-normal text-decoration-none">Open Attendance</Link>
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Date</th><th>Status</th><th>Time</th><th className="text-end">OT</th></tr>
                  </thead>
                  <tbody>
                    {!employee.attendanceRecords || employee.attendanceRecords.length === 0 ? (
                      <tr><td colSpan={4} className="text-center text-muted py-4 small">No attendance records yet.</td></tr>
                    ) : employee.attendanceRecords.map((a: any) => (
                      <tr key={a.id}>
                        <td className="small">{new Date(a.date).toLocaleDateString()}</td>
                        <td><span className="badge bg-light text-dark border">{a.status}</span></td>
                        <td className="small text-muted">{a.checkIn ? `${a.checkIn}–${a.checkOut || ''}` : '-'}</td>
                        <td className="text-end small">{a.overtimeHours > 0 ? `${a.overtimeHours}h` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white fw-bold py-3 d-flex justify-content-between align-items-center">
                <span>Leave History</span>
                <Link href="/hr/leave" className="small fw-normal text-decoration-none">Open Leave</Link>
              </div>
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead className="table-light">
                    <tr><th>Request #</th><th>Type</th><th>Dates</th><th className="text-end">Days</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {!employee.leaveRequests || employee.leaveRequests.length === 0 ? (
                      <tr><td colSpan={5} className="text-center text-muted py-4 small">No leave requests yet.</td></tr>
                    ) : employee.leaveRequests.map((l: any) => (
                      <tr key={l.id}>
                        <td className="small fw-semibold">{l.requestNumber}</td>
                        <td className="small">{l.leaveType?.name || '-'}</td>
                        <td className="small text-muted">{new Date(l.startDate).toLocaleDateString()}</td>
                        <td className="text-end small">{l.totalDays}</td>
                        <td><span className="badge bg-light text-dark border">{l.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
