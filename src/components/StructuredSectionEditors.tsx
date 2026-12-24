import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ACTIVITY_AWARD_CATEGORIES,
  ACTIVITY_AWARD_CATEGORY_LABELS,
  EXTENDED_FIELD_MAX_LENGTHS,
  NESTED_LIST_LIMITS,
  PROJECT_CATEGORIES,
  PROJECT_CATEGORY_LABELS,
  STRUCTURED_ARRAY_LIMITS,
  WORK_EXPERIENCE_TYPES,
  WORK_EXPERIENCE_TYPE_LABELS,
  type ActivityAwardEntry,
  type AdditionalEducationEntry,
  type DetailedCertificationEntry,
  type OtherProfessionalLink,
  type ProfessionalReferenceEntry,
  type ProjectEntry,
  type WorkExperienceEntry,
} from '../shared/profileContracts';
import { containsSensitiveIdData, validatePortfolioUrl } from '../shared/logic';
import { validateCgpaPair } from '../shared/profileFoundation';
import type { StructuredExternalError } from '../shared/profileValidationMap';
import {
  TRANSLATIONS,
  formatLocalizedDate,
  interpolate,
  type Locale,
} from '../shared/i18n';
import { ErrorAlert, InlineFieldError, SuccessBanner, focusFieldById } from './SharedUI';
import {
  ConfirmRemoveDialog,
  MonthYearPicker,
  StringChipListEditor,
  createStableEntryId,
  formatYearMonthDisplay,
} from './ProfileFormControls';

export interface StructuredDraftState {
  open: boolean;
  dirty: boolean;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed);
}

function stableJson(value: unknown): string {
  return JSON.stringify(value);
}

// ---------------------------------------------------------------------------
// 1. Additional Education Editor (max 5)
// ---------------------------------------------------------------------------

interface AdditionalEducationEditorProps {
  entries: AdditionalEducationEntry[];
  onChange: (next: AdditionalEducationEntry[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const EDU_FIELD_ELEMENT_IDS: Record<string, string> = {
  institution: 'edu-inst',
  qualification: 'edu-qual',
  programme: 'edu-prog',
  start_month: 'edu-start-month',
  end_month: 'edu-end-month',
  cgpa: 'edu-cgpa',
  cgpa_scale: 'edu-scale',
  academic_honours: 'edu-honours',
};

export const AdditionalEducationEditor: React.FC<AdditionalEducationEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.additional_education;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AdditionalEducationEntry | null>(null);
  const [cgpaInput, setCgpaInput] = useState('');
  const [scaleInput, setScaleInput] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<AdditionalEducationEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty =
    form !== null &&
    stableJson({ form, cgpaInput, scaleInput }) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setCgpaInput('');
      setScaleInput('');
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField =
        externalError.field === 'cgpa_scale'
          ? 'cgpa'
          : externalError.field || 'institution';
      if (!form || form.id !== targetItem.id) {
        const cloned: AdditionalEducationEntry = {
          ...targetItem,
          relevant_coursework: [...targetItem.relevant_coursework],
        };
        const nextCgpa = targetItem.cgpa !== null ? String(targetItem.cgpa) : '';
        const nextScale = targetItem.cgpa_scale !== null ? String(targetItem.cgpa_scale) : '';
        initialSnapshotRef.current = stableJson({
          form: cloned,
          cgpaInput: nextCgpa,
          scaleInput: nextScale,
        });
        setEditingId(targetItem.id);
        setForm(cloned);
        setCgpaInput(nextCgpa);
        setScaleInput(nextScale);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = EDU_FIELD_ELEMENT_IDS[externalError.field || ''] || 'edu-inst';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('edu');
    const blank: AdditionalEducationEntry = {
      id,
      institution: '',
      qualification: '',
      programme: '',
      start_month: '',
      end_month: null,
      is_current: false,
      cgpa: null,
      cgpa_scale: null,
      relevant_coursework: [],
      academic_honours: '',
    };
    initialSnapshotRef.current = stableJson({ form: blank, cgpaInput: '', scaleInput: '' });
    setEditingId(id);
    setForm(blank);
    setCgpaInput('');
    setScaleInput('');
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: AdditionalEducationEntry) {
    const cloned: AdditionalEducationEntry = {
      ...item,
      relevant_coursework: [...item.relevant_coursework],
    };
    const nextCgpa = item.cgpa !== null ? String(item.cgpa) : '';
    const nextScale = item.cgpa_scale !== null ? String(item.cgpa_scale) : '';
    initialSnapshotRef.current = stableJson({
      form: cloned,
      cgpaInput: nextCgpa,
      scaleInput: nextScale,
    });
    setEditingId(item.id);
    setForm(cloned);
    setCgpaInput(nextCgpa);
    setScaleInput(nextScale);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setCgpaInput('');
    setScaleInput('');
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};

    const inst = form.institution.trim();
    const qual = form.qualification.trim();
    const prog = form.programme.trim();
    const honours = form.academic_honours.trim();

    if (!inst) errs.institution = pe.errRequiredField;
    else if (inst.length > EXTENDED_FIELD_MAX_LENGTHS.institution) {
      errs.institution = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.institution });
    }

