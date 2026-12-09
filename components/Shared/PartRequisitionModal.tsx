import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';
import SearchableSelect from './SearchableSelect';
import NumberInput from './NumberInput';

export interface RequisitionPartItem {
  partId?: string | null;
  partName: string;
  partNumber?: string;
  category?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface PartRequisitionModalProps {
  show: boolean;
  parts: RequisitionPartItem[];
  onChange: (next: RequisitionPartItem[]) => void;
  onClose: () => void;
  hideLinePrices?: boolean;
  enforceStockLimit?: boolean;
}

export const PartRequisitionModal: React.FC<PartRequisitionModalProps> = ({
  show,
  parts,
  onChange,
  onClose,
  hideLinePrices = false,
  enforceStockLimit = false,
}) => {
  const { toast } = useToast();
  const [inventoryParts, setInventoryParts] = useState<any[]>([]);
  const [selectedPartId, setSelectedPartId] = useState('');
  const [customPartName, setCustomPartName] = useState('');
  const [qty, setQty] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);

  useEffect(() => {
    if (show) {
      axios
        .get('/api/inventory')
        .then((res) => setInventoryParts(res.data || []))
        .catch(console.error);
    }
  }, [show]);

  if (!show) return null;

  const inventoryOptions = inventoryParts.map((p) => ({
    value: p.id,
    label: `${p.category} - ${p.name}${p.partNumber ? ` ${p.partNumber}` : ''}`,
    subLabel: `Stock: ${p.quantity}`,
  }));

  const handleSelectInventoryPart = (partId: string) => {
    setSelectedPartId(partId);
    setCustomPartName('');
    const found = inventoryParts.find((p) => p.id === partId);
    if (found) {
      setUnitPrice(found.sellingPrice || 0);
    } else {
      setUnitPrice(0);
    }
  };

  const handleAddPart = () => {
    const cleanQty = Math.max(1, Number(qty) || 1);
    const cleanPrice = hideLinePrices ? 0 : Number(unitPrice) || 0;

    if (selectedPartId) {
      const inv = inventoryParts.find((p) => p.id === selectedPartId);
      if (!inv) return;

      if (enforceStockLimit && inv.quantity < cleanQty) {
        toast.error(
          `Insufficient stock for "${inv.name}". Available: ${inv.quantity} ${inv.unit || 'Pcs'}, Requested: ${cleanQty}.`
        );
        return;
      }

      onChange([
        ...parts,
        {
          partId: inv.id,
          partName: inv.name,
          partNumber: inv.partNumber || '',
          category: inv.category || '',
          quantity: cleanQty,
          unitPrice: cleanPrice,
          totalPrice: cleanQty * cleanPrice,
        },
      ]);
      setSelectedPartId('');
      setQty(1);
      setUnitPrice(0);
      return;
    }

    if (customPartName.trim()) {
      onChange([
        ...parts,
        {
          partId: null,
          partName: customPartName.trim(),
          category: 'Replacement Part',
          quantity: cleanQty,
          unitPrice: cleanPrice,
          totalPrice: cleanQty * cleanPrice,
        },
      ]);
      setCustomPartName('');
      setQty(1);
      setUnitPrice(0);
      return;
    }

    toast.warning('Please select a part or enter a custom part name');
  };

  const handleUpdateLine = (index: number, nextQty: number, nextUnitPrice: number) => {
    const updated = parts.map((p, idx) => {
      if (idx !== index) return p;
      const q = Math.max(1, nextQty);
      const up = Math.max(0, nextUnitPrice);
      return {
        ...p,
        quantity: q,
        unitPrice: up,
        totalPrice: q * up,
      };
    });
    onChange(updated);
  };

  const handleRemovePart = (index: number) => {
    onChange(parts.filter((_, i) => i !== index));
  };

  return (
    <div
      className="modal show d-block"
      tabIndex={-1}
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)', zIndex: 1065 }}
      onClick={onClose}
    >
      <div
        className="modal-dialog modal-xl modal-dialog-centered"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-content border-0 shadow-lg rounded-2" style={{ overflow: 'visible' }}>
          <div className="modal-header bg-white border-bottom py-3 px-4">
            <h6 className="modal-title fw-semibold text-dark mb-0">Part Requisition</h6>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
          </div>

