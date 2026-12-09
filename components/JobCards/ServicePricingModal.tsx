import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useToast } from '@/context/ToastContext';
import SearchableSelect from '@/components/Shared/SearchableSelect';
import NumberInput from '@/components/Shared/NumberInput';

export interface PricedServiceItem {
  id?: string;
  description: string;
  category?: string;
  cost: number;
  status?: string;
}

interface ServicePricingModalProps {
  show: boolean;
  services: PricedServiceItem[];
  onChange: (next: PricedServiceItem[]) => void;
  onClose: () => void;
  hideLinePrices?: boolean;
}

export const ServicePricingModal: React.FC<ServicePricingModalProps> = ({
  show,
  services,
  onChange,
  onClose,
  hideLinePrices = false,
}) => {
  const { toast } = useToast();
  const [catalog, setCatalog] = useState<any[]>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [labourCost, setLabourCost] = useState<number>(0);

  useEffect(() => {
    if (show) {
      axios
        .get('/api/services')
        .then((res) => setCatalog(res.data || []))
        .catch(console.error);
    }
  }, [show]);

  if (!show) return null;

  const catalogOptions = catalog.map((s) => ({
    value: s.id,
    label: s.name,
    subLabel: s.category,
  }));

  const handleSelectCatalog = (id: string) => {
    setSelectedCatalogId(id);
    setCustomDesc('');
    const found = catalog.find((s) => s.id === id);
    if (found) {
      setLabourCost(found.basePrice || 0);
    } else {
      setLabourCost(0);
    }
  };

  const handleAddService = async () => {
    const cleanCost = hideLinePrices ? 0 : Number(labourCost) || 0;

    if (selectedCatalogId) {
      const item = catalog.find((s) => s.id === selectedCatalogId);
      if (!item) return;

      onChange([
        ...services,
        {
          description: item.name,
          category: item.category || 'Workshop Service',
          cost: cleanCost,
          status: 'PENDING',
        },
      ]);
      setSelectedCatalogId('');
      setLabourCost(0);
      return;
    }

    if (customDesc.trim()) {
      try {
        const res = await axios.post('/api/services', {
          name: customDesc.trim(),
          category: 'Workshop Service',
          basePrice: cleanCost,
        });
        if (!catalog.some((c) => c.id === res.data.id)) {
          setCatalog((prev) => [...prev, res.data]);
        }
      } catch {
        // Proceed even if catalog persistence fails
      }

      onChange([
        ...services,
        {
          description: customDesc.trim(),
          category: 'Workshop Service',
          cost: cleanCost,
          status: 'PENDING',
        },
      ]);
      setCustomDesc('');
      setLabourCost(0);
      return;
    }

    toast.warning('Please select or type a service description');
  };

  const handleUpdateCost = (index: number, nextCost: number) => {
    const val = Math.max(0, nextCost);
    onChange(services.map((s, idx) => (idx === index ? { ...s, cost: val } : s)));
  };

  const handleRemoveService = (index: number) => {
    onChange(services.filter((_, i) => i !== index));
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
            <h6 className="modal-title fw-semibold text-dark mb-0">Services</h6>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
          </div>

          <div className="modal-body p-4 bg-white" style={{ overflow: 'visible' }}>
            <div className="table-responsive" style={{ overflow: 'visible' }}>
              <table className="table table-borderless align-middle mb-3" style={{ fontSize: '0.86rem' }}>
                <thead>
                  <tr className="border-bottom text-dark fw-semibold">
                    <th style={{ width: '50px' }}>No.</th>
                    <th style={{ width: '160px' }}>Category</th>
                    <th>Service</th>
                    <th style={{ width: '160px' }}>Labour Cost</th>
                    <th style={{ width: '160px' }}>Total Price</th>
                    <th style={{ width: '150px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {services.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-muted text-center py-3 small">
                        No services added yet. Select a service below and click Add Service.
                      </td>
                    </tr>
                  ) : (
                    services.map((s, idx) => (
                      <tr key={`${s.description}-${idx}`} className="border-bottom">
                        <td>{idx + 1}</td>
                        <td className="text-muted small">{s.category || '-'}</td>
                        <td className="fw-medium text-dark">{s.description}</td>
                        <td>
                          <NumberInput
                            min={0}
                            step="any"
                            allowDecimal
                            className="form-control form-control-sm"
                            disabled={hideLinePrices}
                            value={hideLinePrices ? 0 : s.cost}
                            onValueChange={(val) => handleUpdateCost(idx, Math.max(0, val))}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            readOnly
                            className="form-control form-control-sm bg-light fw-semibold"
                            value={(hideLinePrices ? 0 : s.cost || 0).toFixed(2)}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm px-3"
                            onClick={() => handleRemoveService(idx)}
                          >
                            Remove Service
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Add Row matching Screenshot 9 */}
            <div className="row g-3 align-items-end pt-2 border-top">
              <div className="col-12 col-md-6">
                <label className="form-label small fw-bold text-dark mb-1">Service</label>
                <SearchableSelect
                  options={catalogOptions}
                  value={selectedCatalogId}
                  onChange={handleSelectCatalog}
                  placeholder="Select service..."
                  onCreateOption={(text) => {
                    setSelectedCatalogId('');
                    setCustomDesc(text);
                  }}
                />
                {customDesc && (
                  <small className="text-primary d-block mt-1">
                    Custom Service: <strong>{customDesc}</strong>
                  </small>
                )}
              </div>

              <div className="col-6 col-md-3">
                <label className="form-label small fw-bold text-dark mb-1">Labour Cost</label>
                <NumberInput
                  min={0}
                  step="any"
                  allowDecimal
                  className="form-control form-control-sm"
                  disabled={hideLinePrices}
                  value={hideLinePrices ? 0 : labourCost}
                  onValueChange={(val) => setLabourCost(Math.max(0, val))}
                />
              </div>

              <div className="col-6 col-md-3">
                <button
                  type="button"
                  className="btn btn-success btn-sm w-100 fw-semibold"
                  onClick={handleAddService}
                >
                  Add Service
                </button>
              </div>
            </div>
          </div>

          <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-between align-items-center">
            <span className="small text-muted">
              {services.length} service(s) | Labour Total: ETB{' '}
              {services.reduce((sum, s) => sum + (hideLinePrices ? 0 : s.cost || 0), 0).toLocaleString()}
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

export default ServicePricingModal;
