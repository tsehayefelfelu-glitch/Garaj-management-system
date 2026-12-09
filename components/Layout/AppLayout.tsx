import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '@/context/AuthContext';
import Sidebar from './Sidebar';
import Navbar from './Navbar';

interface AppLayoutProps {
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, loading } = useAuth();
  const router = useRouter();

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen((open) => !open);
    } else {
      setSidebarCollapsed((collapsed) => !collapsed);
    }
  };

  // If on login page or print pages, don't wrap with sidebar/navbar
  const isPlainPage = router.pathname === '/login' || router.pathname.includes('/print');

  useEffect(() => {
    if (!loading && !user && !isPlainPage) {
      router.push('/login');
    }
  }, [loading, user, isPlainPage, router]);

  if (isPlainPage) {
    return <main>{children}</main>;
  }

  if (loading) {
    return (
      <div className="d-flex align-items-center justify-content-center min-vh-100 bg-light">
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="mt-2 text-muted fw-semibold">Loading Wise Digital Garage System...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`d-flex app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar isOpen={sidebarOpen} />
      <div className="main-wrapper flex-grow-1">
        <Navbar onToggleSidebar={handleToggleSidebar} />
        <main className="content-body">{children}</main>
        <footer className="px-4 py-3 bg-white border-top small text-secondary d-flex justify-content-between align-items-center no-print">
          <span>
            <strong className="text-primary">
              {process.env.NEXT_PUBLIC_GARAGE_NAME || 'Wise Digital Motors Engineering'}
            </strong>{' '}
            &copy; {new Date().getFullYear()}
          </span>
          <span className="text-muted">Workshop &amp; Fleet Operations</span>
        </footer>
      </div>
    </div>
  );
};

export default AppLayout;
