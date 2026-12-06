import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';
import { useToast, confirmModal } from '@/context/ToastContext';

const ITEMS_PER_PAGE = 10;

export default function ActiveJobCardsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const isMechanic = user?.role === 'MECHANIC';
  const [jobCards, setJobCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    fetchJobCards();
  }, []);

  const fetchJobCards = async () => {
    try {
      const res = await axios.get('/api/job-cards', { params: { status: 'ACTIVE' } });
      setJobCards(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteJobCard = async (jcId: string, cardNum: string) => {
    const ok = await confirmModal(
      `Are you sure you want to delete Job Card "${cardNum}"? Any requisitioned parts will be automatically refunded back to inventory.`,
      'Delete Job Card',
      'error',
      'Yes, Delete Job Card',
      'Cancel'
    );
    if (!ok) return;

    try {
      await axios.delete(`/api/job-cards/${jcId}`);
      toast.success(`Job Card ${cardNum} deleted and parts restored to store.`);
      fetchJobCards();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to delete Job Card');
    }
  };

  const filteredCards = jobCards.filter((jc) => {
    const s = searchTerm.toLowerCase().trim();
    if (!s) return true;
    const serviceMatch = jc.services?.some((srv: any) =>
      (srv.description || '').toLowerCase().includes(s)
    );
    return (
      (jc.cardNumber || '').toLowerCase().includes(s) ||
      (jc.customer?.name || '').toLowerCase().includes(s) ||
      (jc.vehicle?.plateNumber || '').toLowerCase().includes(s) ||
      (jc.entryDate ? new Date(jc.entryDate).toISOString().slice(0, 10) : '').includes(s) ||
      serviceMatch
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredCards.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedCards = filteredCards.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handleCopy = () => {
    const text = filteredCards
      .map((jc, i) => {
        const srvList = jc.services?.map((s: any) => s.description).join('; ') || '';
        const dateStr = jc.entryDate ? new Date(jc.entryDate).toISOString().slice(0, 10) : '';
        return `${i + 1}\t${jc.skipCardNumber ? 'Skipped' : jc.cardNumber}\t${jc.customer?.name || ''}\t${
          jc.vehicle?.plateNumber || 'Skipped'
        }\t${dateStr}\t${srvList}\tNew`;
      })
      .join('\n');
    navigator.clipboard.writeText(text);
    toast.success(`Copied ${filteredCards.length} active job card(s) to clipboard`);
  };

  const handleExportCSV = () => {
    const headers = ['No,Card Number,Customer,Vehicle,Entry Date,Services,Status'];
    const rows = filteredCards.map((jc, i) => {
      const srvList = (jc.services?.map((s: any) => s.description).join(' | ') || '').replace(/"/g, '""');
      const dateStr = jc.entryDate ? new Date(jc.entryDate).toISOString().slice(0, 10) : '';
      return [
        i + 1,
        jc.skipCardNumber ? 'Skipped' : jc.cardNumber,
        `"${(jc.customer?.name || '').replace(/"/g, '""')}"`,
        jc.vehicle?.plateNumber || 'Skipped',
        dateStr,
        `"${srvList}"`,
        'New',
      ].join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Active_Job_Cards_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const startEntry = filteredCards.length === 0 ? 0 : startIndex + 1;
  const endEntry = Math.min(startIndex + ITEMS_PER_PAGE, filteredCards.length);

  return (
    <>
      <Head>
        <title>{isMechanic ? 'My Assigned Cards' : 'Active Job Cards'} | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        {/* Card matching Screenshots 8 & 9 */}
        <div className="border rounded-1" style={{ backgroundColor: '#fff', borderColor: '#d1d5db' }}>
          <div
            className="px-4 py-3 d-flex justify-content-between align-items-center"
            style={{ backgroundColor: '#ebedf0', borderBottom: '1px solid #d1d5db' }}
          >
            <h6 className="fw-semibold mb-0 text-dark">
              {isMechanic ? 'My Assigned Job Cards' : 'Job Cards'}
            </h6>
          </div>

          <div className="p-4">
            {/* Toolbar: Copy / CSV / Print + Search */}
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 no-print">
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

              <div className="d-flex align-items-center gap-2">
                <label className="small text-secondary mb-0">Search:</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  style={{ width: '200px' }}
                />
              </div>
            </div>

            {/* Table matching Screenshots 8 & 9 exact columns */}
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.86rem' }}>
                <thead style={{ borderBottom: '2px solid #94a3b8' }}>
                  <tr>
                    <th style={{ width: '50px' }}>No</th>
                    <th>Card Number</th>
                    <th>Customer</th>
                    <th>Vehicle</th>
                    <th>Entry Date</th>
                    <th style={{ minWidth: '220px' }}>Services</th>
                    <th>Status</th>
                    <th className="text-center no-print" style={{ width: '130px' }}>
                      {isMechanic ? 'Actions' : 'Card Actions'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                        Loading job cards...
                      </td>
                    </tr>
                  ) : paginatedCards.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        No job cards found matching your query.
                      </td>
                    </tr>
                  ) : (
                    paginatedCards.map((jc, idx) => {
                      const entryDateStr = jc.entryDate
                        ? new Date(jc.entryDate).toISOString().slice(0, 10)
                        : '';
                      return (
                        <tr key={jc.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td>{startIndex + idx + 1}</td>
                          <td className="text-dark">
                            {jc.skipCardNumber ? 'Skipped' : jc.cardNumber}
                          </td>
                          <td>{jc.customer?.name || '-'}</td>
                          <td>{jc.vehicle?.plateNumber || 'Skipped'}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{entryDateStr}</td>
                          <td>
                            {jc.services && jc.services.length > 0 ? (
                              <ul className="mb-0 ps-3" style={{ lineHeight: 1.45 }}>
                                {jc.services.map((srv: any) => (
                                  <li key={srv.id || srv.description}>{srv.description}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-muted small">-</span>
                            )}
                          </td>
                          <td>New</td>
                          <td className="text-center no-print">
                            <div className="d-inline-flex gap-1">
                              <Link
                                href={`/job-cards/${jc.id}`}
                                className="btn btn-success btn-sm"
                                title={isMechanic ? 'View Assigned Tasks' : 'Operations, Parts & Terminate'}
                                style={{ padding: '4px 8px' }}
                              >
                                <i className="bi bi-gear-fill"></i>
                              </Link>
                              {!isMechanic && (
                                <>
                                  <Link
                                    href={`/job-cards/${jc.id}/edit`}
                                    className="btn btn-warning text-white btn-sm"
                                    title="Edit Card"
                                    style={{ padding: '4px 8px' }}
                                  >
                                    <i className="bi bi-pencil-square"></i>
                                  </Link>
                                  <button
                                    type="button"
                                    className="btn btn-danger btn-sm"
                                    onClick={() => handleDeleteJobCard(jc.id, jc.cardNumber)}
                                    title="Delete Card"
                                    style={{ padding: '4px 8px' }}
                                  >
                                    <i className="bi bi-trash-fill"></i>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer & Pagination matching Screenshot 9 */}
            <div className="d-flex flex-wrap justify-content-between align-items-center mt-3 pt-2 border-top small text-secondary no-print">
              <div>
                Showing {startEntry} to {endEntry} of {filteredCards.length} entries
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
}
