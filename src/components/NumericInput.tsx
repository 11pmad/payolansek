import type { KeyboardEvent } from 'react';
import type { NullableNum } from '../../shared/types.js';

interface NumericInputProps {
  id: string;
  value: NullableNum;
  onChange: (value: NullableNum) => void;
  ariaLabel?: string;
  placeholder?: string;
  compact?: boolean;
  disabled?: boolean;
  navCol?: string;
}

export function NumericInput({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder = '0',
  compact = false,
  disabled = false,
  navCol,
}: NumericInputProps) {
  const displayValue = value === null || value === undefined ? '' : String(value);

  const handleChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '');
    if (digitsOnly === '') {
      onChange(null);
      return;
    }
    const parsed = Number.parseInt(digitsOnly, 10);
    onChange(Number.isFinite(parsed) ? parsed : null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const form = e.currentTarget.closest('[data-form-grid]');
      if (!form) return;
      const inputs = Array.from(
        form.querySelectorAll<HTMLInputElement>('input[data-numeric-input="true"]:not(:disabled)'),
      );

      if (navCol) {
        const colInputs = inputs.filter((el) => el.dataset.navCol === navCol);
        const colIdx = colInputs.indexOf(e.currentTarget);
        if (colIdx >= 0 && colIdx + 1 < colInputs.length) {
          colInputs[colIdx + 1].focus();
          colInputs[colIdx + 1].select();
          return;
        }
        // End of column: jump to first enabled input of the next distinct navCol
        const distinctCols: string[] = [];
        for (const el of inputs) {
          const c = el.dataset.navCol;
          if (c && !distinctCols.includes(c)) distinctCols.push(c);
        }
        const curColPos = distinctCols.indexOf(navCol);
        if (curColPos >= 0 && curColPos + 1 < distinctCols.length) {
          const nextColName = distinctCols[curColPos + 1];
          const nextEl = inputs.find((el) => el.dataset.navCol === nextColName);
          if (nextEl) {
            nextEl.focus();
            nextEl.select();
          }
        }
        return;
      }

      const idx = inputs.indexOf(e.currentTarget);
      if (idx >= 0 && idx + 1 < inputs.length) {
        inputs[idx + 1].focus();
        inputs[idx + 1].select();
      }
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      data-numeric-input="true"
      data-nav-col={navCol}
      aria-label={ariaLabel}
      placeholder={placeholder}
      disabled={disabled}
      value={displayValue}
      onChange={(e) => handleChange(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={handleKeyDown}
      className={`w-full rounded-lg border border-slate-300 bg-white text-right font-medium text-slate-900 tabular-nums transition-colors placeholder:text-slate-300 focus:border-[#0D7A6F] focus:outline-none focus:ring-2 focus:ring-[#0D7A6F]/20 disabled:bg-slate-100 disabled:text-slate-400 ${
        compact ? 'px-2 py-1 text-xs sm:text-sm' : 'px-3 py-2 text-base'
      }`}
    />
  );
}
