import React, { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import axios from 'axios';
import { confirmModal, useToast } from '@/context/ToastContext';
import NumberInput from '@/components/Shared/NumberInput';

interface WarehouseItem {
  id: string;
  partNumber: string;
  name: string;
  category: string;
  quantity: number;
  buyingPrice: number;
  sellingPrice: number;
  lowStockAlert: number;
  unit: string;
  location?: string | null;
  notes?: string | null;
}

interface StockTransfer {
  id: string;
  transferNumber: string;
  direction: string;
  partNumber: string;
  partName: string;
  quantity: number;
  unit: string;
  transferredBy: string;
  transferDate: string;
  notes?: string | null;
}

const emptyItem = {
  partNumber: '', name: '', category: 'General', quantity: 0, buyingPrice: 0,
  sellingPrice: 0, lowStockAlert: 5, unit: 'Pcs', location: '', notes: '',
};

export default function WarehousePage() {
  const { toast } = useToast();
  const [items, setItems] = useState<WarehouseItem[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [summary, setSummary] = useState({ skuCount: 0, totalUnits: 0, lowStockCount: 0, transferCount: 0 });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showItemModal, setShowItemModal] = useState(false);
  const [editing, setEditing] = useState<WarehouseItem | null>(null);
  const [itemForm, setItemForm] = useState(emptyItem);
  const [transferItem, setTransferItem] = useState<WarehouseItem | null>(null);
  const [transferQuantity, setTransferQuantity] = useState(1);
  const [transferNotes, setTransferNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    try {
      const { data } = await axios.get('/api/warehouse', {
        params: {
          search: search || undefined,
          category,
          lowStock: lowStockOnly ? 'true' : undefined,
        },
      });
      setItems(data.items);
      setTransfers(data.transfers);
      setSummary(data.summary);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load backup warehouse');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const timer = window.setTimeout(() => void loadData(), 200);
    return () => window.clearTimeout(timer);
  }, [search, category, lowStockOnly]);

  const categories = useMemo(() => ['ALL', ...Array.from(new Set(items.map((item) => item.category)))], [items]);
  const historySearch = search.trim().toLowerCase();
  const filteredTransfers = transfers.filter((transfer) =>
    [transfer.transferNumber, transfer.partNumber, transfer.partName, transfer.transferredBy, transfer.notes || '']
      .some((value) => value.toLowerCase().includes(historySearch))
  );

  const openNewItem = () => {
    setEditing(null);
    setItemForm(emptyItem);
    setShowItemModal(true);
  };

  const openEditItem = (item: WarehouseItem) => {
    setEditing(item);
    setItemForm({
      partNumber: item.partNumber,
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      buyingPrice: item.buyingPrice,
      sellingPrice: item.sellingPrice,
      lowStockAlert: item.lowStockAlert,
      unit: item.unit,
      location: item.location || '',
      notes: item.notes || '',
    });
    setShowItemModal(true);
  };

  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const { quantity, ...metadata } = itemForm;
        await axios.put(`/api/warehouse/${editing.id}`, {
          ...metadata,
          adjustQuantity: quantity - editing.quantity,
        });
      } else {
        await axios.post('/api/warehouse', itemForm);
      }
      toast.success(editing ? 'Warehouse item updated' : 'Backup stock saved');
      setShowItemModal(false);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to save warehouse item');
    } finally {
      setSaving(false);
    }
  };

  const saveTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!transferItem) return;
    setSaving(true);
    try {
      await axios.post('/api/warehouse/transfer', {
        direction: 'WAREHOUSE_TO_INVENTORY',
        partNumber: transferItem.partNumber,
        quantity: transferQuantity,
        notes: transferNotes,
      });
      toast.success('Stock transferred to Front Inventory');
      setTransferItem(null);
      setTransferNotes('');
      setTransferQuantity(1);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to transfer stock');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: WarehouseItem) => {
    const confirmed = await confirmModal(
      `Delete ${item.partNumber} - ${item.name}?`,
      'Delete Warehouse Item',
      'error',
      'Delete',
      'Cancel'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`/api/warehouse/${item.id}`);
      toast.success('Warehouse item deleted');
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete warehouse item');
    }
  };

  const exportTransfers = () => {
    const rows = [
      ['Transfer #', 'Date', 'Direction', 'Part Number', 'Part', 'Qty', 'Unit', 'Transferred By', 'Notes'],
      ...filteredTransfers.map((row) => [
        row.transferNumber, new Date(row.transferDate).toLocaleString(), row.direction,
        row.partNumber, row.partName, String(row.quantity), row.unit, row.transferredBy, row.notes || '',
      ]),
    ];
    const csv = rows.map((row) => row.map((field) => `"${field.replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'warehouse-transfer-history.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const copyTransfers = async () => {
    const text = filteredTransfers.map((row) =>
      [row.transferNumber, new Date(row.transferDate).toLocaleString(), row.direction, row.partNumber, row.partName, row.quantity, row.transferredBy, row.notes || ''].join('\t')
    ).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Transfer history copied');
    } catch {
      toast.error('Clipboard access is unavailable in this browser');
    }
  };

  return (
    <>
      <Head>
        <title>Backup Warehouse | Wise Digital Garage System</title>
        <style>{`
          @media print {
            .sidebar-wrapper, .topbar-wrapper, .breadcrumb, .warehouse-page-header,
            .warehouse-summary, .warehouse-controls, .no-print, footer { display: none !important; }
            body { background: #fff !important; }
            .card { border: 0 !important; box-shadow: none !important; }
            .table { font-size: 10px; }
          }
        `}</style>
      </Head>
      <div className="container-fluid p-0">
        <div className="warehouse-page-header d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
          <div><h4 className="fw-bold mb-1">Backup Warehouse</h4><p className="text-muted small mb-0">Manage reserve stock and transfer parts to the Front Workshop Inventory.</p></div>
          <button className="btn btn-primary btn-sm" onClick={openNewItem}><i className="bi bi-plus-circle me-1"></i>Add Backup Stock</button>
        </div>

        <div className="warehouse-summary row g-3 mb-4">
          {[
            ['Backup Warehouse SKUs', summary.skuCount, 'bi-boxes', 'primary'],
            ['Total Backup Units', summary.totalUnits.toLocaleString(), 'bi-box-seam', 'success'],
            ['Low-Stock Items', summary.lowStockCount, 'bi-exclamation-triangle', 'warning'],
            ['Transfers Logged', summary.transferCount, 'bi-arrow-left-right', 'info'],
          ].map(([label, value, icon, color]) => (
            <div className="col-6 col-xl-3" key={label as string}>
              <div className="card border-0 shadow-sm h-100"><div className="card-body d-flex align-items-center gap-3">
                <span className={`rounded-circle bg-${color} bg-opacity-10 text-${color} p-3`}><i className={`bi ${icon} fs-5`}></i></span>
                <div><div className="small text-muted">{label}</div><div className="h5 fw-bold mb-0">{value}</div></div>
              </div></div>
            </div>
          ))}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="warehouse-controls card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2 py-3">
            <div className="btn-group btn-group-sm">
              <button className={`btn ${tab === 'stock' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setTab('stock')}>Backup Warehouse Stock</button>
              <button className={`btn ${tab === 'history' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setTab('history')}>Transfer History</button>
            </div>
            <div className="d-flex flex-wrap gap-2">
              <input className="form-control form-control-sm" style={{ width: 240 }} placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
              {tab === 'stock' && <>
                <select className="form-select form-select-sm" style={{ width: 150 }} value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((value) => <option key={value} value={value}>{value === 'ALL' ? 'All Categories' : value}</option>)}</select>
                <button className={`btn btn-sm ${lowStockOnly ? 'btn-warning' : 'btn-outline-warning'}`} onClick={() => setLowStockOnly((enabled) => !enabled)}>Low Stock</button>
              </>}
              {tab === 'history' && <>
                <button className="btn btn-sm btn-outline-secondary" onClick={() => void copyTransfers()}>Copy</button>
                <button className="btn btn-sm btn-outline-secondary" onClick={exportTransfers}>CSV</button>
                <button className="btn btn-sm btn-outline-secondary" onClick={() => window.print()}>Print</button>
              </>}
            </div>
          </div>
          <div className="table-responsive">
            {tab === 'stock' ? (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light"><tr><th>Part Number</th><th>Part Name</th><th>Category</th><th>Location</th><th>Quantity</th><th>Unit</th><th>Buying Price</th><th>Alert</th><th className="text-end">Actions</th></tr></thead>
                <tbody>
                  {loading ? <tr><td colSpan={9} className="text-center py-5 text-muted">Loading warehouse stock...</td></tr> : items.length === 0 ? <tr><td colSpan={9} className="text-center py-5 text-muted">No backup stock found.</td></tr> : items.map((item) => (
                    <tr key={item.id} className={item.quantity <= item.lowStockAlert ? 'table-warning' : ''}>
                      <td className="fw-semibold">{item.partNumber}</td><td>{item.name}</td><td>{item.category}</td><td>{item.location || '-'}</td>
                      <td className={`fw-bold ${item.quantity <= item.lowStockAlert ? 'text-danger' : 'text-success'}`}>{item.quantity}</td><td>{item.unit}</td><td>ETB {item.buyingPrice.toLocaleString()}</td><td>{item.lowStockAlert}</td>
                      <td className="text-end"><div className="btn-group btn-group-sm">
                        <button className="btn btn-outline-primary" title="Transfer to Front Inventory" onClick={() => { setTransferItem(item); setTransferQuantity(Math.min(1, item.quantity)); }} disabled={item.quantity < 1}><i className="bi bi-arrow-right-circle"></i></button>
                        <button className="btn btn-outline-secondary" title="Edit warehouse item" onClick={() => openEditItem(item)}><i className="bi bi-pencil"></i></button>
                        <button className="btn btn-outline-danger" title="Delete warehouse item" onClick={() => void deleteItem(item)}><i className="bi bi-trash"></i></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light"><tr><th>Transfer #</th><th>Date</th><th>Direction</th><th>Part</th><th>Qty</th><th>Transferred By</th><th>Notes</th></tr></thead>
                <tbody>
                  {loading ? <tr><td colSpan={7} className="text-center py-5 text-muted">Loading transfer history...</td></tr> : filteredTransfers.length === 0 ? <tr><td colSpan={7} className="text-center py-5 text-muted">No transfers found.</td></tr> : filteredTransfers.map((transfer) => (
                    <tr key={transfer.id}><td className="fw-semibold">{transfer.transferNumber}</td><td>{new Date(transfer.transferDate).toLocaleString()}</td><td><span className="badge bg-light text-dark border">{transfer.direction === 'WAREHOUSE_TO_INVENTORY' ? 'Warehouse → Front' : 'Front → Warehouse'}</span></td><td>{transfer.partNumber} — {transfer.partName}</td><td>{transfer.quantity} {transfer.unit}</td><td>{transfer.transferredBy}</td><td>{transfer.notes || '-'}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {showItemModal && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}><div className="modal-dialog modal-lg modal-dialog-centered"><div className="modal-content">
          <form onSubmit={saveItem}>
            <div className="modal-header"><h5 className="modal-title">{editing ? 'Edit Backup Stock' : 'Add Backup Stock'}</h5><button type="button" className="btn-close" onClick={() => setShowItemModal(false)}></button></div>
            <div className="modal-body"><div className="row g-3">
              {([
                ['partNumber', 'Part Number', 'text'], ['name', 'Part Name', 'text'], ['category', 'Category', 'text'],
                ['quantity', editing ? 'Current Quantity' : 'Quantity to Add', 'number'], ['unit', 'Unit', 'text'], ['buyingPrice', 'Buying Price', 'number'],
                ['sellingPrice', 'Selling Price', 'number'], ['lowStockAlert', 'Low Stock Alert', 'number'], ['location', 'Shelf / Rack', 'text'],
              ] as const).map(([field, label, type]) => (
                <div className="col-md-4" key={field}><label className="form-label small">{label}</label>{type === 'number' ? (
                  <NumberInput
                    min={0}
                    step={field.includes('Price') ? '0.01' : undefined}
                    allowDecimal={field.includes('Price')}
                    className="form-control form-control-sm"
                    value={itemForm[field] as number}
                    onValueChange={(val) => setItemForm((current) => ({ ...current, [field]: Math.max(0, val) }))}
                    disabled={editing !== null && field === 'quantity'}
                  />
                ) : (
                  <input
                    type={type}
                    className="form-control form-control-sm" value={itemForm[field] as string}
                    onChange={(event) => setItemForm((current) => ({ ...current, [field]: event.target.value }))}
                    required={field === 'partNumber' || field === 'name'}
                    disabled={editing !== null && field === 'partNumber'}
                  />
                )}</div>
              ))}
              <div className="col-12"><label className="form-label small">Notes</label><textarea className="form-control form-control-sm" value={itemForm.notes} onChange={(e) => setItemForm((current) => ({ ...current, notes: e.target.value }))} /></div>
              {editing && <div className="col-12"><label className="form-label small">Adjust Stock (+/-)</label><input type="number" className="form-control form-control-sm" placeholder="Leave blank to keep current quantity" onChange={(e) => setItemForm((current) => ({ ...current, quantity: editing.quantity + (Number(e.target.value) || 0) }))} /></div>}
            </div></div>
            <div className="modal-footer"><button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowItemModal(false)}>Cancel</button><button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving...' : 'Save Item'}</button></div>
          </form>
        </div></div></div>
      )}

      {transferItem && (
        <div className="modal show d-block" tabIndex={-1} style={{ backgroundColor: 'rgba(0,0,0,.5)' }}><div className="modal-dialog modal-dialog-centered"><div className="modal-content">
          <form onSubmit={saveTransfer}>
            <div className="modal-header"><h5 className="modal-title">Transfer to Front Inventory</h5><button type="button" className="btn-close" onClick={() => setTransferItem(null)}></button></div>
            <div className="modal-body">
              <div className="mb-3"><strong>{transferItem.partNumber} — {transferItem.name}</strong><div className="small text-muted">Available: {transferItem.quantity} {transferItem.unit}</div></div>
              <label className="form-label">Quantity</label><NumberInput min={1} max={transferItem.quantity} fallbackValue={1} className="form-control mb-3" value={transferQuantity} onValueChange={(val) => setTransferQuantity(Math.max(1, val))} required />
              <label className="form-label">Notes</label><textarea className="form-control" value={transferNotes} onChange={(e) => setTransferNotes(e.target.value)} />
            </div>
            <div className="modal-footer"><button type="button" className="btn btn-secondary btn-sm" onClick={() => setTransferItem(null)}>Cancel</button><button className="btn btn-primary btn-sm" disabled={saving || transferQuantity > transferItem.quantity}>{saving ? 'Transferring...' : 'Transfer Stock'}</button></div>
          </form>
        </div></div></div>
      )}
    </>
  );
}
