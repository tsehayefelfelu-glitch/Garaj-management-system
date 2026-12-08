import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';

interface HrSummary {
  totalEmployees: number;
  activeCount: number;
  onLeaveCount: number;
  suspendedCount: number;
  terminatedCount: number;
  departmentCount: number;
  shiftCount: number;
  expiringContractsCount: number;
  monthlyBasePayrollEstimate: number;
  presentToday: number;
  lateToday: number;
  absentToday: number;
  onLeaveToday: number;
  attendanceMarkedToday: number;
  pendingLeaveCount: number;
  expiringContracts: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    jobTitle: string;
    departmentName: string;
    contractEndDate: string;
  }>;
  departmentBreakdown: Array<{
    id: string;
    name: string;
    headName?: string | null;
    employeeCount: number;
  }>;
}

export default function HrOverviewPage() {
  const { toast } = useToast();
  const [summary, setSummary] = useState<HrSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get('/api/hr/summary')
      .then(({ data }) => setSummary(data))
      .catch((error) => toast.error(error.response?.data?.error || 'Failed to load HR overview'))
      .finally(() => setLoading(false));
  }, []);

  const cards = [
    {
      label: 'Active Staff',
      value: summary?.activeCount ?? 0,
      sub: `${summary?.totalEmployees ?? 0} total registered`,
      icon: 'bi-people-fill',
      color: 'text-primary',
    },
    {
      label: 'Today Attendance',
      value: `${summary?.presentToday ?? 0} Present`,
      sub: `${summary?.lateToday ?? 0} late · ${summary?.absentToday ?? 0} absent · ${summary?.onLeaveToday ?? 0} leave`,
      icon: 'bi-calendar-check-fill',
      color: 'text-success',
    },
    {
      label: 'Pending Leave & Contracts',
      value: `${summary?.pendingLeaveCount ?? 0} Leave`,
      sub: `${summary?.expiringContractsCount ?? 0} contracts expiring in 30d`,
      icon: 'bi-calendar2-week-fill',
      color: (summary?.pendingLeaveCount ?? 0) > 0 || (summary?.expiringContractsCount ?? 0) > 0 ? 'text-warning' : 'text-secondary',
    },
    {
      label: 'Est. Monthly Base & Allowances',
      value: `ETB ${(summary?.monthlyBasePayrollEstimate ?? 0).toLocaleString()}`,
      sub: `${summary?.departmentCount ?? 0} depts · ${summary?.shiftCount ?? 0} shifts`,
      icon: 'bi-cash-stack',
      color: 'text-info',
    },
  ];

  return (
    <>
      <Head>
        <title>HR Overview | Wise Digital Garage System</title>
      </Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Human Resources Overview</h4>
            <p className="text-muted small mb-0">
              Manage staff profiles, daily attendance, leave approvals, departments, and shifts.
            </p>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <Link href="/hr/attendance" className="btn btn-outline-success btn-sm">
              <i className="bi bi-calendar-check me-1"></i> Mark Attendance
            </Link>
            <Link href="/hr/leave" className="btn btn-outline-warning btn-sm">
              <i className="bi bi-calendar2-minus me-1"></i> Leave Requests
            </Link>
            <Link href="/hr/advances" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-wallet2 me-1"></i> Advances
            </Link>
            <Link href="/hr/payroll" className="btn btn-outline-primary btn-sm">
              <i className="bi bi-cash-coin me-1"></i> Payroll
            </Link>
            <Link href="/hr/disciplinary" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-folder-check me-1"></i> Docs &amp; Disciplinary
            </Link>
            <Link href="/hr/departments" className="btn btn-outline-secondary btn-sm">
              <i className="bi bi-diagram-3 me-1"></i> Departments &amp; Shifts
            </Link>
            <Link href="/hr/employees" className="btn btn-primary btn-sm">
              <i className="bi bi-person-plus me-1"></i> Manage Employees
            </Link>
          </div>
        </div>

        <div className="row g-3 mb-4">
          {cards.map((card) => (
            <div className="col-sm-6 col-xl-3" key={card.label}>
              <div className="card border-0 shadow-sm h-100">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <div className="text-muted small mb-1">{card.label}</div>
                      <div className={`fs-4 fw-bold ${card.color}`}>
                        {loading ? '...' : card.value}
                      </div>
                    </div>
                    <i className={`bi ${card.icon} fs-3 ${card.color} opacity-75`}></i>
                  </div>
                  <div className="text-muted small mt-2">{card.sub}</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="row g-4">
          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
                <h6 className="fw-bold mb-0">Department Headcount</h6>
                <Link href="/hr/departments" className="small text-decoration-none">
                  Configure
                </Link>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Department</th>
                      <th>Head</th>
                      <th className="text-end">Staff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={3} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    ) : !summary || summary.departmentBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="text-center text-muted py-4">
                          No departments created yet.
                        </td>
                      </tr>
                    ) : (
                      summary.departmentBreakdown.map((dept) => (
                        <tr key={dept.id}>
                          <td className="fw-semibold">{dept.name}</td>
                          <td>{dept.headName || '-'}</td>
                          <td className="text-end">
                            <span className="badge bg-primary-subtle text-primary">
                              {dept.employeeCount}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="card border-0 shadow-sm h-100">
              <div className="card-header bg-white py-3 d-flex justify-content-between align-items-center">
                <h6 className="fw-bold mb-0">Contracts Expiring Within 30 Days</h6>
                <Link href="/hr/employees" className="small text-decoration-none">
                  View Directory
                </Link>
              </div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Code</th>
                      <th>Employee</th>
                      <th>Department</th>
                      <th>End Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={4} className="text-center text-muted py-4">
                          Loading...
                        </td>
                      </tr>
                    ) : !summary || summary.expiringContracts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-muted py-4">
                          No contracts expiring within the next 30 days.
                        </td>
                      </tr>
                    ) : (
                      summary.expiringContracts.map((emp) => (
                        <tr key={emp.id}>
                          <td className="fw-semibold">{emp.employeeCode}</td>
                          <td>
                            <Link href={`/hr/employees/${emp.id}`} className="text-decoration-none">
                              {emp.fullName}
                            </Link>
                            <div className="small text-muted">{emp.jobTitle}</div>
                          </td>
                          <td>{emp.departmentName}</td>
                          <td className="text-danger fw-semibold">
                            {new Date(emp.contractEndDate).toLocaleDateString()}
                          </td>
                        </tr>
                      ))
                    )}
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
