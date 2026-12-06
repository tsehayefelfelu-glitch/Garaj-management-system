import React, { useState, useRef, useEffect } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

interface SearchableSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onCreateOption?: (text: string) => void;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  disabled = false,
  onCreateOption,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedOption = options.find((o) => o.value === value);

  const filtered = options.filter((opt) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      opt.label.toLowerCase().includes(q) ||
      (opt.subLabel || '').toLowerCase().includes(q)
    );
  });

  const exactMatch = options.some((o) => o.label.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="position-relative" ref={wrapperRef}>
      <div
        className={`form-control form-control-sm d-flex align-items-center justify-content-between ${
          disabled ? 'bg-light text-muted' : 'bg-white'
        }`}
        style={{
          minHeight: '32px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          borderColor: open ? '#2684ff' : '#cbd5e1',
          boxShadow: open ? '0 0 0 1px #2684ff' : 'none',
        }}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
      >
        {open ? (
          <input
            type="text"
            className="border-0 w-100 p-0 bg-transparent"
            style={{ outline: 'none', fontSize: '0.84rem' }}
            placeholder={selectedOption ? selectedOption.label : placeholder}
            value={query}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setQuery(e.target.value)}
          />
        ) : (
          <span
            className={`text-truncate ${selectedOption ? 'text-dark' : 'text-muted'}`}
            style={{ fontSize: '0.84rem' }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        )}

        <div className="d-flex align-items-center ps-2 text-muted flex-shrink-0">
          {value && !disabled && (
            <span
              className="me-1 text-secondary"
              title="Clear"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setQuery('');
              }}
            >
              <i className="bi bi-x"></i>
            </span>
          )}
          <span style={{ borderLeft: '1px solid #cbd5e1', height: '16px', marginRight: '6px' }}></span>
          <i className={`bi bi-chevron-${open ? 'up' : 'down'}`} style={{ fontSize: '0.7rem' }}></i>
        </div>
      </div>

      {open && !disabled && (
        <div
          className="border rounded-1 shadow bg-white position-absolute w-100 mt-1"
          style={{ maxHeight: '230px', overflowY: 'auto', zIndex: 1090 }}
        >
          {filtered.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                className={`w-100 text-start border-0 px-3 py-2 small ${
                  isSelected ? 'bg-primary text-white' : 'bg-white text-dark'
                }`}
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                  setQuery('');
                }}
              >
                <div className="d-flex justify-content-between align-items-center">
                  <span>{opt.label}</span>
                  {opt.subLabel && (
                    <small className={isSelected ? 'text-white-50' : 'text-muted'}>
                      {opt.subLabel}
                    </small>
                  )}
                </div>
              </button>
            );
          })}

          {onCreateOption && query.trim() && !exactMatch && (
            <button
              type="button"
              className="w-100 text-start border-0 border-top px-3 py-2 small bg-light text-primary fw-semibold"
              onClick={() => {
                onCreateOption(query.trim());
                setOpen(false);
                setQuery('');
              }}
            >
              <i className="bi bi-plus-circle me-1"></i> Add &quot;{query.trim()}&quot;
            </button>
          )}

          {filtered.length === 0 && (!onCreateOption || !query.trim()) && (
            <div className="px-3 py-2 small text-muted text-center">No matching options</div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
