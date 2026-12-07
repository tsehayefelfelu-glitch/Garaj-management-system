import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';

interface RequestItem {
  id?: string;
  partNumber: string;
  partName: string;
  category: string;
  unit: string;
  currentStock: number;
  requestedQty: number;
  estimatedUnitPrice: number;
  remarks: string;
}

interface PurchaseRequest {
  id: string;
  requestNumber: string;
  requestedBy: string;
  supplierName?: string | null;
  priority: string;
  status: string;
  requestDate: string;
  totalEstimatedAmount: number;
  notes?: string | null;
  items: RequestItem[];
}

interface CatalogPart {
  key: string;
  source: 'Front' | 'Warehouse';
  partNumber: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  lowStockAlert: number;
  buyingPrice: number;
}

const blankItem = (): RequestItem => ({
  partNumber: '',
  partName: '',
  category: '',
  unit: 'Pcs',
  currentStock: 0,
  requestedQty: 1,
  estimatedUnitPrice: 0,
  remarks: '',
});

export default function PurchaseRequestsPage() {
  const { toast } = useToast();
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [catalog, setCatalog] = useState<CatalogPart[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [editing, setEditing] = useState<PurchaseRequest | null>(null);
  const [items, setItems] = useState<RequestItem[]>([blankItem()]);
  const [supplierName, setSupplierName] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [requestDate, setRequestDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [receiving, setReceiving] = useState<PurchaseRequest | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchRequests = async () => {
    try {
      const { data } = await axios.get('/api/purchase-requests', {
        params: { status: statusFilter, search: search || undefined },
      });
      setRequests(data);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load purchase requests');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => void fetchRequests(), 250);
    return () => window.clearTimeout(timer);
  }, [statusFilter, search]);

  useEffect(() => {
    Promise.all([axios.get('/api/inventory'), axios.get('/api/warehouse')])
      .then(([inventory, warehouse]) => {
        const mapPart = (part: any, source: 'Front' | 'Warehouse'): CatalogPart => ({
          key: `${source}-${part.partNumber}`,
          source,
          partNumber: part.partNumber,
          name: part.name,
          category: part.category || '',
          unit: part.unit || 'Pcs',
          quantity: part.quantity,
          lowStockAlert: part.lowStockAlert,
          buyingPrice: part.buyingPrice || 0,
        });
        const parts = [
          ...inventory.data.map((part: any) => mapPart(part, 'Front')),
          ...warehouse.data.items.map((part: any) => mapPart(part, 'Warehouse')),
        ];
        setCatalog(parts);
      })
      .catch((error: any) => {
        toast.error(error.response?.data?.error || 'Failed to load stock catalog');
      });
  }, []);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.requestedQty * item.estimatedUnitPrice, 0),
    [items]
  );

  const resetEditor = () => {
    setShowEditor(false);
    setEditing(null);
    setItems([blankItem()]);
    setSupplierName('');
    setPriority('NORMAL');
    setRequestDate(new Date().toISOString().slice(0, 10));
    setNotes('');
  };

  const openNew = () => {
    resetEditor();
    setShowEditor(true);
  };

  const openEdit = (request: PurchaseRequest) => {
    setEditing(request);
    setItems(request.items.map((item) => ({ ...item })));
    setSupplierName(request.supplierName || '');
    setPriority(request.priority);
    setRequestDate(new Date(request.requestDate).toISOString().slice(0, 10));
    setNotes(request.notes || '');
    setShowEditor(true);
  };

  const updateItem = (index: number, patch: Partial<RequestItem>) => {
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const addCatalogItem = (catalogKey: string) => {
    const part = catalog.find((row) => row.key === catalogKey);
    if (!part) return;
    setItems((current) => [
      ...current,
      {
        ...blankItem(),
        partNumber: part.partNumber,
        partName: part.name,
        category: part.category,
        unit: part.unit,
        currentStock: part.quantity,
        estimatedUnitPrice: part.buyingPrice,
      },
    ]);
  };

  const loadLowStock = () => {
    const lowItems = catalog.filter((part) => part.quantity <= part.lowStockAlert);
    const grouped = new Map<string, CatalogPart[]>();
    for (const part of lowItems) {
      grouped.set(part.partNumber, [...(grouped.get(part.partNumber) || []), part]);
    }
    const suggested = Array.from(grouped.values()).map((partsForCode) => {
      const part = partsForCode[0];
      const currentStock = partsForCode.reduce((sum, row) => sum + row.quantity, 0);
      return {
        ...blankItem(),
        partNumber: part.partNumber,
        partName: part.name,
        category: part.category,
        unit: part.unit,
        currentStock,
        requestedQty: Math.max(1, Math.max(...partsForCode.map((row) => row.lowStockAlert)) - currentStock),
        estimatedUnitPrice: part.buyingPrice,
        remarks: 'Auto-loaded: low stock',
      };
    });
    if (suggested.length === 0) {
      toast.info('No low-stock items were found');
      return;
    }
    setItems((current) => {
      const existing = new Set(current.map((item) => item.partNumber).filter(Boolean));
      const newItems = suggested.filter((item) => !existing.has(item.partNumber));
      if (newItems.length === 0) toast.info('Low-stock items are already in this request');
      return current.filter((item) => item.partName.trim()).concat(newItems);
    });
  };

  const saveRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        supplierName,
        priority,
        requestDate,
        notes,
        items: items.map(({ id, ...item }) => item),
      };
      if (editing) {
        await axios.put(`/api/purchase-requests/${editing.id}`, payload);
        toast.success(`${editing.requestNumber} updated`);
      } else {
        const { data } = await axios.post('/api/purchase-requests', payload);
        toast.success(`${data.requestNumber} created`);
      }
      resetEditor();
      await fetchRequests();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save purchase request');
    } finally {
      setSaving(false);
    }
  };

  const setRequestStatus = async (request: PurchaseRequest, status: string, receiveTo?: string) => {
    try {
      await axios.put(`/api/purchase-requests/${request.id}`, { status, receiveTo });
      toast.success(
        receiveTo
          ? `${request.requestNumber} received into ${receiveTo === 'WAREHOUSE' ? 'Backup Warehouse' : 'Front Inventory'}`
          : `${request.requestNumber} ${status.toLowerCase()}`
      );
      setReceiving(null);
      await fetchRequests();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to update purchase request');
    }
  };

  const deleteRequest = async (request: PurchaseRequest) => {
    const confirmed = await confirmModal(
      `Delete ${request.requestNumber}? This cannot be undone.`,
      'Delete Purchase Request',
      'error',
      'Delete',
      'Cancel'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`/api/purchase-requests/${request.id}`);
      toast.success(`${request.requestNumber} deleted`);
      await fetchRequests();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete purchase request');
    }
  };

  const statuses = ['ALL', 'PENDING', 'APPROVED', 'PURCHASED'];

  return (
    <>
      <Head><title>Purchase Requests | Wise Digital Garage System</title></Head>
      <div className="container-fluid p-0">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div>
            <h4 className="fw-bold mb-1">Purchase Requests</h4>
            <p className="text-muted small mb-0">Prepare purchase lists and receive approved stock into either store.</p>
          </div>
          <button className="btn btn-primary btn-sm" onClick={openNew}>
            <i className="bi bi-plus-circle me-1"></i> New Purchase Request
          </button>
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-3 py-3">
            <div className="btn-group btn-group-sm" role="group" aria-label="Filter purchase requests">
              {statuses.map((status) => (
                <button
                  type="button"
                  key={status}
                  className={`btn ${statusFilter === status ? 'btn-primary' : 'btn-outline-primary'}`}
                  onClick={() => setStatusFilter(status)}
                >
                  {status === 'ALL' ? 'All' : status[0] + status.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
            <input
              className="form-control form-control-sm"
              style={{ maxWidth: 280 }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search request, supplier, or part..."
              aria-label="Search purchase requests"
            />
          </div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th>Request #</th><th>Date</th><th>Requested By</th><th>Supplier</th><th>Priority</th>
                  <th>Items</th><th className="text-end">Estimated Total</th><th>Status</th><th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9} className="text-center text-muted py-5"><span className="spinner-border spinner-border-sm me-2" />Loading...</td></tr>
                ) : requests.length === 0 ? (
                  <tr><td colSpan={9} className="text-center text-muted py-5">No purchase requests found.</td></tr>
                ) : requests.map((request) => (
                  <tr key={request.id}>
                    <td className="fw-semibold">{request.requestNumber}</td>
                    <td>{new Date(request.requestDate).toLocaleDateString()}</td>
                    <td>{request.requestedBy}</td>
                    <td>{request.supplierName || '-'}</td>
                    <td><span className={`badge ${request.priority === 'URGENT' ? 'bg-danger' : 'bg-secondary'}`}>{request.priority}</span></td>
                    <td>{request.items.length}</td>
                    <td className="text-end">ETB {request.totalEstimatedAmount.toLocaleString()}</td>
                    <td><span className={`badge ${request.status === 'PURCHASED' ? 'bg-success' : request.status === 'APPROVED' ? 'bg-primary' : request.status === 'CANCELLED' ? 'bg-secondary' : 'bg-warning text-dark'}`}>{request.status}</span></td>
                    <td className="text-end">
                      <div className="btn-group btn-group-sm">
                        <Link className="btn btn-outline-secondary" href={`/purchase-requests/${request.id}/print`} title="Print sheet"><i className="bi bi-printer"></i></Link>
                        {request.status !== 'PURCHASED' && request.status !== 'CANCELLED' && (
                          <>
                            <button className="btn btn-outline-secondary" onClick={() => openEdit(request)} title="Edit"><i className="bi bi-pencil"></i></button>
                            {request.status === 'PENDING' && <button className="btn btn-outline-primary" onClick={() => void setRequestStatus(request, 'APPROVED')} title="Approve"><i className="bi bi-check2"></i></button>}
                            {request.status === 'APPROVED' && <button className="btn btn-outline-success" onClick={() => setReceiving(request)} title="Mark purchased and receive"><i className="bi bi-box-arrow-in-down"></i></button>}
                          </>
                        )}
                        <button className="btn btn-outline-danger" onClick={() => void deleteRequest(request)} title="Delete"><i className="bi bi-trash"></i></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showEditor && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-xl modal-dialog-scrollable">
            <div className="modal-content">
              <form onSubmit={saveRequest}>
                <div className="modal-header">
                  <h5 className="modal-title">{editing ? `Edit ${editing.requestNumber}` : 'New Purchase Request'}</h5>
                  <button type="button" className="btn-close" onClick={resetEditor} aria-label="Close"></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3 mb-4">
                    <div className="col-md-4"><label className="form-label">Request Date</label><input type="date" className="form-control" value={requestDate} onChange={(e) => setRequestDate(e.target.value)} required /></div>
                    <div className="col-md-4"><label className="form-label">Supplier / Vendor</label><input className="form-control" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} /></div>
                    <div className="col-md-4"><label className="form-label">Priority</label><select className="form-select" value={priority} onChange={(e) => setPriority(e.target.value)}><option value="NORMAL">Normal</option><option value="URGENT">Urgent</option></select></div>
                  </div>
                  <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
                    <select className="form-select form-select-sm" style={{ maxWidth: 360 }} defaultValue="" onChange={(e) => { addCatalogItem(e.target.value); e.currentTarget.value = ''; }}>
                      <option value="">Add an existing inventory / warehouse item...</option>
                      {catalog.map((part) => <option key={part.key} value={part.key}>[{part.source}] {part.partNumber} — {part.name} (stock: {part.quantity})</option>)}
                    </select>
                    <button type="button" className="btn btn-sm btn-outline-warning" onClick={loadLowStock}><i className="bi bi-lightning me-1"></i>Auto-Load Low Stock Items</button>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setItems((current) => [...current, blankItem()])}>Add Manual Part</button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Part Number</th><th>Part Name *</th><th>Category</th><th>Unit</th><th>Current Stock</th><th>Qty to Buy</th><th>Est. Unit Price</th><th>Remarks</th><th></th></tr></thead>
                      <tbody>
                        {items.map((item, index) => (
                          <tr key={index}>
                            <td><input className="form-control form-control-sm" value={item.partNumber} onChange={(e) => updateItem(index, { partNumber: e.target.value })} /></td>
                            <td><input className="form-control form-control-sm" value={item.partName} onChange={(e) => updateItem(index, { partName: e.target.value })} required /></td>
                            <td><input className="form-control form-control-sm" value={item.category} onChange={(e) => updateItem(index, { category: e.target.value })} /></td>
                            <td><select className="form-select form-select-sm" value={item.unit} onChange={(e) => updateItem(index, { unit: e.target.value })}><option>Pcs</option><option>Lit</option><option>Set</option><option>Kg</option></select></td>
                            <td><input type="number" min="0" className="form-control form-control-sm" value={item.currentStock} onChange={(e) => updateItem(index, { currentStock: Number(e.target.value) })} /></td>
                            <td><input type="number" min="1" className="form-control form-control-sm" value={item.requestedQty} onChange={(e) => updateItem(index, { requestedQty: Number(e.target.value) })} required /></td>
                            <td><input type="number" min="0" step="0.01" className="form-control form-control-sm" value={item.estimatedUnitPrice} onChange={(e) => updateItem(index, { estimatedUnitPrice: Number(e.target.value) })} /></td>
                            <td><input className="form-control form-control-sm" value={item.remarks} onChange={(e) => updateItem(index, { remarks: e.target.value })} /></td>
                            <td><button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setItems((current) => current.filter((_, i) => i !== index))} aria-label="Remove item"><i className="bi bi-x-lg"></i></button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="mb-3"><label className="form-label">Notes</label><textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
                  <div className="text-end fw-bold">Total Estimated Amount: ETB {total.toLocaleString()}</div>
                </div>
                <div className="modal-footer"><button type="button" className="btn btn-secondary btn-sm" onClick={resetEditor}>Cancel</button><button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving...' : 'Save Request'}</button></div>
              </form>
            </div>
          </div>
        </div>
      )}

      {receiving && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}>
          <div className="modal-dialog modal-dialog-centered"><div className="modal-content">
            <div className="modal-header"><h5 className="modal-title">Receive {receiving.requestNumber}</h5><button className="btn-close" onClick={() => setReceiving(null)} aria-label="Close"></button></div>
            <div className="modal-body">
              <p>Mark the purchase as received. Each line must have a part number to update stock.</p>
              <div className="d-grid gap-2">
                <button className="btn btn-primary" onClick={() => void setRequestStatus(receiving, 'PURCHASED', 'WAREHOUSE')}>Receive into Backup Warehouse</button>
                <button className="btn btn-outline-primary" onClick={() => void setRequestStatus(receiving, 'PURCHASED', 'INVENTORY')}>Receive into Front Inventory</button>
              </div>
            </div>
            <div className="modal-footer"><button className="btn btn-secondary btn-sm" onClick={() => setReceiving(null)}>Cancel</button></div>
          </div></div>
        </div>
      )}
    </>
  );
}
