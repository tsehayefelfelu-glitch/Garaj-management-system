import React from 'react';
import {
  LEFT_CONDITION_ITEMS,
  RIGHT_CONDITION_ITEMS,
  ALL_CONDITION_ITEMS,
} from '@/lib/vehicleAndConditions';

interface ConditionsModalProps {
  show: boolean;
  selectedConditions: string[];
  onChange: (next: string[]) => void;
  onClose: () => void;
}

export const ConditionsModal: React.FC<ConditionsModalProps> = ({
  show,
  selectedConditions,
  onChange,
  onClose,
}) => {
  if (!show) return null;

  const toggleItem = (item: string) => {
    if (selectedConditions.includes(item)) {
      onChange(selectedConditions.filter((c) => c !== item));
    } else {
      onChange([...selectedConditions, item]);
    }
  };

  const handleSelectAll = () => {
    onChange([...ALL_CONDITION_ITEMS]);
  };

  const handleDeselectAll = () => {
    onChange([]);
  };

  const renderChecklistColumn = (items: readonly string[], prefix: string) => (
    <div className="col-12 col-md-6">
      <div className="d-flex flex-column gap-2">
        {items.map((item, idx) => {
          const checked = selectedConditions.includes(item);
          const inputId = `${prefix}-${idx}`;
          return (
            <div className="form-check d-flex align-items-center gap-2 m-0 py-1" key={item}>
              <input
                type="checkbox"
                className="form-check-input mt-0"
                id={inputId}
                checked={checked}
                onChange={() => toggleItem(item)}
                style={{
                  width: '17px',
                  height: '17px',
                  cursor: 'pointer',
                  accentColor: '#1d4ed8',
                }}
              />
              <label
                className="form-check-label small text-dark"
                htmlFor={inputId}
                style={{ cursor: 'pointer', userSelect: 'none' }}
              >
                {item}
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="modal show d-block"
      tabIndex={-1}
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)', zIndex: 1060 }}
      onClick={onClose}
    >
      <div
        className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-content border-0 shadow-lg rounded-2">
          <div className="modal-header bg-white border-bottom py-3 px-4">
            <h5 className="modal-title fw-semibold text-dark mb-0">Conditions</h5>
            <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
          </div>

          <div className="modal-body p-4 bg-white">
            {/* Select All / Deselect All matching Screenshots 5 & 6 */}
            <div className="d-flex align-items-center gap-2 mb-4">
              <button
                type="button"
                className="btn btn-success btn-sm px-3 fw-semibold"
                onClick={handleSelectAll}
              >
                Select All
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm px-3 fw-semibold"
                onClick={handleDeselectAll}
              >
                Deselect All
              </button>
              <span className="ms-auto small text-muted">
                {selectedConditions.length} / {ALL_CONDITION_ITEMS.length} selected
              </span>
            </div>

            <div className="row g-3">
              {renderChecklistColumn(LEFT_CONDITION_ITEMS, 'cond-left')}
              {renderChecklistColumn(RIGHT_CONDITION_ITEMS, 'cond-right')}
            </div>
          </div>

          <div className="modal-footer bg-light border-top py-2 px-4">
            <button type="button" className="btn btn-primary btn-sm px-4 fw-semibold" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConditionsModal;
