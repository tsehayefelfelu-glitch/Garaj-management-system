import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';

export interface SelectedServiceItem {
  description: string;
  category?: string;
  cost: number;
}

interface CatalogService {
  id: string;
  code: string;
  name: string;
  category: string;
  basePrice: number;
}

interface ServicesModalProps {
  show: boolean;
  selectedServices: SelectedServiceItem[];
  onChange: (next: SelectedServiceItem[]) => void;
  onClose: () => void;
}

export const ServicesModal: React.FC<ServicesModalProps> = ({
  show,
  selectedServices,
  onChange,
  onClose,
}) => {
  const [catalog, setCatalog] = useState<CatalogService[]>([]);
  const [searchText, setSearchText] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (show) {
      axios
        .get('/api/services')
        .then((res) => setCatalog(res.data || []))
        .catch(console.error);
      setDropdownOpen(true);
    }
  }, [show]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (!show) return null;

  const isSelected = (desc: string) =>
    selectedServices.some((s) => s.description.toLowerCase() === desc.toLowerCase());

  const handleSelectCatalogItem = (item: CatalogService) => {
    if (isSelected(item.name)) {
      onChange(selectedServices.filter((s) => s.description.toLowerCase() !== item.name.toLowerCase()));
    } else {
      onChange([
        ...selectedServices,
        {
          description: item.name,
          category: item.category || 'Workshop Service',
          cost: item.basePrice || 0,
        },
      ]);
    }
    setSearchText('');
  };

  const handleRemoveService = (desc: string) => {
    onChange(selectedServices.filter((s) => s.description !== desc));
  };

  const handleAddCustomService = async () => {
    const trimmed = searchText.trim();
    if (!trimmed) return;

    setCreatingCustom(true);
    try {
      const res = await axios.post('/api/services', {
        name: trimmed,
        category: 'Workshop Service',
        basePrice: 0,
      });
      const created: CatalogService = res.data;
      if (!catalog.some((c) => c.id === created.id)) {
        setCatalog((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      }
      if (!isSelected(created.name)) {
        onChange([
          ...selectedServices,
          {
            description: created.name,
            category: created.category || 'Workshop Service',
            cost: created.basePrice || 0,
          },
        ]);
      }
      setSearchText('');
    } catch (err) {
      console.error(err);
    } finally {
      setCreatingCustom(false);
    }
  };

  const filteredCatalog = catalog.filter((item) => {
    const q = searchText.toLowerCase().trim();
    if (!q) return true;
    return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
  });

  const exactMatchExists = catalog.some(
    (c) => c.name.toLowerCase() === searchText.trim().toLowerCase()
  );

  return (
    <div
      className="modal show d-block"
      tabIndex={-1}
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)', zIndex: 1060 }}
      onClick={onClose}
    >
      <div
        className="modal-dialog modal-dialog-centered"
        style={{ maxWidth: '460px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-content border-0 shadow-lg rounded-2" style={{ overflow: 'visible' }}>
          <div className="modal-header bg-white border-bottom py-3 px-4">
            <h6 className="modal-title fw-semibold text-dark mb-0">Services</h6>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
          </div>

          <div className="modal-body p-4 bg-white" style={{ overflow: 'visible' }}>
            {/* Searchable Multi-Select Box matching Screenshot 7 */}
            <div className="position-relative" ref={containerRef}>
              <div
                className="form-control d-flex flex-wrap align-items-center justify-content-between gap-1 px-2 py-1"
                style={{
                  minHeight: '40px',
                  cursor: 'text',
                  borderColor: dropdownOpen ? '#2684ff' : '#cbd5e1',
                  boxShadow: dropdownOpen ? '0 0 0 1px #2684ff' : 'none',
                  backgroundColor: '#fff',
                }}
                onClick={() => setDropdownOpen(true)}
              >
                <div className="d-flex flex-wrap align-items-center gap-1 flex-grow-1">
                  {selectedServices.map((s) => (
                    <span
                      key={s.description}
                      className="badge bg-light text-dark border d-inline-flex align-items-center gap-1 py-1 px-2"
                      style={{ fontSize: '0.78rem', fontWeight: 500 }}
                    >
                      <span>{s.description}</span>
                      <button
                        type="button"
                        className="btn-close"
                        style={{ fontSize: '0.55rem' }}
                        aria-label={`Remove ${s.description}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveService(s.description);
                        }}
                      ></button>
                    </span>
                  ))}

                  <input
                    type="text"
                    className="border-0 flex-grow-1 p-1"
                    style={{ outline: 'none', minWidth: '100px', fontSize: '0.88rem' }}
                    placeholder={selectedServices.length === 0 ? 'Select...' : 'Search or add...'}
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      setDropdownOpen(true);
                    }}
                    onFocus={() => setDropdownOpen(true)}
                  />
                </div>

                {/* Vertical divider & chevron matching react-select in Screenshot 7 */}
                <div className="d-flex align-items-center ps-2 text-muted" style={{ cursor: 'pointer' }}>
                  {selectedServices.length > 0 && (
                    <span
                      className="me-2 text-secondary"
                      title="Clear all"
                      onClick={(e) => {
                        e.stopPropagation();
                        onChange([]);
                      }}
                    >
                      <i className="bi bi-x"></i>
                    </span>
                  )}
                  <span style={{ borderLeft: '1px solid #cbd5e1', height: '20px', marginRight: '8px' }}></span>
                  <i
                    className={`bi bi-chevron-${dropdownOpen ? 'up' : 'down'} small`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDropdownOpen(!dropdownOpen);
                    }}
                  ></i>
                </div>
              </div>

              {dropdownOpen && (
                <div
                  className="border rounded-1 shadow bg-white position-absolute w-100 mt-1"
                  style={{ maxHeight: '240px', overflowY: 'auto', zIndex: 1080 }}
                >
                  {filteredCatalog.map((item) => {
                    const active = isSelected(item.name);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`w-100 text-start border-0 px-3 py-2 small d-flex justify-content-between align-items-center ${
                          active ? 'bg-primary text-white' : 'bg-white text-dark'
                        }`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => handleSelectCatalogItem(item)}
                      >
                        <span>{item.name}</span>
                        {active && <i className="bi bi-check-lg"></i>}
                      </button>
                    );
                  })}

                  {searchText.trim() && !exactMatchExists && (
                    <button
                      type="button"
                      className="w-100 text-start border-0 border-top px-3 py-2 small bg-light text-primary fw-semibold"
                      onClick={handleAddCustomService}
                      disabled={creatingCustom}
                    >
                      <i className="bi bi-plus-circle me-1"></i>
                      {creatingCustom ? 'Adding...' : `Add "${searchText.trim()}"`}
                    </button>
                  )}

                  {filteredCatalog.length === 0 && !searchText.trim() && (
                    <div className="px-3 py-2 small text-muted text-center">No services available</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-between align-items-center">
            <span className="small text-muted">{selectedServices.length} service(s) selected</span>
            <button type="button" className="btn btn-primary btn-sm px-4 fw-semibold" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ServicesModal;
