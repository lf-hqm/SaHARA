import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { GRADUATION_YEAR_MAX, GRADUATION_YEAR_MIN } from '../shared/logic';
import { TRANSLATIONS, interpolate, type Locale } from '../shared/i18n';
import { InlineFieldError } from './SharedUI';

const YEAR_OPTIONS: number[] = Array.from(
  { length: GRADUATION_YEAR_MAX - GRADUATION_YEAR_MIN + 1 },
  (_, idx) => GRADUATION_YEAR_MAX - idx
);

export function createStableEntryId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatYearMonthDisplay(
  value: string | null | undefined,
  locale: Locale
): string {
  if (!value) return '';
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value.trim());
  if (!match) return value;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = TRANSLATIONS[locale].profileEditor.months[monthIdx] || match[2];
  return `${monthName.slice(0, 3)} ${year}`;
}

export interface MonthYearPickerProps {
  idPrefix: string;
  label: string;
  value: string | null;
  onChange: (next: string | null) => void;
  locale: Locale;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  hint?: string;
  allowClear?: boolean;
}

/**
 * Accessible bilingual YYYY-MM Month + Year selector (1980–2035).
 * Avoids inconsistent browser `<input type="month">` support and lets users
 * clear optional dates explicitly.
 */
export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  idPrefix,
  label,
  value,
  onChange,
  locale,
  required = false,
  disabled = false,
  error,
  hint,
  allowClear = true,
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const parsed = value && /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) ? value.split('-') : null;
  const [partialYear, setPartialYear] = useState<string>(parsed ? parsed[0] : '');
  const [partialMonth, setPartialMonth] = useState<string>(parsed ? parsed[1] : '');

  useEffect(() => {
    if (value && /^(\d{4})-(0[1-9]|1[0-2])$/.test(value)) {
      const [y, m] = value.split('-');
      setPartialYear(y);
      setPartialMonth(m);
    } else if (!value) {
      if (disabled) {
        setPartialYear('');
        setPartialMonth('');
      }
    }
  }, [value, disabled]);

  const errorId = `${idPrefix}-error`;
  const hintId = `${idPrefix}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  function handleMonthChange(nextMonth: string) {
    setPartialMonth(nextMonth);
    if (nextMonth && partialYear) {
      onChange(`${partialYear}-${nextMonth}`);
    } else if (!nextMonth && !partialYear) {
      onChange(null);
    } else {
      onChange(null);
    }
  }

  function handleYearChange(nextYear: string) {
    setPartialYear(nextYear);
    if (partialMonth && nextYear) {
      onChange(`${nextYear}-${partialMonth}`);
    } else if (!partialMonth && !nextYear) {
      onChange(null);
    } else {
      onChange(null);
    }
  }

  function handleClear() {
    setPartialYear('');
    setPartialMonth('');
    onChange(null);
  }

  const hasSelection = Boolean(value || partialYear || partialMonth);
  const incompleteHint = !disabled && ((partialYear && !partialMonth) || (!partialYear && partialMonth));

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`${idPrefix}-month`} className="block text-sm font-semibold text-[#102536]">
          {label} {required && <span className="text-[#C24141]">*</span>}
        </label>
        {allowClear && !disabled && hasSelection && (
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-semibold text-[#008278] hover:text-[#0D2942] underline cursor-pointer"
          >
            {pe.clearDateBtn}
          </button>
        )}
      </div>

      <div className="mt-1.5 grid grid-cols-2 gap-2">
        <select
          id={`${idPrefix}-month`}
          aria-label={`${label} — ${pe.monthPlaceholder}`}
          aria-invalid={Boolean(error || incompleteHint) || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          value={disabled ? '' : partialMonth}
          onChange={(e) => handleMonthChange(e.target.value)}
          className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base disabled:bg-slate-100 disabled:text-[#607080] ${
            error || incompleteHint ? 'border-[#C24141]' : 'border-[#CBD5E1]'
          }`}
        >
          <option value="">{pe.monthPlaceholder}</option>
          {pe.months.map((mName, idx) => {
            const val = String(idx + 1).padStart(2, '0');
            return (
              <option key={val} value={val}>
                {mName}
              </option>
            );
          })}
        </select>

        <select
          id={`${idPrefix}-year`}
          aria-label={`${label} — ${pe.yearPlaceholder}`}
          aria-invalid={Boolean(error || incompleteHint) || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          value={disabled ? '' : partialYear}
          onChange={(e) => handleYearChange(e.target.value)}
          className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base tabular-nums disabled:bg-slate-100 disabled:text-[#607080] ${
            error || incompleteHint ? 'border-[#C24141]' : 'border-[#CBD5E1]'
          }`}
        >
          <option value="">{pe.yearPlaceholder}</option>
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <InlineFieldError id={errorId} message={error} />
      ) : incompleteHint ? (
        <InlineFieldError id={errorId} message={pe.errMonthIncomplete} />
      ) : hint ? (
        <p id={hintId} className="mt-1 text-xs leading-relaxed text-[#607080]">
          {hint}
        </p>
      ) : null}
    </div>
  );
};

export interface StringChipListEditorProps {
  id: string;
  label: string;
  placeholder: string;
  items: string[];
  onChange: (next: string[]) => void;
  maxItems: number;
  maxItemLength: number;
  locale: Locale;
  error?: string;
}

export const StringChipListEditor: React.FC<StringChipListEditorProps> = ({
  id,
  label,
  placeholder,
  items,
  onChange,
  maxItems,
  maxItemLength,
  locale,
  error,
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const [inputValue, setInputValue] = useState('');
  const [localError, setLocalError] = useState('');

  function addItem() {
    const cleaned = inputValue.trim();
    if (!cleaned) return;
    if (cleaned.length > maxItemLength) {
      setLocalError(interpolate(pe.errItemMaxLength, { max: maxItemLength }));
      return;
    }
    if (items.length >= maxItems) {
      setLocalError(interpolate(pe.errItemLimitReached, { max: maxItems }));
      return;
    }
    if (items.some((existing) => existing.toLowerCase() === cleaned.toLowerCase())) {
      setInputValue('');
      setLocalError('');
      return;
    }
    onChange([...items, cleaned]);
    setInputValue('');
    setLocalError('');
  }

  const effectiveError = error || localError;
  const errorId = `${id}-error`;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-[#102536]">
          {label}
        </label>
        <span className="text-xs font-mono tabular-nums text-[#607080]">
          {items.length} / {maxItems}
        </span>
      </div>

      <div className="mt-1.5 flex gap-2">
        <input
          id={id}
          type="text"
          value={inputValue}
          disabled={items.length >= maxItems}
          aria-invalid={Boolean(effectiveError) || undefined}
          aria-describedby={effectiveError ? errorId : undefined}
          onChange={(e) => {
            setInputValue(e.target.value);
            if (localError) setLocalError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className={`min-h-11 min-w-0 flex-1 rounded-lg border px-3.5 py-2 text-base disabled:bg-slate-100 ${
            effectiveError ? 'border-[#C24141]' : 'border-[#CBD5E1]'
          }`}
        />
        <button
          type="button"
          onClick={addItem}
          disabled={items.length >= maxItems || !inputValue.trim()}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addItemBtn}</span>
        </button>
      </div>

      <InlineFieldError id={errorId} message={effectiveError} />

      {items.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-2">
          {items.map((item) => (
            <li
              key={item}
              className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-[#F5F7FA] px-2.5 py-1.5 text-sm text-[#102536]"
            >
              <span className="break-words">{item}</span>
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x !== item))}
                aria-label={`${pe.removeBtn} ${item}`}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#607080] hover:bg-slate-200 hover:text-[#102536] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export interface ConfirmRemoveDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmRemoveDialog: React.FC<ConfirmRemoveDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}) => {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D2942]/55 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-xl space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#C24141]">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-bold text-[#102536]">
              {title}
            </h3>
            <p id={descId} className="mt-1 text-sm leading-relaxed text-[#607080]">
              {description}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#C24141] px-4 py-2 text-sm font-semibold text-white hover:bg-[#A63333] cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
