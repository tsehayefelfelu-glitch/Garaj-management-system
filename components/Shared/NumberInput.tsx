import React, { useEffect, useState } from 'react';

interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number;
  onValueChange: (value: number) => void;
  fallbackValue?: number;
  allowDecimal?: boolean;
  hideZero?: boolean;
}

/**
 * Controlled numeric input that avoids stubborn "0" digits when typing:
 * clears "0" automatically on focus, supports empty draft while editing,
 * and commits fallbackValue on blur if left blank.
 */
export default function NumberInput({
  value,
  onValueChange,
  fallbackValue = 0,
  allowDecimal = false,
  hideZero = true,
  disabled,
  readOnly,
  placeholder,
  onFocus,
  onBlur,
  ...rest
}: NumberInputProps) {
  const formatProp = (num: number, focused: boolean) => {
    if (!Number.isFinite(num)) return '';
    if (num === 0 && hideZero && !disabled && !readOnly && !focused) return '';
    return String(num);
  };

  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(() => formatProp(value, false));

  useEffect(() => {
    if (!focused) {
      setText(formatProp(value, false));
    }
  }, [value, focused, hideZero, disabled, readOnly]);

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    if (value === 0 || text === '0' || text === '0.0' || text === '0.00') {
      setText('');
    }
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    const trimmed = text.trim();
    const parsed = allowDecimal ? parseFloat(trimmed) : parseInt(trimmed, 10);
    const committed = trimmed === '' || Number.isNaN(parsed) ? fallbackValue : parsed;
    onValueChange(committed);
    setText(formatProp(committed, false));
    onBlur?.(e);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setText(raw);
    if (raw === '' || raw === '-' || raw.endsWith('.')) {
      onValueChange(fallbackValue);
      return;
    }
    const parsed = allowDecimal ? parseFloat(raw) : parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onValueChange(parsed);
    }
  };

  return (
    <input
      {...rest}
      type="number"
      disabled={disabled}
      readOnly={readOnly}
      placeholder={placeholder ?? (allowDecimal ? '0.00' : '0')}
      value={text}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={handleChange}
    />
  );
}
