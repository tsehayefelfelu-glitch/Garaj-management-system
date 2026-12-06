import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { useToast, confirmModal } from '@/context/ToastContext';

interface ProformaListViewProps {
  pageTitle: string;
  fixedStatus?: 'ACTIVE' | 'CONVERTED' | 'TERMINATED';
}

const ITEMS_PER_PAGE = 10;

export const ProformaListView: React.FC<ProformaListViewProps> = ({ pageTitle, fixedStatus }) => {
  const { toast } = useToast();
  const [proformas, setProformas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>(fixedStatus || 'ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setStatusFilter(fixedStatus || 'ALL');
    setCurrentPage(1);
    fetchProformas();
  }, [fixedStatus]);

  const fetchProformas = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/proformas', {
        params: fixedStatus ? { status: fixedStatus } : undefined,
      });
      setProformas(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleConvert = async (proformaId: string) => {
    const ok = await confirmModal(
      'Convert this Proforma into an Active Job Card? All services and parts will be copied to the new card.',
      'Convert to Job Card',
      'info',
      'Yes, Convert Now',
      'Cancel'
    );
    if (!ok) return;

    try {
      const res = await axios.post(`/api/proformas/${proformaId}/convert`, {});
      toast.success(`Converted to Job Card ${res.data.jobCard.cardNumber}!`);
      fetchProformas();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to convert proforma');
    }
  };

  const handleTerminate = async (proformaId: string, pNum: string) => {
    const ok = await confirmModal(
      `Mark Proforma "${pNum}" as Terminated?`,
      'Terminate Proforma',
      'warning',
      'Yes, Terminate',
      'Cancel'
    );
    if (!ok) return;

    try {
      await axios.put(`/api/proformas/${proformaId}`, { status: 'TERMINATED' });
      toast.success(`Proforma ${pNum} marked as Terminated.`);
      fetchProformas();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to terminate proforma');
    }
  };

  const handleDeleteProforma = async (pId: string, pNum: string) => {
    const ok = await confirmModal(
      `Are you sure you want to delete Proforma "${pNum}"?`,
      'Delete Proforma',
      'error',
      'Yes, Delete Proforma',
      'Cancel'
    );
    if (!ok) return;

    try {
      await axios.delete(`/api/proformas/${pId}`);
      toast.success(`Proforma ${pNum} deleted successfully`);
      fetchProformas();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete proforma');
    }
  };

  const filteredProformas = proformas.filter((p) => {
    const effectiveStatus = fixedStatus || statusFilter;
    const matchesStatus = effectiveStatus === 'ALL' || p.status === effectiveStatus;
    const s = searchTerm.toLowerCase().trim();
    if (!s) return matchesStatus;

    const itemMatch = p.items?.some((i: any) =>
      (i.description || '').toLowerCase().includes(s)
    );
    const matchesSearch =
      (p.proformaNumber || '').toLowerCase().includes(s) ||
      (p.customer?.name || '').toLowerCase().includes(s) ||
      (p.insuranceCompany || '').toLowerCase().includes(s) ||
      (p.vehicle?.plateNumber || '').toLowerCase().includes(s) ||
      itemMatch;

    return matchesStatus && matchesSearch;
  });

  const totalPages = Math.max(1, Math.ceil(filteredProformas.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginated = filteredProformas.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handleCopy = () => {
    const text = filteredProformas
      .map((p, i) => {
        const dateStr = (p.proformaDate || p.createdAt)
          ? new Date(p.proformaDate || p.createdAt).toISOString().slice(0, 10)
          : '';
        return `${i + 1}\t${p.proformaNumber}\t${p.customer?.name || ''}\t${
          p.vehicle?.plateNumber || 'Skipped'
        }\t${dateStr}\t${p.grandTotal}\t${p.status}`;
      })
      .join('\n');
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${filteredProformas.length} proforma record(s) to clipboard`);
  };

  const handleExportCSV = () => {
    const headers = ['No,Proforma Number,Customer,Plate Number,Date,Delivery Days,Grand Total,Status'];
    const rows = filteredProformas.map((p, i) => {
      const dateStr = (p.proformaDate || p.createdAt)
        ? new Date(p.proformaDate || p.createdAt).toISOString().slice(0, 10)
        : '';
      return [
        i + 1,
        p.proformaNumber,
        `"${(p.insuranceCompany || p.customer?.name || '').replace(/"/g, '""')}"`,
        p.vehicle?.plateNumber || 'Skipped',
        dateStr,
        p.deliveryDays ?? 0,
        p.grandTotal,
        p.status,
      ].join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${pageTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const startEntry = filteredProformas.length === 0 ? 0 : startIndex + 1;
  const endEntry = Math.min(startIndex + ITEMS_PER_PAGE, filteredProformas.length);

  return (
    <>
      <Head>
        <title>{pageTitle} | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        <div className="border rounded-1" style={{ backgroundColor: '#fff', borderColor: '#d1d5db' }}>
          <div
            className="px-4 py-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
            style={{ backgroundColor: '#ebedf0', borderBottom: '1px solid #d1d5db' }}
          >
            <h6 className="fw-semibold mb-0 text-dark">{pageTitle}</h6>
            <Link href="/proforma/new" className="btn btn-primary btn-sm px-3 fw-semibold">
              + New Proforma
            </Link>
          </div>

          <div className="p-4">
            {/* Filter & Toolbar */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print">
              <div className="d-flex flex-wrap align-items-center gap-2">
                {!fixedStatus && (
                  <div className="btn-group btn-group-sm">
                    {['ALL', 'ACTIVE', 'CONVERTED', 'TERMINATED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`btn ${statusFilter === st ? 'btn-primary' : 'btn-outline-secondary'}`}
                        onClick={() => {
                          setStatusFilter(st);
                          setCurrentPage(1);
                        }}
                      >
                        {st === 'ALL'
                          ? `All (${proformas.length})`
                          : `${st.charAt(0) + st.slice(1).toLowerCase()} (${
                              proformas.filter((p) => p.status === st).length
                            })`}
                      </button>
                    ))}
                  </div>
                )}

                <div className="btn-group btn-group-sm">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    style={{ borderColor: '#cbd5e1', color: '#334155', backgroundColor: '#f8fafc' }}
                    onClick={handleCopy}
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    style={{ borderColor: '#cbd5e1', color: '#334155', backgroundColor: '#f8fafc' }}
                    onClick={handleExportCSV}
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    style={{ borderColor: '#cbd5e1', color: '#334155', backgroundColor: '#f8fafc' }}
                    onClick={() => window.print()}
                  >
                    Print
                  </button>
                </div>
              </div>

              <div className="d-flex align-items-center gap-2">
                <label className="small text-secondary mb-0">Search:</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Proforma #, customer, plate..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{ width: '210px' }}
                />
              </div>
            </div>

            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.86rem' }}>
                <thead style={{ borderBottom: '2px solid #94a3b8' }}>
                  <tr>
                    <th style={{ width: '45px' }}>No</th>
                    <th>Proforma Number</th>
                    <th>Customer</th>
                    <th>Vehicle</th>
                    <th>Date</th>
                    <th style={{ minWidth: '200px' }}>Services / Items</th>
                    <th>Grand Total</th>
                    <th>Status</th>
                    <th className="text-end no-print">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4 text-muted">
                        <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                        Loading Proformas...
                      </td>
                    </tr>
                  ) : paginated.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4 text-muted">
                        No proforma records found.
                      </td>
                    </tr>
                  ) : (
                    paginated.map((p, idx) => {
                      const dateStr = (p.proformaDate || p.createdAt)
                        ? new Date(p.proformaDate || p.createdAt).toISOString().slice(0, 10)
                        : '';
                      const convertedCard = p.jobCards?.[0];
                      return (
                        <tr key={p.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td>{startIndex + idx + 1}</td>
                          <td className="fw-semibold text-dark">{p.proformaNumber}</td>
                          <td>{p.insuranceCompany || p.customer?.name || '-'}</td>
                          <td>{p.vehicle?.plateNumber || 'Skipped'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{dateStr}</td>
                          <td>
                            {p.items && p.items.length > 0 ? (
                              <ul className="mb-0 ps-3" style={{ lineHeight: 1.4 }}>
                                {p.items.map((it: any) => (
                                  <li key={it.id}>
                                    {it.description}
                                    {it.itemType === 'REPLACE' ? ` (Qty ${it.quantity})` : ''}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-muted small">-</span>
                            )}
                          </td>
                          <td className="fw-semibold text-primary">
                            ETB {(p.grandTotal || 0).toLocaleString()}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                p.status === 'ACTIVE'
                                  ? 'bg-warning text-dark'
                                  : p.status === 'CONVERTED'
                                  ? 'bg-success'
                                  : 'bg-secondary'
                              }`}
                            >
                              {p.status}
                            </span>
                            {convertedCard && (
                              <div className="small mt-1">
                                <Link
                                  href={`/job-cards/${convertedCard.id}`}
                                  className="text-decoration-none text-primary fw-semibold"
                                >
                                  Card: {convertedCard.cardNumber}
                                </Link>
                              </div>
                            )}
                          </td>
                          <td className="text-end no-print">
                            <div className="btn-group btn-group-sm">
                              <Link
                                href={`/proforma/${p.id}/print`}
                                className="btn btn-outline-secondary"
                                title="Print Proforma"
                                target="_blank"
                              >
                                <i className="bi bi-printer me-1"></i>Print
                              </Link>
                              {p.status === 'ACTIVE' && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={() => handleConvert(p.id)}
                                    title="Convert to Active Job Card"
                                  >
                                    <i className="bi bi-arrow-repeat me-1"></i>Convert
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline-warning text-dark"
                                    onClick={() => handleTerminate(p.id, p.proformaNumber)}
                                    title="Terminate Proforma"
                                  >
                                    Terminate
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                className="btn btn-danger"
                                onClick={() => handleDeleteProforma(p.id, p.proformaNumber)}
                                title="Delete Proforma"
                              >
                                <i className="bi bi-trash-fill"></i>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 pt-2 border-top small text-secondary no-print">
              <div>
                Showing {startEntry} to {endEntry} of {filteredProformas.length} entries
              </div>
              <div className="d-flex align-items-center gap-1">
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none text-secondary"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    type="button"
                    className={`btn btn-sm ${
                      pg === safePage
                        ? 'btn-light border fw-semibold text-dark'
                        : 'btn-link text-decoration-none text-secondary'
                    }`}
                    onClick={() => setCurrentPage(pg)}
                  >
                    {pg}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none text-secondary"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default ProformaListView;