          <div className="modal-body p-4 bg-white" style={{ overflow: 'visible' }}>
            <div className="table-responsive" style={{ overflow: 'visible' }}>
              <table className="table table-borderless align-middle mb-3" style={{ fontSize: '0.86rem' }}>
                <thead>
                  <tr className="border-bottom text-dark fw-semibold">
                    <th style={{ width: '50px' }}>No.</th>
                    <th>Part</th>
                    <th style={{ width: '130px' }}>Quantity</th>
                    <th style={{ width: '150px' }}>Unit Price</th>
                    <th style={{ width: '160px' }}>Total Price</th>
                    <th style={{ width: '140px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {parts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-muted text-center py-3 small">
                        No parts requisitioned yet. Select a part below and click Add Part.
                      </td>
                    </tr>
                  ) : (
                    parts.map((p, idx) => (
                      <tr key={`${p.partId || p.partName}-${idx}`} className="border-bottom">
                        <td>{idx + 1}</td>
                        <td className="fw-medium text-dark">
                          {p.partName}
                          {p.partNumber ? <small className="text-muted ms-1">({p.partNumber})</small> : null}
                        </td>
                        <td>
                          <NumberInput
                            min={1}
                            fallbackValue={1}
                            className="form-control form-control-sm"
                            value={p.quantity}
                            onValueChange={(val) =>
                              handleUpdateLine(idx, Math.max(1, val), p.unitPrice)
                            }
                          />
                        </td>
                        <td>
                          <NumberInput
                            min={0}
                            step="any"
                            allowDecimal
                            className="form-control form-control-sm"
                            disabled={hideLinePrices}
                            value={hideLinePrices ? 0 : p.unitPrice}
                            onValueChange={(val) =>
                              handleUpdateLine(idx, p.quantity, Math.max(0, val))
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            readOnly
                            className="form-control form-control-sm bg-light fw-semibold"
                            value={(hideLinePrices ? 0 : p.totalPrice).toFixed(2)}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm px-3"
                            onClick={() => handleRemovePart(idx)}
                          >
                            Remove Part
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Add Row matching Screenshots 3 & 10 */}
            <div className="row g-3 align-items-end pt-2 border-top">
              <div className="col-12 col-md-5">
                <label className="form-label small fw-bold text-dark mb-1">
                  Part Category / Part
                </label>
                <SearchableSelect
                  options={inventoryOptions}
                  value={selectedPartId}
                  onChange={handleSelectInventoryPart}
                  placeholder="Select part from inventory..."
                  onCreateOption={(text) => {
                    setSelectedPartId('');
                    setCustomPartName(text);
                  }}
                />
                {customPartName && (
                  <small className="text-primary d-block mt-1">
                    Custom Part: <strong>{customPartName}</strong>
                  </small>
                )}
              </div>

              <div className="col-6 col-md-2">
                <label className="form-label small fw-bold text-dark mb-1">Quantity</label>
                <NumberInput
                  min={1}
                  fallbackValue={1}
                  className="form-control form-control-sm"
                  value={qty}
                  onValueChange={(val) => setQty(Math.max(1, val))}
                />
              </div>

              <div className="col-6 col-md-3">
                <label className="form-label small fw-bold text-dark mb-1">Unit Price</label>
                <NumberInput
                  min={0}
                  step="any"
                  allowDecimal
                  className="form-control form-control-sm"
                  disabled={hideLinePrices}
                  value={hideLinePrices ? 0 : unitPrice}
                  onValueChange={(val) => setUnitPrice(Math.max(0, val))}
                />
              </div>

              <div className="col-12 col-md-2">
                <button
                  type="button"
                  className="btn btn-success btn-sm w-100 fw-semibold"
                  onClick={handleAddPart}
                >
                  Add Part
                </button>
              </div>
            </div>
          </div>

          <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-between align-items-center">
            <span className="small text-muted">
              {parts.length} part(s) | Parts Total: ETB{' '}
              {parts.reduce((s, p) => s + (hideLinePrices ? 0 : p.totalPrice || 0), 0).toLocaleString()}
            </span>
            <button type="button" className="btn btn-primary btn-sm px-4 fw-semibold" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PartRequisitionModal;
