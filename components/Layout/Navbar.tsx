import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';

interface NavbarProps {
  onToggleSidebar: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar }) => {
  const router = useRouter();
  const { user, logout } = useAuth();
  const role = user?.role || 'ADMIN';
  const isMechanic = role === 'MECHANIC';
  const isStorekeeper = role === 'STOREKEEPER';

  const isPathActive = (path: string) => router.pathname === path;

  const getBreadcrumbs = (): { label: string; href?: string }[] => {
    const path = router.pathname;
    if (path === '/dashboard') return [{ label: 'Dashboard' }];
    if (path === '/customer-service') return [{ label: 'Customer Service' }];
    if (path === '/job-cards/new') return [{ label: 'New Job Card' }];
    if (path === '/job-cards') {
      return [
        { label: 'New Job Card', href: '/job-cards/new' },
        { label: isMechanic ? 'My Assigned Cards' : 'Active Job Cards' },
      ];
    }
    if (path === '/job-cards/terminated') {
      return [
        { label: 'New Job Card', href: '/job-cards/new' },
        { label: 'Terminated Job Cards' },
      ];
    }
    if (path === '/job-cards/[id]/edit') {
      return [
        { label: 'New Job Card', href: '/job-cards/new' },
        { label: 'Customer' },
        { label: 'Vehicle' },
        { label: 'Edit Card' },
      ];
    }
    if (path.startsWith('/job-cards')) return [{ label: 'Job Cards', href: '/job-cards' }, { label: 'Details' }];
    if (path === '/proforma/new') return [{ label: 'New Proforma' }];
    if (path === '/proforma/active') return [{ label: 'Active Proformas' }];
    if (path === '/proforma/converted') return [{ label: 'Converted Proformas' }];
    if (path === '/proforma/terminated') return [{ label: 'Terminated Proformas' }];
    if (path.startsWith('/proforma')) return [{ label: 'Proforma Management' }];
    if (path === '/warehouse' || path.startsWith('/warehouse/')) return [{ label: 'Backup Warehouse' }];
    if (path === '/purchase-requests') return [{ label: 'Purchase Requests' }];
    if (path === '/purchase-requests/[id]/print') {
      return [{ label: 'Purchase Requests', href: '/purchase-requests' }, { label: 'Print Purchase Request' }];
    }
    if (path.startsWith('/purchase-requests')) return [{ label: 'Purchase Requests' }];
    if (path.startsWith('/inventory')) return [{ label: 'Inventory / Store' }];
    if (path.startsWith('/customer-credits')) return [{ label: 'Customer Credits' }];
    if (path.startsWith('/vehicles')) return [{ label: 'Vehicles' }];
    if (path.startsWith('/customers')) return [{ label: 'Customers' }];
    if (path.startsWith('/reports')) return [{ label: 'Reports & Analytics' }];
    if (path === '/finance/advances') {
      return [{ label: 'Finance' }, { label: 'Advances & Loans' }];
    }
    if (path === '/finance/payroll') {
      return [{ label: 'Finance' }, { label: 'Payroll' }];
    }
    if (path === '/finance/payroll/[id]/print') {
      return [
        { label: 'Finance' },
        { label: 'Payroll', href: '/finance/payroll' },
        { label: 'Print Payroll Sheet' },
      ];
    }
    if (path === '/finance/payroll/[id]/payslip/[employeeId]') {
      return [
        { label: 'Finance' },
        { label: 'Payroll', href: '/finance/payroll' },
        { label: 'Payslip' },
      ];
    }
    if (path.startsWith('/finance/payroll/')) {
      return [
        { label: 'Finance' },
        { label: 'Payroll', href: '/finance/payroll' },
        { label: 'Payroll Sheet' },
      ];
    }
    if (path === '/hr') return [{ label: 'HR Overview' }];
    if (path === '/hr/attendance') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Attendance & Overtime' }];
    }
    if (path === '/hr/leave') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Leave Management' }];
    }
    if (path === '/hr/advances') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Advances & Loans' }];
    }
    if (path === '/hr/disciplinary') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Documents & Disciplinary' }];
    }
    if (path === '/hr/payroll') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Payroll' }];
    }
    if (path === '/hr/payroll/[id]/print') {
      return [
        { label: 'HR Overview', href: '/hr' },
        { label: 'Payroll', href: '/hr/payroll' },
        { label: 'Print Master Sheet' },
      ];
    }
    if (path === '/hr/payroll/[id]/payslip/[employeeId]') {
      return [
        { label: 'HR Overview', href: '/hr' },
        { label: 'Payroll', href: '/hr/payroll' },
        { label: 'Payslip' },
      ];
    }
    if (path.startsWith('/hr/payroll/')) {
      return [
        { label: 'HR Overview', href: '/hr' },
        { label: 'Payroll', href: '/hr/payroll' },
        { label: 'Payroll Sheet' },
      ];
    }
    if (path === '/hr/departments') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Departments & Shifts' }];
    }
    if (path === '/hr/employees') {
      return [{ label: 'HR Overview', href: '/hr' }, { label: 'Employees' }];
    }
    if (path === '/hr/employees/[id]/print') {
      return [
        { label: 'HR Overview', href: '/hr' },
        { label: 'Employees', href: '/hr/employees' },
        { label: 'Print Employee Record' },
      ];
    }
    if (path.startsWith('/hr/employees/')) {
      return [
        { label: 'HR Overview', href: '/hr' },
        { label: 'Employees', href: '/hr/employees' },
        { label: 'Profile' },
      ];
    }
    if (path.startsWith('/hr')) return [{ label: 'HR & Payroll' }];
    if (path.startsWith('/users')) return [{ label: 'Staff Management' }];
    if (path.startsWith('/audit-logs')) return [{ label: 'Audit Logs' }];
    return [{ label: 'Home' }];
  };

  const breadcrumbs = getBreadcrumbs();

  return (
    <>
      {/* Top Navbar Row with Horizontal Quick Links matching Screenshots 1, 2, 8, 9, 10 */}
      <header className="topbar-wrapper">
        <div className="d-flex align-items-center gap-3">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={onToggleSidebar}
            aria-label="Toggle Sidebar"
            title="Toggle Menu"
          >
            <i className="bi bi-list fs-5"></i>
          </button>

          {!isMechanic && !isStorekeeper && (
            <nav className="d-none d-lg-flex align-items-center gap-4" style={{ fontSize: '0.88rem' }}>
              <Link
                href="/customer-service"
                className={`text-decoration-none ${
                  isPathActive('/customer-service') ? 'text-primary fw-semibold' : 'text-secondary'
                }`}
              >
                Customer Service
              </Link>
              <Link
                href="/job-cards"
                className={`text-decoration-none ${
                  isPathActive('/job-cards') ? 'text-primary fw-semibold' : 'text-secondary'
                }`}
              >
                Active Cards
              </Link>
              <Link
                href="/job-cards/terminated"
                className={`text-decoration-none ${
                  isPathActive('/job-cards/terminated') ? 'text-primary fw-semibold' : 'text-secondary'
                }`}
              >
                Terminated Cards
              </Link>
              {['ADMIN', 'MANAGER'].includes(role) && (
                <Link
                  href="/proforma/new"
                  className={`text-decoration-none ${
                    isPathActive('/proforma/new') ? 'text-primary fw-semibold' : 'text-secondary'
                  }`}
                >
                  New Proforma
                </Link>
              )}
            </nav>
          )}
        </div>

        <div className="d-flex align-items-center gap-2">
          <div className="dropdown">
            <button
              className="btn btn-sm btn-light border dropdown-toggle d-flex align-items-center gap-2"
              type="button"
              data-bs-toggle="dropdown"
              aria-expanded="false"
            >
              <div
                className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center"
                style={{ width: 28, height: 28, fontSize: '0.8rem' }}
              >
                {user?.fullName ? user.fullName[0].toUpperCase() : 'U'}
              </div>
              <div className="text-start d-none d-md-block" style={{ lineHeight: 1.1 }}>
                <div className="fw-semibold" style={{ fontSize: '0.8rem' }}>
                  {user?.fullName || 'Guest User'}
                </div>
                <span className="badge bg-secondary-subtle text-secondary" style={{ fontSize: '0.65rem' }}>
                  {user?.role || 'STAFF'}
                </span>
              </div>
            </button>
            <ul className="dropdown-menu dropdown-menu-end shadow-sm">
              <li>
                <div className="dropdown-item-text">
                  <small className="text-muted d-block">Signed in as</small>
                  <strong>{user?.username}</strong>
                </div>
              </li>
              <li>
                <hr className="dropdown-divider" />
              </li>
              <li>
                <button
                  className="dropdown-item text-danger d-flex align-items-center gap-2"
                  onClick={logout}
                >
                  <i className="bi bi-box-arrow-right"></i>
                  Sign out
                </button>
              </li>
            </ul>
          </div>
        </div>
      </header>

      {/* Secondary Breadcrumb Sub-bar matching Screenshots 1, 2, 8, 10 */}
      <div
        className="px-4 py-2 bg-white border-bottom no-print"
        style={{ fontSize: '0.84rem' }}
      >
        <nav aria-label="breadcrumb">
          <ol className="breadcrumb mb-0">
            <li className="breadcrumb-item">
              <Link href="/dashboard" className="text-decoration-none text-primary">
                Home
              </Link>
            </li>
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <li
                  key={crumb.label}
                  className={`breadcrumb-item ${isLast ? 'active text-secondary' : ''}`}
                  aria-current={isLast ? 'page' : undefined}
                >
                  {crumb.href && !isLast ? (
                    <Link href={crumb.href} className="text-decoration-none text-primary">
                      {crumb.label}
                    </Link>
                  ) : (
                    crumb.label
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </>
  );
};

export default Navbar;