    if (!qual) errs.qualification = pe.errRequiredField;
    else if (qual.length > EXTENDED_FIELD_MAX_LENGTHS.qualification) {
      errs.qualification = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.qualification });
    }

    if (!prog) errs.programme = pe.errRequiredField;
    else if (prog.length > EXTENDED_FIELD_MAX_LENGTHS.programme) {
      errs.programme = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.programme });
    }

    if (!form.start_month) {
      errs.start_month = pe.errStartMonthRequired;
    }

    const effectiveEnd = form.is_current ? null : form.end_month;
    if (form.start_month && effectiveEnd && effectiveEnd < form.start_month) {
      errs.end_month = pe.errEndBeforeStart;
    }

    if (honours.length > EXTENDED_FIELD_MAX_LENGTHS.academic_honours) {
      errs.academic_honours = interpolate(pe.errMaxLength, {
        max: EXTENDED_FIELD_MAX_LENGTHS.academic_honours,
      });
    }

    const cgpaCheck = validateCgpaPair(
      cgpaInput === '' ? null : cgpaInput.trim() === '' ? cgpaInput : cgpaInput.trim(),
      scaleInput === '' ? null : scaleInput.trim() === '' ? scaleInput : scaleInput.trim()
    );
    if (!cgpaCheck.valid) {
      if (cgpaCheck.error?.includes('decimal')) errs.cgpa = pe.errCgpaDecimalPrecision;
      else if (cgpaCheck.error?.includes('together')) errs.cgpa = pe.errCgpaPairRequired;
      else if (cgpaCheck.error?.includes('valid numbers')) errs.cgpa = pe.errCgpaInvalidNumber;
      else errs.cgpa = pe.errCgpaRange;
    }

    const candidate: AdditionalEducationEntry = {
      ...form,
      institution: inst,
      qualification: qual,
      programme: prog,
      end_month: effectiveEnd,
      cgpa: cgpaCheck.valid && cgpaCheck.value ? cgpaCheck.value.cgpa : null,
      cgpa_scale: cgpaCheck.valid && cgpaCheck.value ? cgpaCheck.value.cgpa_scale : null,
      academic_honours: honours,
    };

    if (containsSensitiveIdData(candidate).blocked) {
      errs.institution = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    const next = exists
      ? entries.map((e) => (e.id === candidate.id ? candidate : e))
      : [...entries, candidate];
    onChange(next);
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.additionalEducationTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.additionalEducationDesc}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addEducationBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="add-edu-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="edu-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editEducationTitle : pe.newEducationTitle}
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edu-inst" className="block text-sm font-semibold text-[#102536]">
                {pe.eduInstitutionLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="edu-inst"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.institution}
                value={form.institution}
                aria-invalid={Boolean(fieldErrors.institution) || undefined}
                aria-describedby={fieldErrors.institution ? 'edu-inst-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, institution: e.target.value });
                  if (fieldErrors.institution) setFieldErrors({ ...fieldErrors, institution: '' });
                }}
                placeholder={pe.eduInstitutionPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.institution ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="edu-inst-err" message={fieldErrors.institution} />
            </div>

            <div>
              <label htmlFor="edu-qual" className="block text-sm font-semibold text-[#102536]">
                {pe.eduQualificationLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="edu-qual"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.qualification}
                value={form.qualification}
                aria-invalid={Boolean(fieldErrors.qualification) || undefined}
                aria-describedby={fieldErrors.qualification ? 'edu-qual-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, qualification: e.target.value });
                  if (fieldErrors.qualification) setFieldErrors({ ...fieldErrors, qualification: '' });
                }}
                placeholder={pe.eduQualificationPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.qualification ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="edu-qual-err" message={fieldErrors.qualification} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="edu-prog" className="block text-sm font-semibold text-[#102536]">
                {pe.eduProgrammeLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="edu-prog"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.programme}
                value={form.programme}
                aria-invalid={Boolean(fieldErrors.programme) || undefined}
                aria-describedby={fieldErrors.programme ? 'edu-prog-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, programme: e.target.value });
                  if (fieldErrors.programme) setFieldErrors({ ...fieldErrors, programme: '' });
                }}
                placeholder={pe.eduProgrammePlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.programme ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="edu-prog-err" message={fieldErrors.programme} />
            </div>

            <MonthYearPicker
              idPrefix="edu-start"
              label={pe.eduStartMonthLabel}
              value={form.start_month || null}
              required
              locale={locale}
              error={fieldErrors.start_month}
              onChange={(val) => {
                setForm({ ...form, start_month: val ?? '' });
                if (fieldErrors.start_month) setFieldErrors({ ...fieldErrors, start_month: '' });
              }}
            />

            <MonthYearPicker
              idPrefix="edu-end"
              label={pe.eduEndMonthLabel}
              value={form.is_current ? null : form.end_month}
              disabled={form.is_current}
              locale={locale}
              error={fieldErrors.end_month}
              onChange={(val) => {
                setForm({ ...form, end_month: val });
                if (fieldErrors.end_month) setFieldErrors({ ...fieldErrors, end_month: '' });
              }}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#102536] cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_current}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm({
                  ...form,
                  is_current: checked,
                  end_month: checked ? null : form.end_month,
                });
                if (checked && fieldErrors.end_month) {
                  setFieldErrors({ ...fieldErrors, end_month: '' });
                }
              }}
              className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
            />
            <span>{pe.eduIsCurrentLabel}</span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edu-cgpa" className="block text-sm font-semibold text-[#102536]">
                {pe.cgpaLabel}
              </label>
              <input
                id="edu-cgpa"
                type="text"
                inputMode="decimal"
                value={cgpaInput}
                aria-invalid={Boolean(fieldErrors.cgpa) || undefined}
                aria-describedby={fieldErrors.cgpa ? 'edu-cgpa-err' : undefined}
                onChange={(e) => {
                  setCgpaInput(e.target.value);
                  if (fieldErrors.cgpa) setFieldErrors({ ...fieldErrors, cgpa: '' });
                }}
                placeholder={pe.cgpaPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base tabular-nums ${
                  fieldErrors.cgpa ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
            </div>
            <div>
              <label htmlFor="edu-scale" className="block text-sm font-semibold text-[#102536]">
                {pe.cgpaScaleLabel}
              </label>
              <input
                id="edu-scale"
                type="text"
                inputMode="decimal"
                value={scaleInput}
                aria-invalid={Boolean(fieldErrors.cgpa) || undefined}
                aria-describedby={fieldErrors.cgpa ? 'edu-cgpa-err' : undefined}
                onChange={(e) => {
                  setScaleInput(e.target.value);
                  if (fieldErrors.cgpa) setFieldErrors({ ...fieldErrors, cgpa: '' });
                }}
                placeholder={pe.cgpaScalePlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base tabular-nums ${
                  fieldErrors.cgpa ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
            </div>
            {fieldErrors.cgpa && (
              <div className="sm:col-span-2">
                <InlineFieldError id="edu-cgpa-err" message={fieldErrors.cgpa} />
              </div>
            )}
          </div>

          <StringChipListEditor
            id="edu-coursework"
            label={pe.eduCourseworkLabel}
            placeholder={pe.eduCourseworkPlaceholder}
            items={form.relevant_coursework}
            onChange={(next) => setForm({ ...form, relevant_coursework: next })}
            maxItems={NESTED_LIST_LIMITS.relevant_coursework}
            maxItemLength={EXTENDED_FIELD_MAX_LENGTHS.coursework_item}
            locale={locale}
          />

          <div>
            <label htmlFor="edu-honours" className="block text-sm font-semibold text-[#102536]">
              {pe.eduHonoursLabel}
            </label>
            <input
              id="edu-honours"
              type="text"
              maxLength={EXTENDED_FIELD_MAX_LENGTHS.academic_honours}
              value={form.academic_honours}
              aria-invalid={Boolean(fieldErrors.academic_honours) || undefined}
              aria-describedby={fieldErrors.academic_honours ? 'edu-honours-err' : undefined}
              onChange={(e) => {
                setForm({ ...form, academic_honours: e.target.value });
                if (fieldErrors.academic_honours) {
                  setFieldErrors({ ...fieldErrors, academic_honours: '' });
                }
              }}
              placeholder={pe.eduHonoursPlaceholder}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
            />
            <InlineFieldError id="edu-honours-err" message={fieldErrors.academic_honours} />
          </div>

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.additionalEducationEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <h4 className="text-sm font-bold text-[#102536]">
                  {item.qualification} — {item.programme}
                </h4>
                <p className="text-sm text-[#008278] font-medium">{item.institution}</p>
                <p className="text-xs text-[#607080]">
                  {formatYearMonthDisplay(item.start_month, locale)} –{' '}
                  {item.is_current
                    ? pe.presentLabel
                    : item.end_month
                    ? formatYearMonthDisplay(item.end_month, locale)
                    : pe.presentLabel}
                  {item.cgpa !== null && item.cgpa_scale !== null
                    ? ` · CGPA ${item.cgpa.toFixed(2)} / ${item.cgpa_scale.toFixed(2)}`
                    : ''}
                </p>
                {item.academic_honours && (
                  <p className="text-xs text-[#102536]">{item.academic_honours}</p>
                )}
                {item.relevant_coursework.length > 0 && (
                  <p className="text-xs text-[#607080]">
                    {pe.eduCourseworkLabel}: {item.relevant_coursework.join(', ')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, {
          label: pendingRemove ? `${pendingRemove.qualification} (${pendingRemove.institution})` : '',
        })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) {
            onChange(entries.filter((e) => e.id !== pendingRemove.id));
          }
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. Work Experience Editor (max 15)
// ---------------------------------------------------------------------------

interface WorkExperienceEditorProps {
  entries: WorkExperienceEntry[];
  onChange: (next: WorkExperienceEntry[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const WORK_FIELD_ELEMENT_IDS: Record<string, string> = {
  organisation: 'work-org',
  position: 'work-pos',
  experience_type: 'work-type',
  location: 'work-loc',
  start_month: 'work-start-month',
  end_month: 'work-end-month',
  description: 'work-desc',
  highlights: 'work-highlights',
};

export const WorkExperienceEditor: React.FC<WorkExperienceEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.work_experiences;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkExperienceEntry | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<WorkExperienceEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField = externalError.field || 'organisation';
      if (!form || form.id !== targetItem.id) {
        const cloned: WorkExperienceEntry = { ...targetItem, highlights: [...targetItem.highlights] };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = WORK_FIELD_ELEMENT_IDS[mappedField] || 'work-org';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('exp');
    const blank: WorkExperienceEntry = {
      id,
      organisation: '',
      position: '',
      experience_type: 'internship',
      location: '',
      start_month: '',
      end_month: null,
      is_current: false,
      description: '',
      highlights: [],
    };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: WorkExperienceEntry) {
    const cloned: WorkExperienceEntry = { ...item, highlights: [...item.highlights] };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const org = form.organisation.trim();
    const pos = form.position.trim();
    const loc = form.location.trim();
    const desc = form.description.trim();

    if (!org) errs.organisation = pe.errRequiredField;
    else if (org.length > EXTENDED_FIELD_MAX_LENGTHS.organisation) {
      errs.organisation = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.organisation });
    }
    if (!pos) errs.position = pe.errRequiredField;
    else if (pos.length > EXTENDED_FIELD_MAX_LENGTHS.position) {
      errs.position = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.position });
    }
    if (loc.length > EXTENDED_FIELD_MAX_LENGTHS.location) {
      errs.location = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.location });
    }
    if (!form.start_month) {
      errs.start_month = pe.errStartMonthRequired;
    }
    const effectiveEnd = form.is_current ? null : form.end_month;
    if (!form.is_current && !effectiveEnd) {
      errs.end_month = pe.errEndMonthRequired;
    } else if (form.start_month && effectiveEnd && effectiveEnd < form.start_month) {
      errs.end_month = pe.errEndBeforeStart;
    }
    if (desc.length > EXTENDED_FIELD_MAX_LENGTHS.description) {
      errs.description = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.description });
    }

    const candidate: WorkExperienceEntry = {
      ...form,
      organisation: org,
      position: pos,
      location: loc,
      end_month: effectiveEnd,
      description: desc,
    };
    if (containsSensitiveIdData(candidate).blocked) {
      errs.description = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.structuredWorkTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.structuredWorkDesc}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addWorkBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="work-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="work-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editWorkTitle : pe.newWorkTitle}
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="work-org" className="block text-sm font-semibold text-[#102536]">
                {pe.workOrgLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="work-org"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.organisation}
                value={form.organisation}
                aria-invalid={Boolean(fieldErrors.organisation) || undefined}
                aria-describedby={fieldErrors.organisation ? 'work-org-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, organisation: e.target.value });
                  if (fieldErrors.organisation) setFieldErrors({ ...fieldErrors, organisation: '' });
                }}
                placeholder={pe.workOrgPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.organisation ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="work-org-err" message={fieldErrors.organisation} />
            </div>

            <div>
              <label htmlFor="work-pos" className="block text-sm font-semibold text-[#102536]">
                {pe.workPositionLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="work-pos"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.position}
                value={form.position}
                aria-invalid={Boolean(fieldErrors.position) || undefined}
                aria-describedby={fieldErrors.position ? 'work-pos-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, position: e.target.value });
                  if (fieldErrors.position) setFieldErrors({ ...fieldErrors, position: '' });
                }}
                placeholder={pe.workPositionPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.position ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="work-pos-err" message={fieldErrors.position} />
            </div>

            <div>
              <label htmlFor="work-type" className="block text-sm font-semibold text-[#102536]">
                {pe.workTypeLabel} <span className="text-[#C24141]">*</span>
              </label>
              <select
                id="work-type"
                value={form.experience_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    experience_type: e.target.value as WorkExperienceEntry['experience_type'],
                  })
                }
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              >
                {WORK_EXPERIENCE_TYPES.map((typeKey) => (
                  <option key={typeKey} value={typeKey}>
                    {WORK_EXPERIENCE_TYPE_LABELS[typeKey][locale]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="work-loc" className="block text-sm font-semibold text-[#102536]">
                {pe.workLocationLabel}
              </label>
              <input
                id="work-loc"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.location}
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder={pe.workLocationPlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
              <InlineFieldError id="work-loc-err" message={fieldErrors.location} />
            </div>

            <MonthYearPicker
              idPrefix="work-start"
              label={pe.workStartMonthLabel}
              value={form.start_month || null}
              required
              locale={locale}
              error={fieldErrors.start_month}
              onChange={(val) => {
                setForm({ ...form, start_month: val || '' });
                if (fieldErrors.start_month) setFieldErrors({ ...fieldErrors, start_month: '' });
              }}
            />

            <MonthYearPicker
              idPrefix="work-end"
              label={pe.workEndMonthLabel}
              value={form.is_current ? null : form.end_month}
              required={!form.is_current}
              disabled={form.is_current}
              locale={locale}
              error={fieldErrors.end_month}
              onChange={(val) => {
                setForm({ ...form, end_month: val });
                if (fieldErrors.end_month) setFieldErrors({ ...fieldErrors, end_month: '' });
              }}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#102536] cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_current}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm({
                  ...form,
                  is_current: checked,
                  end_month: checked ? null : form.end_month,
                });
                if (checked && fieldErrors.end_month) {
                  setFieldErrors({ ...fieldErrors, end_month: '' });
                }
              }}
              className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
            />
            <span>{pe.workIsCurrentLabel}</span>
          </label>

          <div>
            <label htmlFor="work-desc" className="block text-sm font-semibold text-[#102536]">
              {pe.workDescLabel}
            </label>
            <textarea
              id="work-desc"
              rows={3}
              maxLength={EXTENDED_FIELD_MAX_LENGTHS.description}
              value={form.description}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              aria-describedby={fieldErrors.description ? 'work-desc-err' : undefined}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                if (fieldErrors.description) setFieldErrors({ ...fieldErrors, description: '' });
              }}
              placeholder={pe.workDescPlaceholder}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                fieldErrors.description ? 'border-[#C24141]' : 'border-[#CBD5E1]'
              }`}
            />
            <InlineFieldError id="work-desc-err" message={fieldErrors.description} />
          </div>

          <StringChipListEditor
            id="work-highlights"
            label={pe.workHighlightsLabel}
            placeholder={pe.workHighlightsPlaceholder}
            items={form.highlights}
            onChange={(next) => setForm({ ...form, highlights: next })}
            maxItems={NESTED_LIST_LIMITS.highlights}
            maxItemLength={EXTENDED_FIELD_MAX_LENGTHS.highlight_item}
            locale={locale}
          />

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.workEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-[#102536]">{item.position}</h4>
                  <span className="rounded-md border border-[#DFE5EB] bg-[#F5F7FA] px-2 py-0.5 text-xs font-medium text-[#0D2942]">
                    {WORK_EXPERIENCE_TYPE_LABELS[item.experience_type][locale]}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#008278]">
                  {item.organisation}
                  {item.location ? ` · ${item.location}` : ''}
                </p>
                <p className="text-xs text-[#607080]">
                  {formatYearMonthDisplay(item.start_month, locale)} –{' '}
                  {item.is_current
                    ? pe.presentLabel
                    : formatYearMonthDisplay(item.end_month, locale)}
                </p>
                {item.description && (
                  <p className="text-sm leading-relaxed text-[#607080]">{item.description}</p>
                )}
                {item.highlights.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-xs text-[#102536] space-y-0.5">
                    {item.highlights.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, {
          label: pendingRemove ? `${pendingRemove.position} — ${pendingRemove.organisation}` : '',
        })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Projects Editor (max 15)
// ---------------------------------------------------------------------------

interface ProjectsEditorProps {
  entries: ProjectEntry[];
  onChange: (next: ProjectEntry[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const PROJECT_FIELD_ELEMENT_IDS: Record<string, string> = {
  title: 'proj-title',
  category: 'proj-cat',
  role: 'proj-role',
  start_month: 'proj-start-month',
  end_month: 'proj-end-month',
  description: 'proj-desc',
  technologies: 'proj-tech',
  highlights: 'proj-highlights',
  url: 'proj-url',
};

export const ProjectsEditor: React.FC<ProjectsEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.projects;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectEntry | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<ProjectEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField = externalError.field || 'title';
      if (!form || form.id !== targetItem.id) {
        const cloned: ProjectEntry = {
          ...targetItem,
          technologies: [...targetItem.technologies],
          highlights: [...targetItem.highlights],
        };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = PROJECT_FIELD_ELEMENT_IDS[mappedField] || 'proj-title';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('proj');
    const blank: ProjectEntry = {
      id,
      title: '',
      role: '',
      category: 'academic',
      start_month: null,
      end_month: null,
      is_ongoing: false,
      description: '',
      technologies: [],
      url: '',
      highlights: [],
    };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: ProjectEntry) {
    const cloned: ProjectEntry = {
      ...item,
      technologies: [...item.technologies],
      highlights: [...item.highlights],
    };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const title = form.title.trim();
    const role = form.role.trim();
    const desc = form.description.trim();
    const rawUrl = form.url.trim();

    if (!title) errs.title = pe.errRequiredField;
    else if (title.length > EXTENDED_FIELD_MAX_LENGTHS.project_title) {
      errs.title = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.project_title });
    }
    if (role.length > EXTENDED_FIELD_MAX_LENGTHS.project_role) {
      errs.role = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.project_role });
    }
    const effectiveEnd = form.is_ongoing ? null : form.end_month;
    if (form.start_month && effectiveEnd && effectiveEnd < form.start_month) {
      errs.end_month = pe.errEndBeforeStart;
    }
    if (desc.length > EXTENDED_FIELD_MAX_LENGTHS.description) {
      errs.description = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.description });
    }
    let normalizedUrl = '';
    if (rawUrl) {
      const check = validatePortfolioUrl(rawUrl);
      if (!check.valid || check.normalized.length > EXTENDED_FIELD_MAX_LENGTHS.link_url) {
        errs.url = pe.errInvalidUrl;
      } else {
        normalizedUrl = check.normalized;
      }
    }

    const candidate: ProjectEntry = {
      ...form,
      title,
      role,
      end_month: effectiveEnd,
      description: desc,
      url: normalizedUrl,
    };
    if (containsSensitiveIdData(candidate).blocked) {
      errs.description = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.structuredProjectsTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.structuredProjectsDesc}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addProjectBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="proj-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="proj-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editProjectTitle : pe.newProjectTitle}
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="proj-title" className="block text-sm font-semibold text-[#102536]">
                {pe.projectTitleLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="proj-title"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.project_title}
                value={form.title}
                aria-invalid={Boolean(fieldErrors.title) || undefined}
                aria-describedby={fieldErrors.title ? 'proj-title-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  if (fieldErrors.title) setFieldErrors({ ...fieldErrors, title: '' });
                }}
                placeholder={pe.projectTitlePlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.title ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="proj-title-err" message={fieldErrors.title} />
            </div>

            <div>
              <label htmlFor="proj-cat" className="block text-sm font-semibold text-[#102536]">
                {pe.projectCategoryLabel} <span className="text-[#C24141]">*</span>
              </label>
              <select
                id="proj-cat"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as ProjectEntry['category'] })
                }
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {PROJECT_CATEGORY_LABELS[cat][locale]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="proj-role" className="block text-sm font-semibold text-[#102536]">
                {pe.projectRoleLabel}
              </label>
              <input
                id="proj-role"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.project_role}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder={pe.projectRolePlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
              <InlineFieldError id="proj-role-err" message={fieldErrors.role} />
            </div>

            <MonthYearPicker
              idPrefix="proj-start"
              label={pe.projectStartMonthLabel}
              value={form.start_month}
              locale={locale}
              onChange={(val) => setForm({ ...form, start_month: val })}
            />

            <MonthYearPicker
              idPrefix="proj-end"
              label={pe.projectEndMonthLabel}
              value={form.is_ongoing ? null : form.end_month}
              disabled={form.is_ongoing}
              locale={locale}
              error={fieldErrors.end_month}
              onChange={(val) => {
                setForm({ ...form, end_month: val });
                if (fieldErrors.end_month) setFieldErrors({ ...fieldErrors, end_month: '' });
              }}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#102536] cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_ongoing}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm({
                  ...form,
                  is_ongoing: checked,
                  end_month: checked ? null : form.end_month,
                });
                if (checked && fieldErrors.end_month) {
                  setFieldErrors({ ...fieldErrors, end_month: '' });
                }
              }}
              className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
            />
            <span>{pe.projectOngoingLabel}</span>
          </label>

          <div>
            <label htmlFor="proj-desc" className="block text-sm font-semibold text-[#102536]">
              {pe.projectDescLabel}
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              maxLength={EXTENDED_FIELD_MAX_LENGTHS.description}
              value={form.description}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              aria-describedby={fieldErrors.description ? 'proj-desc-err' : undefined}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                if (fieldErrors.description) setFieldErrors({ ...fieldErrors, description: '' });
              }}
              placeholder={pe.projectDescPlaceholder}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                fieldErrors.description ? 'border-[#C24141]' : 'border-[#CBD5E1]'
              }`}
            />
            <InlineFieldError id="proj-desc-err" message={fieldErrors.description} />
          </div>

          <StringChipListEditor
            id="proj-tech"
            label={pe.projectTechLabel}
            placeholder={pe.projectTechPlaceholder}
            items={form.technologies}
            onChange={(next) => setForm({ ...form, technologies: next })}
            maxItems={NESTED_LIST_LIMITS.technologies}
            maxItemLength={EXTENDED_FIELD_MAX_LENGTHS.technology_item}
            locale={locale}
          />

          <StringChipListEditor
            id="proj-highlights"
            label={pe.projectHighlightsLabel}
            placeholder={pe.projectHighlightsPlaceholder}
            items={form.highlights}
            onChange={(next) => setForm({ ...form, highlights: next })}
            maxItems={NESTED_LIST_LIMITS.highlights}
            maxItemLength={EXTENDED_FIELD_MAX_LENGTHS.highlight_item}
            locale={locale}
          />

          <div>
            <label htmlFor="proj-url" className="block text-sm font-semibold text-[#102536]">
              {pe.projectUrlLabel}
            </label>
            <input
              id="proj-url"
              type="url"
              maxLength={EXTENDED_FIELD_MAX_LENGTHS.link_url}
              value={form.url}
              aria-invalid={Boolean(fieldErrors.url) || undefined}
              aria-describedby={fieldErrors.url ? 'proj-url-err' : undefined}
              onChange={(e) => {
                setForm({ ...form, url: e.target.value });
                if (fieldErrors.url) setFieldErrors({ ...fieldErrors, url: '' });
              }}
              placeholder={pe.projectUrlPlaceholder}
              className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                fieldErrors.url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
              }`}
            />
            <InlineFieldError id="proj-url-err" message={fieldErrors.url} />
          </div>

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.projectsEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-[#102536]">{item.title}</h4>
                  <span className="rounded-md border border-[#DFE5EB] bg-[#F5F7FA] px-2 py-0.5 text-xs font-medium text-[#0D2942]">
                    {PROJECT_CATEGORY_LABELS[item.category][locale]}
                  </span>
                </div>
                {(item.role || item.start_month || item.is_ongoing) && (
                  <p className="text-xs text-[#607080]">
                    {[
                      item.role,
                      item.start_month
                        ? `${formatYearMonthDisplay(item.start_month, locale)} – ${
                            item.is_ongoing
                              ? pe.ongoingLabel
                              : item.end_month
                              ? formatYearMonthDisplay(item.end_month, locale)
                              : pe.ongoingLabel
                          }`
                        : item.is_ongoing
                        ? pe.ongoingLabel
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                {item.description && (
                  <p className="text-sm leading-relaxed text-[#607080]">{item.description}</p>
                )}
                {item.technologies.length > 0 && (
                  <p className="text-xs text-[#102536]">
                    <strong>{pe.projectTechLabel}:</strong> {item.technologies.join(', ')}
                  </p>
                )}
                {item.url && isSafeHttpUrl(item.url) && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#008278] hover:text-[#0D2942] break-all"
                  >
                    <span>{item.url}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, { label: pendingRemove?.title || '' })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. Activities & Awards Editor (max 15)
// ---------------------------------------------------------------------------

interface ActivitiesAwardsEditorProps {
  entries: ActivityAwardEntry[];
  onChange: (next: ActivityAwardEntry[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const ACTIVITY_FIELD_ELEMENT_IDS: Record<string, string> = {
  title: 'act-title',
  category: 'act-cat',
  organisation: 'act-org',
  role: 'act-role',
  achievement: 'act-ach',
  start_month: 'act-start-month',
  end_month: 'act-end-month',
  description: 'act-desc',
};

export const ActivitiesAwardsEditor: React.FC<ActivitiesAwardsEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.activities_awards;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ActivityAwardEntry | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<ActivityAwardEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField = externalError.field || 'title';
      if (!form || form.id !== targetItem.id) {
        const cloned: ActivityAwardEntry = { ...targetItem };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = ACTIVITY_FIELD_ELEMENT_IDS[mappedField] || 'act-title';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('act');
    const blank: ActivityAwardEntry = {
      id,
      title: '',
      category: 'leadership',
      organisation: '',
      role: '',
      start_month: null,
      end_month: null,
      is_ongoing: false,
      description: '',
      achievement: '',
    };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: ActivityAwardEntry) {
    const cloned: ActivityAwardEntry = { ...item };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const title = form.title.trim();
    const org = form.organisation.trim();
    const role = form.role.trim();
    const desc = form.description.trim();
    const ach = form.achievement.trim();

    if (!title) errs.title = pe.errRequiredField;
    else if (title.length > EXTENDED_FIELD_MAX_LENGTHS.activity_title) {
      errs.title = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.activity_title });
    }
    const effectiveEnd = form.is_ongoing ? null : form.end_month;
    if (form.start_month && effectiveEnd && effectiveEnd < form.start_month) {
      errs.end_month = pe.errEndBeforeStart;
    }

    const candidate: ActivityAwardEntry = {
      ...form,
      title,
      organisation: org,
      role,
      end_month: effectiveEnd,
      description: desc,
      achievement: ach,
    };
    if (containsSensitiveIdData(candidate).blocked) {
      errs.description = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.activitiesTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.activitiesDesc}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addActivityBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="act-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="act-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editActivityTitle : pe.newActivityTitle}
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="act-title" className="block text-sm font-semibold text-[#102536]">
                {pe.activityTitleLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="act-title"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.activity_title}
                value={form.title}
                aria-invalid={Boolean(fieldErrors.title) || undefined}
                aria-describedby={fieldErrors.title ? 'act-title-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, title: e.target.value });
                  if (fieldErrors.title) setFieldErrors({ ...fieldErrors, title: '' });
                }}
                placeholder={pe.activityTitlePlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.title ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="act-title-err" message={fieldErrors.title} />
            </div>

            <div>
              <label htmlFor="act-cat" className="block text-sm font-semibold text-[#102536]">
                {pe.activityCategoryLabel} <span className="text-[#C24141]">*</span>
              </label>
              <select
                id="act-cat"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value as ActivityAwardEntry['category'] })
                }
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              >
                {ACTIVITY_AWARD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {ACTIVITY_AWARD_CATEGORY_LABELS[cat][locale]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="act-org" className="block text-sm font-semibold text-[#102536]">
                {pe.activityOrgLabel}
              </label>
              <input
                id="act-org"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.organisation}
                value={form.organisation}
                onChange={(e) => setForm({ ...form, organisation: e.target.value })}
                placeholder={pe.activityOrgPlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="act-role" className="block text-sm font-semibold text-[#102536]">
                {pe.activityRoleLabel}
              </label>
              <input
                id="act-role"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.activity_role}
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder={pe.activityRolePlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="act-ach" className="block text-sm font-semibold text-[#102536]">
                {pe.activityAchievementLabel}
              </label>
              <input
                id="act-ach"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.activity_achievement}
                value={form.achievement}
                onChange={(e) => setForm({ ...form, achievement: e.target.value })}
                placeholder={pe.activityAchievementPlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
            </div>

            <MonthYearPicker
              idPrefix="act-start"
              label={pe.activityStartMonthLabel}
              value={form.start_month}
              locale={locale}
              onChange={(val) => setForm({ ...form, start_month: val })}
            />

            <MonthYearPicker
              idPrefix="act-end"
              label={pe.activityEndMonthLabel}
              value={form.is_ongoing ? null : form.end_month}
              disabled={form.is_ongoing}
              locale={locale}
              error={fieldErrors.end_month}
              onChange={(val) => {
                setForm({ ...form, end_month: val });
                if (fieldErrors.end_month) setFieldErrors({ ...fieldErrors, end_month: '' });
              }}
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium text-[#102536] cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_ongoing}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm({
                  ...form,
                  is_ongoing: checked,
                  end_month: checked ? null : form.end_month,
                });
                if (checked && fieldErrors.end_month) {
                  setFieldErrors({ ...fieldErrors, end_month: '' });
                }
              }}
              className="h-5 w-5 rounded border-[#CBD5E1] text-[#0D2942]"
            />
            <span>{pe.activityOngoingLabel}</span>
          </label>

          <div>
            <label htmlFor="act-desc" className="block text-sm font-semibold text-[#102536]">
              {pe.activityDescLabel}
            </label>
            <textarea
              id="act-desc"
              rows={3}
              maxLength={EXTENDED_FIELD_MAX_LENGTHS.description}
              value={form.description}
              aria-invalid={Boolean(fieldErrors.description) || undefined}
              aria-describedby={fieldErrors.description ? 'act-desc-err' : undefined}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                if (fieldErrors.description) setFieldErrors({ ...fieldErrors, description: '' });
              }}
              placeholder={pe.activityDescPlaceholder}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base ${
                fieldErrors.description ? 'border-[#C24141]' : 'border-[#CBD5E1]'
              }`}
            />
            <InlineFieldError id="act-desc-err" message={fieldErrors.description} />
          </div>

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.activitiesEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-[#102536]">{item.title}</h4>
                  <span className="rounded-md border border-[#DFE5EB] bg-[#F5F7FA] px-2 py-0.5 text-xs font-medium text-[#0D2942]">
                    {ACTIVITY_AWARD_CATEGORY_LABELS[item.category][locale]}
                  </span>
                </div>
                {(item.organisation || item.role) && (
                  <p className="text-sm font-medium text-[#008278]">
                    {[item.role, item.organisation].filter(Boolean).join(' · ')}
                  </p>
                )}
                {(item.start_month || item.is_ongoing) && (
                  <p className="text-xs text-[#607080]">
                    {item.start_month ? formatYearMonthDisplay(item.start_month, locale) : ''}
                    {item.start_month ? ' – ' : ''}
                    {item.is_ongoing
                      ? pe.ongoingLabel
                      : item.end_month
                      ? formatYearMonthDisplay(item.end_month, locale)
                      : ''}
                  </p>
                )}
                {item.achievement && (
                  <p className="text-xs font-semibold text-[#102536]">{item.achievement}</p>
                )}
                {item.description && (
                  <p className="text-sm leading-relaxed text-[#607080]">{item.description}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, { label: pendingRemove?.title || '' })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 5. Detailed Certifications Editor (max 15)
// ---------------------------------------------------------------------------

interface DetailedCertificationsEditorProps {
  entries: DetailedCertificationEntry[];
  onChange: (next: DetailedCertificationEntry[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const CERT_FIELD_ELEMENT_IDS: Record<string, string> = {
  name: 'cert-name',
  issuer: 'cert-issuer',
  issue_month: 'cert-issue-month',
  expiry_month: 'cert-expiry-month',
  credential_id: 'cert-cred-id',
  credential_url: 'cert-cred-url',
};

export const DetailedCertificationsEditor: React.FC<DetailedCertificationsEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.detailed_certifications;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DetailedCertificationEntry | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<DetailedCertificationEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField = externalError.field || 'name';
      if (!form || form.id !== targetItem.id) {
        const cloned: DetailedCertificationEntry = { ...targetItem };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = CERT_FIELD_ELEMENT_IDS[mappedField] || 'cert-name';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('cert');
    const blank: DetailedCertificationEntry = {
      id,
      name: '',
      issuer: '',
      issue_month: '',
      expiry_month: null,
      credential_id: '',
      credential_url: '',
    };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: DetailedCertificationEntry) {
    const cloned: DetailedCertificationEntry = { ...item };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const name = form.name.trim();
    const issuer = form.issuer.trim();
    const credId = form.credential_id.trim();
    const rawUrl = form.credential_url.trim();

    if (!name) errs.name = pe.errRequiredField;
    else if (name.length > EXTENDED_FIELD_MAX_LENGTHS.cert_name) {
      errs.name = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.cert_name });
    }
    if (!issuer) errs.issuer = pe.errRequiredField;
    else if (issuer.length > EXTENDED_FIELD_MAX_LENGTHS.cert_issuer) {
      errs.issuer = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.cert_issuer });
    }
    if (!form.issue_month) {
      errs.issue_month = pe.errStartMonthRequired;
    }
    if (form.issue_month && form.expiry_month && form.expiry_month < form.issue_month) {
      errs.expiry_month = pe.errExpiryBeforeIssue;
    }
    if (credId.length > EXTENDED_FIELD_MAX_LENGTHS.cert_credential_id) {
      errs.credential_id = interpolate(pe.errMaxLength, {
        max: EXTENDED_FIELD_MAX_LENGTHS.cert_credential_id,
      });
    }
    let normalizedUrl = '';
    if (rawUrl) {
      const check = validatePortfolioUrl(rawUrl);
      if (!check.valid || check.normalized.length > EXTENDED_FIELD_MAX_LENGTHS.link_url) {
        errs.credential_url = pe.errInvalidUrl;
      } else {
        normalizedUrl = check.normalized;
      }
    }

    const candidate: DetailedCertificationEntry = {
      ...form,
      name,
      issuer,
      credential_id: credId,
      credential_url: normalizedUrl,
    };
    if (containsSensitiveIdData(candidate).blocked) {
      errs.name = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.detailedCertsTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.detailedCertsDesc}</p>
          <p className="mt-1 text-xs text-[#008278] font-medium">{pe.detailedCertsPrivacyNote}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addCertBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="cert-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="cert-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editCertTitle : pe.newCertTitle}
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cert-name" className="block text-sm font-semibold text-[#102536]">
                {pe.certNameLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="cert-name"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.cert_name}
                value={form.name}
                aria-invalid={Boolean(fieldErrors.name) || undefined}
                aria-describedby={fieldErrors.name ? 'cert-name-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  if (fieldErrors.name) setFieldErrors({ ...fieldErrors, name: '' });
                }}
                placeholder={pe.certNamePlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.name ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="cert-name-err" message={fieldErrors.name} />
            </div>

            <div>
              <label htmlFor="cert-issuer" className="block text-sm font-semibold text-[#102536]">
                {pe.certIssuerLabel} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="cert-issuer"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.cert_issuer}
                value={form.issuer}
                aria-invalid={Boolean(fieldErrors.issuer) || undefined}
                aria-describedby={fieldErrors.issuer ? 'cert-issuer-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, issuer: e.target.value });
                  if (fieldErrors.issuer) setFieldErrors({ ...fieldErrors, issuer: '' });
                }}
                placeholder={pe.certIssuerPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.issuer ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="cert-issuer-err" message={fieldErrors.issuer} />
            </div>

            <MonthYearPicker
              idPrefix="cert-issue"
              label={pe.certIssueMonthLabel}
              value={form.issue_month || null}
              required
              locale={locale}
              error={fieldErrors.issue_month}
              onChange={(val) => {
                setForm({ ...form, issue_month: val ?? '' });
                if (fieldErrors.issue_month) setFieldErrors({ ...fieldErrors, issue_month: '' });
              }}
            />

            <MonthYearPicker
              idPrefix="cert-expiry"
              label={pe.certExpiryMonthLabel}
              value={form.expiry_month}
              locale={locale}
              hint={pe.certNoExpiryHint}
              error={fieldErrors.expiry_month}
              onChange={(val) => {
                setForm({ ...form, expiry_month: val });
                if (fieldErrors.expiry_month) setFieldErrors({ ...fieldErrors, expiry_month: '' });
              }}
            />

            <div>
              <label htmlFor="cert-cred-id" className="block text-sm font-semibold text-[#102536]">
                {pe.certCredentialIdLabel}
              </label>
              <input
                id="cert-cred-id"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.cert_credential_id}
                value={form.credential_id}
                onChange={(e) => setForm({ ...form, credential_id: e.target.value })}
                placeholder={pe.certCredentialIdPlaceholder}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-base"
              />
              <InlineFieldError id="cert-cred-id-err" message={fieldErrors.credential_id} />
            </div>

            <div>
              <label htmlFor="cert-cred-url" className="block text-sm font-semibold text-[#102536]">
                {pe.certCredentialUrlLabel}
              </label>
              <input
                id="cert-cred-url"
                type="url"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.link_url}
                value={form.credential_url}
                aria-invalid={Boolean(fieldErrors.credential_url) || undefined}
                aria-describedby={fieldErrors.credential_url ? 'cert-cred-url-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, credential_url: e.target.value });
                  if (fieldErrors.credential_url) {
                    setFieldErrors({ ...fieldErrors, credential_url: '' });
                  }
                }}
                placeholder={pe.certCredentialUrlPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.credential_url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="cert-cred-url-err" message={fieldErrors.credential_url} />
            </div>
          </div>

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.certsEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <h4 className="text-sm font-bold text-[#102536]">{item.name}</h4>
                <p className="text-sm font-medium text-[#008278]">{item.issuer}</p>
                <p className="text-xs text-[#607080]">
                  {formatYearMonthDisplay(item.issue_month, locale)}
                  {item.expiry_month ? ` – ${formatYearMonthDisplay(item.expiry_month, locale)}` : ''}
                  {item.credential_id ? ` · ID: ${item.credential_id}` : ''}
                </p>
                {item.credential_url && isSafeHttpUrl(item.credential_url) && (
                  <a
                    href={item.credential_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#008278] hover:text-[#0D2942] break-all"
                  >
                    <span>{item.credential_url}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, { label: pendingRemove?.name || '' })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 6. Other Professional Links Editor (max 3)
// ---------------------------------------------------------------------------

interface OtherLinksEditorProps {
  entries: OtherProfessionalLink[];
  onChange: (next: OtherProfessionalLink[]) => void;
  locale: Locale;
  sectionError?: string;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const OTHER_LINK_FIELD_ELEMENT_IDS: Record<string, string> = {
  label: 'other-link-label',
  url: 'other-link-url',
};

export const OtherLinksEditor: React.FC<OtherLinksEditorProps> = ({
  entries,
  onChange,
  locale,
  sectionError,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.other_links;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<OtherProfessionalLink | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<OtherProfessionalLink | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField = externalError.field || 'url';
      if (!form || form.id !== targetItem.id) {
        const cloned: OtherProfessionalLink = { ...targetItem };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = OTHER_LINK_FIELD_ELEMENT_IDS[mappedField] || 'other-link-url';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, form]);

  function openNew() {
    if (entries.length >= maxEntries) return;
    const id = createStableEntryId('link');
    const blank: OtherProfessionalLink = { id, label: '', url: '' };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: OtherProfessionalLink) {
    const cloned: OtherProfessionalLink = { ...item };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setFieldErrors({});
    setExternalCardError('');
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const label = form.label.trim();
    const rawUrl = form.url.trim();

    if (!label) errs.label = pe.errRequiredField;
    else if (label.length > EXTENDED_FIELD_MAX_LENGTHS.link_label) {
      errs.label = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.link_label });
    }

    let normalizedUrl = '';
    if (!rawUrl) {
      errs.url = pe.errRequiredField;
    } else {
      const check = validatePortfolioUrl(rawUrl);
      if (!check.valid || check.normalized.length > EXTENDED_FIELD_MAX_LENGTHS.link_url) {
        errs.url = pe.errInvalidUrl;
      } else {
        normalizedUrl = check.normalized;
      }
    }

    const candidate: OtherProfessionalLink = {
      id: form.id,
      label,
      url: normalizedUrl,
    };
    if (containsSensitiveIdData(candidate).blocked) {
      errs.label = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-[#102536]">{pe.otherLinksTitle}</h3>
            <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
              {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#607080]">{pe.otherLinksDesc}</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={entries.length >= maxEntries || form !== null}
          className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{pe.addLinkBtn}</span>
        </button>
      </div>

      {entries.length >= maxEntries && (
        <p className="text-xs font-medium text-[#607080]">
          {interpolate(pe.limitReachedHint, { max: maxEntries })}
        </p>
      )}
      {(sectionError || externalCardError) && (
        <InlineFieldError id="links-section-error" message={sectionError || externalCardError} />
      )}

      {form && (
        <div
          id="other-link-entry-form"
          className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
        >
          {unfinishedNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{unfinishedNotice}</span>
            </div>
          )}
          <h4 className="text-sm font-bold text-[#0D2942]">
            {entries.some((e) => e.id === editingId) ? pe.editLinkTitle : pe.newLinkTitle}
          </h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="other-link-label" className="block text-sm font-semibold text-[#102536]">
                {pe.linkLabelField} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="other-link-label"
                type="text"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.link_label}
                value={form.label}
                aria-invalid={Boolean(fieldErrors.label) || undefined}
                aria-describedby={fieldErrors.label ? 'other-link-label-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, label: e.target.value });
                  if (fieldErrors.label) setFieldErrors({ ...fieldErrors, label: '' });
                }}
                placeholder={pe.linkLabelPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.label ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="other-link-label-err" message={fieldErrors.label} />
            </div>

            <div>
              <label htmlFor="other-link-url" className="block text-sm font-semibold text-[#102536]">
                {pe.linkUrlField} <span className="text-[#C24141]">*</span>
              </label>
              <input
                id="other-link-url"
                type="url"
                maxLength={EXTENDED_FIELD_MAX_LENGTHS.link_url}
                value={form.url}
                aria-invalid={Boolean(fieldErrors.url) || undefined}
                aria-describedby={fieldErrors.url ? 'other-link-url-err' : undefined}
                onChange={(e) => {
                  setForm({ ...form, url: e.target.value });
                  if (fieldErrors.url) setFieldErrors({ ...fieldErrors, url: '' });
                }}
                placeholder={pe.linkUrlPlaceholder}
                className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                  fieldErrors.url ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                }`}
              />
              <InlineFieldError id="other-link-url-err" message={fieldErrors.url} />
            </div>
          </div>

          <p className="text-xs text-[#607080]">{pe.structuredDraftWorkflowHint}</p>
          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
            >
              {pe.cancelEntryBtn}
            </button>
            <button
              type="button"
              onClick={commitEntry}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{pe.applyEntryBtn}</span>
            </button>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
          {pe.linksEmpty}
        </p>
      ) : (
        <div className="space-y-3">
          {entries.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-[#102536]">{item.label}</h4>
                {isSafeHttpUrl(item.url) ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={interpolate(pe.openLinkAria, { label: item.label })}
                    className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#008278] hover:text-[#0D2942] break-all"
                  >
                    <span>{item.url}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="mt-0.5 text-xs text-[#607080] break-all">{item.url}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.editBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRemove(item)}
                  disabled={form !== null}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pe.removeBtn}</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveDesc, { label: pendingRemove?.label || '' })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// 7. Private Professional References Editor (max 3 — Owner-Only Separate Save)
// ---------------------------------------------------------------------------

interface PrivateReferencesEditorProps {
  entries: ProfessionalReferenceEntry[];
  savedEntries: ProfessionalReferenceEntry[];
  loading: boolean;
  loadError: string;
  saving: boolean;
  dirty: boolean;
  saveError: string;
  saveSuccess: string;
  onRetryLoad: () => void;
  onChange: (next: ProfessionalReferenceEntry[]) => void;
  onSave: () => Promise<boolean | void>;
  onDiscard: () => void;
  onClearAlerts: () => void;
  locale: Locale;
  onDraftStateChange?: (state: StructuredDraftState) => void;
  discardSignal?: number;
  externalError?: StructuredExternalError | null;
  unfinishedNotice?: string;
}

const REF_FIELD_ELEMENT_IDS: Record<string, string> = {
  name: 'ref-name',
  position: 'ref-pos',
  organisation: 'ref-org',
  relationship: 'ref-rel',
  email: 'ref-email',
  phone: 'ref-phone',
  consent_attested: 'ref-consent',
  consent_attested_at: 'ref-consent',
};

function isMateriallyModifiedFromSaved(
  candidate: ProfessionalReferenceEntry,
  saved: ProfessionalReferenceEntry | undefined
): boolean {
  if (!saved) return true;
  return (
    candidate.name.trim() !== saved.name.trim() ||
    candidate.position.trim() !== saved.position.trim() ||
    candidate.organisation.trim() !== saved.organisation.trim() ||
    candidate.relationship.trim() !== saved.relationship.trim() ||
    candidate.email.trim().toLowerCase() !== saved.email.trim().toLowerCase() ||
    candidate.phone.trim() !== saved.phone.trim()
  );
}

export const PrivateReferencesEditor: React.FC<PrivateReferencesEditorProps> = ({
  entries,
  savedEntries,
  loading,
  loadError,
  saving,
  dirty,
  saveError,
  saveSuccess,
  onRetryLoad,
  onChange,
  onSave,
  onDiscard,
  onClearAlerts,
  locale,
  onDraftStateChange,
  discardSignal = 0,
  externalError = null,
  unfinishedNotice = '',
}) => {
  const pe = TRANSLATIONS[locale].profileEditor;
  const maxEntries = STRUCTURED_ARRAY_LIMITS.professional_references;

  // Strictly kept in React memory only (never localStorage or sessionStorage)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProfessionalReferenceEntry | null>(null);
  const [materiallyChanged, setMateriallyChanged] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [externalCardError, setExternalCardError] = useState('');
  const [pendingRemove, setPendingRemove] = useState<ProfessionalReferenceEntry | null>(null);

  const initialSnapshotRef = useRef<string>('');
  const lastDiscardSignalRef = useRef<number>(discardSignal);
  const lastExternalErrorIdRef = useRef<number>(0);

  const isDraftDirty = form !== null && stableJson(form) !== initialSnapshotRef.current;

  useEffect(() => {
    onDraftStateChange?.({ open: form !== null, dirty: isDraftDirty });
  }, [form, isDraftDirty, onDraftStateChange]);

  useEffect(() => {
    return () => {
      onDraftStateChange?.({ open: false, dirty: false });
    };
  }, [onDraftStateChange]);

  useEffect(() => {
    if (discardSignal !== lastDiscardSignalRef.current) {
      lastDiscardSignalRef.current = discardSignal;
      setEditingId(null);
      setForm(null);
      setMateriallyChanged(false);
      setFieldErrors({});
      setExternalCardError('');
    }
  }, [discardSignal]);

  useEffect(() => {
    if (!externalError || externalError.triggerId === lastExternalErrorIdRef.current) return;
    lastExternalErrorIdRef.current = externalError.triggerId;
    if (externalError.index !== null && entries[externalError.index]) {
      const targetItem = entries[externalError.index];
      const mappedField =
        externalError.field === 'consent_attested_at'
          ? 'consent_attested'
          : externalError.field || 'name';
      if (!form || form.id !== targetItem.id) {
        const cloned: ProfessionalReferenceEntry = { ...targetItem };
        initialSnapshotRef.current = stableJson(cloned);
        setEditingId(targetItem.id);
        setForm(cloned);
        const saved = savedEntries.find((s) => s.id === targetItem.id);
        setMateriallyChanged(Boolean(saved && isMateriallyModifiedFromSaved(targetItem, saved)));
      }
      setFieldErrors({ [mappedField]: externalError.message });
      setExternalCardError('');
      const elId = REF_FIELD_ELEMENT_IDS[mappedField] || 'ref-name';
      window.setTimeout(() => focusFieldById(elId), 60);
    } else {
      setExternalCardError(externalError.message);
    }
  }, [externalError, entries, savedEntries, form]);

  const relationshipSuggestions = [
    pe.refRelLecturer,
    pe.refRelAcademicSupervisor,
    pe.refRelInternshipSupervisor,
    pe.refRelPreviousEmployer,
    pe.refRelMentor,
  ];

  function openNew() {
    if (entries.length >= maxEntries) return;
    onClearAlerts();
    const id = createStableEntryId('ref');
    const blank: ProfessionalReferenceEntry = {
      id,
      name: '',
      position: '',
      organisation: '',
      relationship: '',
      email: '',
      phone: '',
      consent_attested: false,
      consent_attested_at: null,
    };
    initialSnapshotRef.current = stableJson(blank);
    setEditingId(id);
    setForm(blank);
    setMateriallyChanged(false);
    setFieldErrors({});
    setExternalCardError('');
  }

  function openEdit(item: ProfessionalReferenceEntry) {
    onClearAlerts();
    const cloned: ProfessionalReferenceEntry = { ...item };
    initialSnapshotRef.current = stableJson(cloned);
    setEditingId(item.id);
    setForm(cloned);
    const saved = savedEntries.find((s) => s.id === item.id);
    setMateriallyChanged(Boolean(saved && isMateriallyModifiedFromSaved(item, saved)));
    setFieldErrors({});
    setExternalCardError('');
  }

  function closeForm() {
    setEditingId(null);
    setForm(null);
    setMateriallyChanged(false);
    setFieldErrors({});
    setExternalCardError('');
  }

  function updateMaterialField<K extends 'name' | 'position' | 'organisation' | 'relationship' | 'email' | 'phone'>(
    key: K,
    value: string
  ) {
    if (!form) return;
    const saved = savedEntries.find((s) => s.id === form.id);
    const updated: ProfessionalReferenceEntry = { ...form, [key]: value };
    const changedFromSaved = saved ? isMateriallyModifiedFromSaved(updated, saved) : true;

    if (saved && changedFromSaved && form.consent_attested_at !== null) {
      // Material referee identity or contact changed: require fresh unchecked confirmation
      setForm({
        ...updated,
        consent_attested: false,
        consent_attested_at: null,
      });
      setMateriallyChanged(true);
    } else if (saved && !changedFromSaved && saved.consent_attested && saved.consent_attested_at) {
      // User reverted edit back to exact saved details
      setForm({
        ...updated,
        consent_attested: true,
        consent_attested_at: saved.consent_attested_at,
      });
      setMateriallyChanged(false);
    } else {
      setForm(updated);
      if (saved && changedFromSaved) setMateriallyChanged(true);
    }

    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
  }

  function commitEntry() {
    if (!form) return;
    const errs: Record<string, string> = {};
    const name = form.name.trim();
    const position = form.position.trim();
    const organisation = form.organisation.trim();
    const relationship = form.relationship.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();

    if (!name) errs.name = pe.errRequiredField;
    else if (name.length > EXTENDED_FIELD_MAX_LENGTHS.ref_name) {
      errs.name = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.ref_name });
    }
    if (!position) errs.position = pe.errRequiredField;
    else if (position.length > EXTENDED_FIELD_MAX_LENGTHS.ref_position) {
      errs.position = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.ref_position });
    }
    if (!organisation) errs.organisation = pe.errRequiredField;
    else if (organisation.length > EXTENDED_FIELD_MAX_LENGTHS.ref_organisation) {
      errs.organisation = interpolate(pe.errMaxLength, {
        max: EXTENDED_FIELD_MAX_LENGTHS.ref_organisation,
      });
    }
    if (!relationship) errs.relationship = pe.errRequiredField;
    else if (relationship.length > EXTENDED_FIELD_MAX_LENGTHS.ref_relationship) {
      errs.relationship = interpolate(pe.errMaxLength, {
        max: EXTENDED_FIELD_MAX_LENGTHS.ref_relationship,
      });
    }
    if (email && !SIMPLE_EMAIL_RE.test(email)) {
      errs.email = pe.errInvalidEmail;
    } else if (email.length > EXTENDED_FIELD_MAX_LENGTHS.ref_email) {
      errs.email = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.ref_email });
    }
    if (phone.length > EXTENDED_FIELD_MAX_LENGTHS.ref_phone) {
      errs.phone = interpolate(pe.errMaxLength, { max: EXTENDED_FIELD_MAX_LENGTHS.ref_phone });
    }
    if (form.consent_attested !== true) {
      errs.consent_attested = pe.errRefConsentRequired;
    }

    const saved = savedEntries.find((s) => s.id === form.id);
    const unchangedSaved = saved && !isMateriallyModifiedFromSaved(form, saved);
    const candidate: ProfessionalReferenceEntry = {
      id: form.id,
      name,
      position,
      organisation,
      relationship,
      email,
      phone,
      consent_attested: true,
      // Never fabricate a timestamp on the client; preserve exact saved server timestamp
      // ONLY when unchanged, otherwise send null so server generates a fresh timestamp.
      consent_attested_at: unchangedSaved ? saved.consent_attested_at : null,
    };

    if (containsSensitiveIdData(candidate).blocked) {
      errs.name = pe.errSensitiveIdBlocked;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    const exists = entries.some((e) => e.id === candidate.id);
    onChange(
      exists ? entries.map((e) => (e.id === candidate.id ? candidate : e)) : [...entries, candidate]
    );
    closeForm();
  }

  return (
    <div className="space-y-5">
      {/* Strict Privacy & Consent Safeguard Notice */}
      <div className="rounded-2xl border border-[#0D2942]/20 bg-[#0D2942] p-5 text-white space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#FFBF24]">
            <Lock className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white">{pe.referencesPrivateBannerTitle}</h2>
              <span className="rounded-md bg-[#FFBF24]/20 px-2 py-0.5 text-xs font-semibold text-[#FFBF24]">
                {pe.privateOwnerBadge}
              </span>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
              {pe.referencesPrivateBannerBody}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-white/8 p-3.5 flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#5CE1D6]" aria-hidden="true" />
          <div className="text-xs leading-relaxed text-slate-100">
            <p className="font-bold text-white">{pe.referencesConsentNoticeTitle}</p>
            <p className="mt-1">{pe.referencesConsentNoticeBody}</p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-6 text-sm text-[#607080]">
          <Loader2 className="h-5 w-5 animate-spin text-[#008278]" aria-hidden="true" />
          <span>{pe.loadingReferences}</span>
        </div>
      ) : loadError ? (
        <div className="space-y-3">
          <ErrorAlert message={loadError} locale={locale} />
          <button
            type="button"
            onClick={onRetryLoad}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{pe.retryLoadBtn}</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DFE5EB] bg-white p-4 sm:p-6 space-y-4">
          {saveError && (
            <div className="space-y-2">
              <ErrorAlert message={saveError} locale={locale} onDismiss={onClearAlerts} />
            </div>
          )}
          {saveSuccess && (
            <SuccessBanner message={saveSuccess} locale={locale} onDismiss={onClearAlerts} />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[#102536]">{pe.secReferencesTitle}</h3>
                <span className="rounded-md bg-[#F5F7FA] px-2 py-0.5 font-mono text-xs font-medium text-[#607080]">
                  {interpolate(pe.entriesCount, { count: entries.length, max: maxEntries })}
                </span>
                {dirty && (
                  <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    {pe.unsavedBadge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-[#607080]">{pe.secReferencesDesc}</p>
            </div>
            <button
              type="button"
              onClick={openNew}
              disabled={entries.length >= maxEntries || form !== null}
              className="inline-flex min-h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{pe.addReferenceBtn}</span>
            </button>
          </div>

          {entries.length >= maxEntries && (
            <p className="text-xs font-medium text-[#607080]">
              {interpolate(pe.limitReachedHint, { max: maxEntries })}
            </p>
          )}

          {externalCardError && (
            <InlineFieldError id="ref-section-error" message={externalCardError} />
          )}

          {form && (
            <div
              id="ref-entry-form"
              className="rounded-xl border border-[#008278]/40 bg-[#F8FAFC] p-4 space-y-4"
            >
              {unfinishedNotice && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>{unfinishedNotice}</span>
                </div>
              )}
              <h4 className="text-sm font-bold text-[#0D2942]">
                {entries.some((e) => e.id === editingId) ? pe.editReferenceTitle : pe.newReferenceTitle}
              </h4>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ref-name" className="block text-sm font-semibold text-[#102536]">
                    {pe.refNameLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="ref-name"
                    type="text"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_name}
                    value={form.name}
                    aria-invalid={Boolean(fieldErrors.name) || undefined}
                    aria-describedby={fieldErrors.name ? 'ref-name-err' : undefined}
                    onChange={(e) => updateMaterialField('name', e.target.value)}
                    placeholder={pe.refNamePlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.name ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-name-err" message={fieldErrors.name} />
                </div>

                <div>
                  <label htmlFor="ref-pos" className="block text-sm font-semibold text-[#102536]">
                    {pe.refPositionLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="ref-pos"
                    type="text"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_position}
                    value={form.position}
                    aria-invalid={Boolean(fieldErrors.position) || undefined}
                    aria-describedby={fieldErrors.position ? 'ref-pos-err' : undefined}
                    onChange={(e) => updateMaterialField('position', e.target.value)}
                    placeholder={pe.refPositionPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.position ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-pos-err" message={fieldErrors.position} />
                </div>

                <div>
                  <label htmlFor="ref-org" className="block text-sm font-semibold text-[#102536]">
                    {pe.refOrgLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="ref-org"
                    type="text"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_organisation}
                    value={form.organisation}
                    aria-invalid={Boolean(fieldErrors.organisation) || undefined}
                    aria-describedby={fieldErrors.organisation ? 'ref-org-err' : undefined}
                    onChange={(e) => updateMaterialField('organisation', e.target.value)}
                    placeholder={pe.refOrgPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.organisation ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-org-err" message={fieldErrors.organisation} />
                </div>

                <div>
                  <label htmlFor="ref-rel" className="block text-sm font-semibold text-[#102536]">
                    {pe.refRelationshipLabel} <span className="text-[#C24141]">*</span>
                  </label>
                  <input
                    id="ref-rel"
                    type="text"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_relationship}
                    value={form.relationship}
                    aria-invalid={Boolean(fieldErrors.relationship) || undefined}
                    aria-describedby={fieldErrors.relationship ? 'ref-rel-err' : undefined}
                    onChange={(e) => updateMaterialField('relationship', e.target.value)}
                    placeholder={pe.refRelationshipPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.relationship ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-rel-err" message={fieldErrors.relationship} />
                </div>

                <div className="sm:col-span-2">
                  <span className="text-xs font-medium text-[#607080]">
                    {pe.refRelationshipSuggestionsLabel}
                  </span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {relationshipSuggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => updateMaterialField('relationship', s)}
                        className="min-h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#102536] hover:border-[#008278] hover:text-[#008278] cursor-pointer"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="ref-email" className="block text-sm font-semibold text-[#102536]">
                    {pe.refEmailLabel}
                  </label>
                  <input
                    id="ref-email"
                    type="email"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_email}
                    value={form.email}
                    aria-invalid={Boolean(fieldErrors.email) || undefined}
                    aria-describedby={fieldErrors.email ? 'ref-email-err' : undefined}
                    onChange={(e) => updateMaterialField('email', e.target.value)}
                    placeholder={pe.refEmailPlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.email ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-email-err" message={fieldErrors.email} />
                </div>

                <div>
                  <label htmlFor="ref-phone" className="block text-sm font-semibold text-[#102536]">
                    {pe.refPhoneLabel}
                  </label>
                  <input
                    id="ref-phone"
                    type="tel"
                    maxLength={EXTENDED_FIELD_MAX_LENGTHS.ref_phone}
                    value={form.phone}
                    aria-invalid={Boolean(fieldErrors.phone) || undefined}
                    aria-describedby={fieldErrors.phone ? 'ref-phone-err' : undefined}
                    onChange={(e) => updateMaterialField('phone', e.target.value)}
                    placeholder={pe.refPhonePlaceholder}
                    className={`mt-1.5 min-h-11 w-full rounded-lg border bg-white px-3.5 py-2 text-base ${
                      fieldErrors.phone ? 'border-[#C24141]' : 'border-[#CBD5E1]'
                    }`}
                  />
                  <InlineFieldError id="ref-phone-err" message={fieldErrors.phone} />
                </div>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  fieldErrors.consent_attested
                    ? 'border-[#C24141] bg-red-50/40'
                    : 'border-[#CBD5E1] bg-white'
                }`}
              >
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    id="ref-consent"
                    type="checkbox"
                    checked={form.consent_attested === true}
                    aria-invalid={Boolean(fieldErrors.consent_attested) || undefined}
                    aria-describedby={fieldErrors.consent_attested ? 'ref-consent-err' : undefined}
                    onChange={(e) => {
                      setForm({ ...form, consent_attested: e.target.checked });
                      if (fieldErrors.consent_attested) {
                        setFieldErrors({ ...fieldErrors, consent_attested: '' });
                      }
                    }}
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] text-[#0D2942]"
                  />
                  <span className="text-sm font-semibold leading-snug text-[#102536]">
                    {pe.refConsentCheckboxLabel} <span className="text-[#C24141]">*</span>
                  </span>
                </label>
                {materiallyChanged && !form.consent_attested && (
                  <p className="mt-2 pl-8 text-xs font-medium text-amber-800">
                    {pe.refConsentReconfirmNote}
                  </p>
                )}
                <div className="pl-8">
                  <InlineFieldError id="ref-consent-err" message={fieldErrors.consent_attested} />
                </div>
              </div>

              <p className="text-xs text-[#607080]">{pe.structuredRefDraftWorkflowHint}</p>
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeForm}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
                >
                  {pe.cancelEntryBtn}
                </button>
                <button
                  type="button"
                  onClick={commitEntry}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{pe.applyEntryBtn}</span>
                </button>
              </div>
            </div>
          )}

          {entries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-sm text-[#607080]">
              {pe.referencesEmpty}
            </p>
          ) : (
            <div className="space-y-3">
              {entries.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-[#DFE5EB] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <h4 className="text-sm font-bold text-[#102536]">{item.name}</h4>
                    <p className="text-sm font-medium text-[#008278]">
                      {item.position} · {item.organisation}
                    </p>
                    <p className="text-xs text-[#607080]">
                      {item.relationship}
                      {item.email ? ` · ${item.email}` : ''}
                      {item.phone ? ` · ${item.phone}` : ''}
                    </p>
                    <p className="text-xs font-medium text-[#008278]">
                      {item.consent_attested_at
                        ? interpolate(pe.refConsentRecordedLabel, {
                            date: formatLocalizedDate(item.consent_attested_at, locale),
                          })
                        : pe.refConsentPendingServer}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      disabled={form !== null}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{pe.editBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingRemove(item)}
                      disabled={form !== null}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-[#C24141] hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{pe.removeBtn}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Dedicated Owner-Only Private References Save Bar */}
          <div className="flex flex-col gap-2.5 border-t border-[#DFE5EB] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={saving || (!dirty && form === null)}
                onClick={() => void onSave()}
                className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>{saving ? pe.savingReferencesBtn : pe.saveReferencesBtn}</span>
              </button>
              {(dirty || form !== null) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    closeForm();
                    onDiscard();
                  }}
                  className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-50 cursor-pointer"
                >
                  {pe.cancelReferencesBtn}
                </button>
              )}
            </div>
            {saveError && !saving && (
              <button
                type="button"
                onClick={() => void onSave()}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#C24141] bg-white px-4 py-2 text-sm font-semibold text-[#C24141] hover:bg-red-50 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{pe.retrySaveBtn}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <ConfirmRemoveDialog
        open={pendingRemove !== null}
        title={pe.confirmRemoveTitle}
        description={interpolate(pe.confirmRemoveRefDesc, { label: pendingRemove?.name || '' })}
        confirmLabel={pe.confirmRemoveAction}
        cancelLabel={pe.confirmCancelAction}
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) onChange(entries.filter((e) => e.id !== pendingRemove.id));
          setPendingRemove(null);
        }}
      />
    </div>
  );
};
