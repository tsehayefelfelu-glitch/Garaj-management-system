import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import axios from 'axios';
import { useAuth } from '@/context/AuthContext';

interface PrintRequest {
  id: string;
  requestNumber: string;
  requestedBy: string;
  supplierName?: string | null;
  priority: string;
  status: string;
  requestDate: string;
  totalEstimatedAmount: number;
  notes?: string | null;
  items: Array<{
    partNumber?: string | null;
    partName: string;
    category?: string | null;
    unit: string;
    requestedQty: number;
    estimatedUnitPrice: number;
    totalEstimatedPrice: number;
    remarks?: string | null;
  }>;
}

export default function PurchaseRequestPrintPage() {
  const router = useRouter();
  const { id } = router.query;
  const { token, loading: authLoading } = useAuth();
  const [request, setRequest] = useState<PrintRequest | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id || authLoading || !token) return;
    axios.get(`/api/purchase-requests/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(({ data }) => setRequest(data))
      .catch((err) => setError(err.response?.data?.error || 'Unable to load purchase request'));
  }, [id, authLoading, token]);

  if (error) return <div className="alert alert-danger m-4">{error}</div>;
  if (!authLoading && !token) return <div className="alert alert-warning m-4">Please sign in to view this purchase request.</div>;
  if (!request) return <div className="text-center py-5">Preparing purchase request...</div>;

  const garageName = process.env.NEXT_PUBLIC_GARAGE_NAME || 'Wise Digital Motors Engineering';
  const tin = process.env.NEXT_PUBLIC_TIN || '0033301934';
  const phone = process.env.NEXT_PUBLIC_PHONE || '011-465 15 53';
  const fax = process.env.NEXT_PUBLIC_FAX || '011-466 14 46';

  return (
    <>
      <Head>
        <title>Purchase Request - {request.requestNumber}</title>
        <style>{`
          @page { size: A4 portrait; margin: 8mm; }
          body { background: #e5e7eb; }
          .purchase-print {
            width: 194mm; min-height: 281mm; margin: 12px auto; padding: 8mm;
            box-sizing: border-box; background: #fff; color: #111;
            font: 9px Arial, sans-serif;
          }
          .purchase-print table { width: 100%; border-collapse: collapse; }
          .purchase-print th, .purchase-print td { border: 1px solid #444; padding: 4px 3px; vertical-align: top; }
          .purchase-print th { text-align: center; background: #f1f3f5; }
          .purchase-print .logo-circle {
            width: 58px; height: 58px; border: 2px solid #333; border-radius: 50%;
            display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700;
          }
          .signature-line { border-bottom: 1px solid #333; height: 32px; }
          @media print {
            body { background: #fff !important; }
            .no-print { display: none !important; }
            .purchase-print { width: 100%; min-height: 0; margin: 0; padding: 0; }
          }
        `}</style>
      </Head>
      <div className="no-print d-flex justify-content-between align-items-center p-3 bg-light">
        <button className="btn btn-outline-secondary btn-sm" onClick={() => router.back()}>Back</button>
        <button className="btn btn-primary btn-sm" onClick={() => window.print()}><i className="bi bi-printer me-1"></i>Print A4 Sheet</button>
      </div>
      <main className="purchase-print">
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
            <div>Phone: {phone} &nbsp; | &nbsp; Fax: {fax} &nbsp; | &nbsp; TIN: {tin}</div>
          </div>
          <div className="text-end small">Store<br />Purchasing</div>
        </header>

        <h5 className="text-center fw-bold mb-3">PURCHASE REQUEST / የዕቃ መግዣ መጠየቂያ</h5>
        <section className="row g-2 mb-3">
          <div className="col-6"><strong>Request No:</strong> {request.requestNumber}</div>
          <div className="col-6"><strong>Date:</strong> {new Date(request.requestDate).toLocaleDateString()}</div>
          <div className="col-6"><strong>Priority:</strong> {request.priority}</div>
          <div className="col-6"><strong>Requested By:</strong> {request.requestedBy}</div>
          <div className="col-6"><strong>Supplier / Vendor:</strong> {request.supplierName || '________________'}</div>
          <div className="col-6"><strong>Status:</strong> {request.status}</div>
        </section>

        <table>
          <thead>
            <tr>
              <th>S/N</th><th>Part Number</th><th>Description / Part Name</th><th>Category</th>
              <th>Unit</th><th>Qty</th><th>Est. Unit Price</th><th>Total Est. Price</th><th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {request.items.map((item, index) => (
              <tr key={`${item.partNumber || item.partName}-${index}`}>
                <td className="text-center">{index + 1}</td>
                <td>{item.partNumber || '-'}</td>
                <td>{item.partName}</td>
                <td>{item.category || '-'}</td>
                <td>{item.unit}</td>
                <td className="text-end">{item.requestedQty}</td>
                <td className="text-end">{item.estimatedUnitPrice.toLocaleString()}</td>
                <td className="text-end">{item.totalEstimatedPrice.toLocaleString()}</td>
                <td>{item.remarks || ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={7} className="text-end fw-bold">Total Estimated Amount (ETB)</td><td className="text-end fw-bold">{request.totalEstimatedAmount.toLocaleString()}</td><td></td></tr>
          </tfoot>
        </table>

        <div className="mt-3"><strong>Notes:</strong> {request.notes || '—'}</div>
        <div className="row g-4 mt-4 text-center">
          {['Requested By', 'Storekeeper / Checked By', 'Approved By'].map((label) => (
            <div className="col-4" key={label}><div className="signature-line"></div><div className="mt-1">{label}</div></div>
          ))}
        </div>
      </main>
    </>
  );
}
