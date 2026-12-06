import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';

export default function CustomerCreditsPage() {
  const { toast } = useToast();
  const [creditCards, setCreditCards] = useState<any[]>([]);
  const [credits, setCredits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    fetchCredits();
  }, []);

  const fetchCredits = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/credits');
      if (Array.isArray(res.data)) {
        setCredits(res.data);
        setCreditCards([]);
      } else {
        setCredits(res.data.credits || []);
        setCreditCards(res.data.creditCards || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleQuotationSent = async (card: any) => {
    try {
      await axios.post('/api/credits', {
        action: 'TOGGLE_QUOTATION',
        jobCardId: card.id,
        quotationSent: !card.quotationSent,
      });
      toast.success(
        !card.quotationSent
          ? `Quotation marked as Sent for Card ${card.cardNumber}`
          : `Quotation status reset for Card ${card.cardNumber}`
      );
      fetchCredits();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update quotation status');
    }
  };

  const handleMarkPaid = async (card: any) => {
    try {
      await axios.post('/api/credits', {
        action: 'MARK_CARD_PAID',
        jobCardId: card.id,
      });
      toast.success(`Card ${card.cardNumber} marked as PAID`);
      fetchCredits();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to mark paid');
    }
  };

  const filteredCards = creditCards.filter((jc) => {
    const s = searchTerm.toLowerCase().trim();
    if (!s) return true;
    return (
      (jc.customer?.name || '').toLowerCase().includes(s) ||
      (jc.cardNumber || '').toLowerCase().includes(s) ||
      (jc.vehicle?.plateNumber || '').toLowerCase().includes(s)
    );
  });

  const handleExportCSV = () => {
    const rowsSource =
      selectedIds.length > 0
        ? filteredCards.filter((c) => selectedIds.includes(c.id))
        : filteredCards;

    const headers = ['No.,Customer Name,Card Number,Payment Date,Plate Number,Amount,Paid,Quotation Sent'];
    const rows = rowsSource.map((jc, i) => {
      const payDate = (jc.closedDate || jc.entryDate)
        ? new Date(jc.closedDate || jc.entryDate).toISOString().slice(0, 10)
        : '';
      return [
        i + 1,
        `"${(jc.customer?.name || '').replace(/"/g, '""')}"`,
        jc.skipCardNumber ? 'Skipped' : jc.cardNumber,
        payDate,
        jc.vehicle?.plateNumber || 'Skipped',
        (jc.grandTotal || 0).toFixed(2),
        jc.paymentStatus === 'PAID' ? 'Paid' : 'Unpaid',
        jc.quotationSent ? 'Yes' : 'No',
      ].join(',');
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Customer_Credits_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <>
      <Head>
        <title>Customer Credits | Wise Digital Garage System</title>
      </Head>

      <div className="container-fluid p-0">
        {/* Credits & Quotations Table matching Screenshot 11 */}
        <div className="border rounded-1 bg-white p-4" style={{ borderColor: '#d1d5db' }}>
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <button
              type="button"
              className="btn btn-success btn-sm px-3 fw-semibold"
              onClick={handleExportCSV}
            >
              Export
            </button>

            <div className="d-flex align-items-center gap-2">
              <label className="small text-secondary mb-0">Search:</label>
              <input
                type="text"
                className="form-control form-control-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ width: '210px' }}
              />
            </div>
          </div>

          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.86rem' }}>
              <thead style={{ borderBottom: '2px solid #94a3b8' }}>
                <tr>
                  <th style={{ width: '35px' }}></th>
                  <th style={{ width: '50px' }}>No.</th>
                  <th>Customer Name</th>
                  <th>Card Number</th>
                  <th>Payment Date</th>
                  <th>Plate Number</th>
                  <th>Amount</th>
                  <th>Paid</th>
                  <th className="text-end" style={{ width: '180px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      <div className="spinner-border spinner-border-sm text-primary me-2"></div>
                      Loading Customer Credits...
                    </td>
                  </tr>
                ) : filteredCards.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      No credit or unpaid job card records found.
                    </td>
                  </tr>
                ) : (
                  filteredCards.map((jc, idx) => {
                    const payDate = (jc.closedDate || jc.entryDate)
                      ? new Date(jc.closedDate || jc.entryDate).toISOString().slice(0, 10)
                      : '';
                    const inv = jc.invoices?.[0];
                    const printHref = inv ? `/invoices/${inv.id}/print` : `/job-cards/${jc.id}/print`;
                    const isPaid = jc.paymentStatus === 'PAID';
                    return (
                      <tr key={jc.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td>
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={selectedIds.includes(jc.id)}
                            onChange={() => toggleSelect(jc.id)}
                          />
                        </td>
                        <td>{idx + 1}</td>
                        <td className="fw-medium text-dark">{jc.customer?.name || '-'}</td>
                        <td>{jc.skipCardNumber ? 'Skipped' : jc.cardNumber}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{payDate}</td>
                        <td>{jc.vehicle?.plateNumber || 'Skipped'}</td>
                        <td>
                          {(jc.grandTotal || 0).toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td>
                          <span className={isPaid ? 'text-success fw-semibold' : 'text-secondary'}>
                            {isPaid ? 'Paid' : 'Unpaid'}
                          </span>
                          {!isPaid && (
                            <button
                              type="button"
                              className="btn btn-link btn-sm p-0 ms-2 text-primary text-decoration-none"
                              onClick={() => handleMarkPaid(jc)}
                              title="Mark as Paid"
                            >
                              (Settle)
                            </button>
                          )}
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex flex-column gap-1" style={{ width: '125px' }}>
                            <button
                              type="button"
                              className={`btn btn-sm fw-semibold ${
                                jc.quotationSent ? 'btn-outline-success' : 'btn-success'
                              }`}
                              onClick={() => handleToggleQuotationSent(jc)}
                            >
                              {jc.quotationSent ? '✓ Quotation Sent' : 'Quotation Sent'}
                            </button>
                            <Link
                              href={printHref}
                              target="_blank"
                              className="btn btn-info text-white btn-sm fw-semibold"
                            >
                              Print Quotation
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {credits.length > 0 && (
            <div className="mt-3 pt-2 border-top small text-secondary d-flex justify-content-between">
              <span>
                Total Outstanding Ledger: ETB{' '}
                {credits.reduce((s, c) => s + (c.remainingDue || 0), 0).toLocaleString()}
              </span>
              <span>{filteredCards.length} credit card(s) shown</span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
