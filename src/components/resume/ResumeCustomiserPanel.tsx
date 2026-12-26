import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  Undo2,
} from 'lucide-react';
import {
  RESUME_COLOR_THEMES,
  RESUME_FONT_PRESETS,
  RESUME_LANGUAGES,
  RESUME_LAYOUTS,
  RESUME_PAGE_SIZES,
  RESUME_REFERENCE_DISPLAY_MODES,
  RESUME_SPACING_PRESETS,
  type ResumeColorTheme,
  type ResumeFontPreset,
  type ResumeLanguage,
  type ResumeLayout,
  type ResumePageSize,
  type ResumePreferences,
  type ResumeReferenceDisplayMode,
  type ResumeSectionId,
  type ResumeSpacingPreset,
} from '../../shared/profileContracts';
import {
  RESUME_COLOR_THEME_TOKENS,
  type EffectiveResumePreferencesResult,
} from '../../shared/resumeTemplateDefaults';
import { hasResumeSectionContent, type SafeResumeDocumentData } from '../../shared/resumeBuilder';
import { TRANSLATIONS, type Locale } from '../../shared/i18n';
import { useModalFocusTrap } from '../../lib/useModalFocusTrap';

export type ResumeSaveState = 'idle' | 'saving' | 'saved' | 'error' | 'conflict';
export type ResumePrefLoadState =
  | 'loading'
  | 'default'
  | 'saved'
  | 'future_version'
  | 'recovered'
  | 'error';
export type ResumeRefLoadState = 'idle' | 'loading' | 'ready' | 'error';

interface ResumeCustomiserPanelProps {
  locale: Locale;
  effectiveResult: EffectiveResumePreferencesResult;
  docData: SafeResumeDocumentData;
  isDirty: boolean;
  prefLoadState: ResumePrefLoadState;
  saveState: ResumeSaveState;
  saveError: string;
  saveErrorField?: string;
  newerEditsNotice: boolean;
  conflictRefreshing?: boolean;
  conflictResolvedNotice?: boolean;
  refSessionConfirmed: boolean;
  refLoadState: ResumeRefLoadState;
  refLoadError: string;
  printableRefCount: number;
  excludedRefCount: number;
  onUpdateDraft: (updater: (prev: ResumePreferences) => ResumePreferences) => void;
  onSelectReferenceMode: (mode: ResumeReferenceDisplayMode) => void;
  onOpenRefConfirmModal: () => void;
  onRetryReferences: () => void;
  onResetSectionOrder: () => void;
  onRequestResetDefaults: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onRetryLoadPrefs: () => void;
  onConflictRefreshKeepDraft: () => void;
  onConflictLoadLatest: () => void;
}

export function ResumeCustomiserPanel({
  locale,
  effectiveResult,
  docData,
  isDirty,
  prefLoadState,
  saveState,
  saveError,
  saveErrorField,
  newerEditsNotice,
  conflictRefreshing = false,
  conflictResolvedNotice = false,
  refSessionConfirmed,
  refLoadState,
  refLoadError,
  printableRefCount,
  excludedRefCount,
  onUpdateDraft,
  onSelectReferenceMode,
  onOpenRefConfirmModal,
  onRetryReferences,
  onResetSectionOrder,
  onRequestResetDefaults,
  onSave,
  onDiscard,
  onRetryLoadPrefs,
  onConflictRefreshKeepDraft,
  onConflictLoadLatest,
}: ResumeCustomiserPanelProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const { effective, atsRestricted } = effectiveResult;

  const [openDesign, setOpenDesign] = useState(true);
  const [openContent, setOpenContent] = useState(true);
  const [openRefsBranding, setOpenRefsBranding] = useState(true);

  const isPrefLoading = prefLoadState === 'loading';
  const isPrefLoadError = prefLoadState === 'error';
  const isFutureReadOnly = prefLoadState === 'future_version';
  const isEditingLocked = isPrefLoading || isPrefLoadError || isFutureReadOnly;
  const isSaving = saveState === 'saving';
  const isConflict = saveState === 'conflict';
  const canSave = !isEditingLocked && !isSaving && !isConflict && !conflictRefreshing;

  const statusBadge = (() => {
    if (isPrefLoading) {
      return { text: rb.statusLoading, cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' };
    }
    if (isPrefLoadError) {
      return { text: rb.statusLoadError, cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' };
    }
    if (isFutureReadOnly) {
      return {
        text: rb.statusFutureVersion,
        cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
      };
    }
    if (isSaving) {
      return { text: rb.statusSaving, cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' };
    }
    if (isConflict) {
      return { text: rb.statusConflict, cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' };
    }
    if (saveState === 'error') {
      return { text: rb.statusSaveFailed, cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' };
    }
    if (isDirty) {
      return { text: rb.statusUnsaved, cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' };
    }
    if (prefLoadState === 'recovered') {
      return { text: rb.statusRecovered, cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' };
    }
    if (prefLoadState === 'saved' || saveState === 'saved') {
      return { text: rb.statusSaved, cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]' };
    }
    return { text: rb.statusDefault, cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' };
  })();

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= effective.section_order.length) return;
    onUpdateDraft((prev) => {
      const nextOrder = [...prev.section_order];
      const [moved] = nextOrder.splice(index, 1);
      nextOrder.splice(targetIdx, 0, moved);
      return { ...prev, section_order: nextOrder };
    });
  };

  const handleToggleSection = (section: ResumeSectionId) => {
    onUpdateDraft((prev) => ({
      ...prev,
      section_visibility: {
        ...prev.section_visibility,
        [section]: !prev.section_visibility[section],
      },
    }));
  };

  return (
    <aside
      aria-label={rb.customiserHeading}
      data-resume-customiser="true"
      className="no-print space-y-4 min-w-0"
    >
      {/* Persistence Action Card */}
      <section className="rounded-2xl border border-[#DFE5EB] bg-white p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#0D2942]">{rb.customiserHeading}</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#607080]">
              {rb.customiserSubtitle}
            </p>
          </div>
          <span
            role="status"
            aria-live="polite"
            data-pref-status={
              isPrefLoading
                ? 'loading'
                : isPrefLoadError
                ? 'load_error'
                : isFutureReadOnly
                ? 'future_version'
                : isSaving
                ? 'saving'
                : isConflict
                ? 'conflict'
                : saveState === 'error'
                ? 'error'
                : isDirty
                ? 'unsaved'
                : prefLoadState
            }
            className={`inline-flex items-center rounded-md border px-2.5 py-1 text-[11px] font-semibold shrink-0 ${statusBadge.cls}`}
          >
            {statusBadge.text}
          </span>
        </div>

        {/* Initial Preference Loading Notice (UX-5E-001) */}
        {isPrefLoading && (
          <div
            role="status"
            aria-live="polite"
            data-pref-loading-banner="true"
            className="flex items-start gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#475569]"
          >
            <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-[#008278] shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{rb.loadingPrefsNotice}</span>
          </div>
        )}

        {/* Future-Version Read-Only Compatibility Notice */}
        {isFutureReadOnly && (
          <div
            role="alert"
            data-pref-future-version-banner="true"
            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-1"
          >
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.futureVersionTitle}</span>
            </p>
            <p className="leading-relaxed">{rb.futureVersionBody}</p>
          </div>
        )}

        {/* Preference Load Error — Temporary Fallback Defaults, Saving Paused (DATA-5E-001) */}
        {isPrefLoadError && (
          <div
            role="alert"
            data-pref-load-error-banner="true"
            className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] space-y-2"
          >
            <p className="font-bold flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.prefsLoadErrorTitle}</span>
            </p>
            <p className="leading-relaxed">{rb.prefsLoadErrorBody}</p>
            <button
              type="button"
              data-action="retry-load-resume-preferences"
              onClick={onRetryLoadPrefs}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#0D2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{rb.retryLoadPrefsBtn}</span>
            </button>
          </div>
        )}

        {/* Concurrent Update Conflict Recovery Banner (DATA-5E-002) */}
        {isConflict && (
          <div
            role="alert"
            data-pref-conflict-banner="true"
            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-2.5"
          >
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{rb.prefsConflictTitle}</span>
            </p>
            <p className="leading-relaxed">{rb.prefsConflictBody}</p>
            <div className="flex flex-col gap-2 pt-0.5">
              <button
                type="button"
                data-action="conflict-refresh-keep-draft"
                disabled={conflictRefreshing}
                onClick={onConflictRefreshKeepDraft}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#0D2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
              >
                {conflictRefreshing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {conflictRefreshing ? rb.conflictRefreshingBtn : rb.conflictRefreshKeepDraftBtn}
                </span>
              </button>
              <button
                type="button"
                data-action="conflict-load-latest"
                disabled={conflictRefreshing}
                onClick={onConflictLoadLatest}
                className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#102536] hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer"
              >
                <span>{rb.conflictLoadLatestBtn}</span>
              </button>
            </div>
          </div>
        )}

        {/* Conflict Reloaded with Draft Kept Notice */}
        {conflictResolvedNotice && !isConflict && (
          <div
            role="status"
            data-pref-conflict-resolved-notice="true"
            className="rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-3 text-xs text-[#0D2942] leading-relaxed"
          >
            {rb.conflictResolvedKeepDraftNotice}
          </div>
        )}

        {/* Recovered Defaults Notice */}
        {prefLoadState === 'recovered' && (
          <div
            role="status"
            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] leading-relaxed"
          >
            {rb.recoveredDefaultsNotice}
          </div>
        )}

        {/* Newer Edits Preserved Notice */}
        {newerEditsNotice && (
          <div
            role="status"
            className="rounded-xl border border-[#BEECE8] bg-[#E6F7F5] p-3 text-xs text-[#0D2942] leading-relaxed"
          >
            {rb.newerEditsPreservedNotice}
          </div>
        )}

        {/* Save Failure Error with Retry */}
        {saveState === 'error' && saveError && (
          <div
            role="alert"
            data-pref-save-error-field={saveErrorField || undefined}
            className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] space-y-2"
          >
            <p className="flex items-start gap-1.5 leading-relaxed">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{saveError}</span>
            </p>
            <button
              type="button"
              onClick={onSave}
              disabled={!canSave}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#991B1B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{rb.retrySaveBtn}</span>
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-action="save-resume-preferences"
            onClick={onSave}
            disabled={!canSave || (!isDirty && prefLoadState === 'saved')}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#008278] px-4 py-2 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isSaving ? rb.savingPreferencesBtn : rb.savePreferencesBtn}</span>
          </button>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-action="discard-resume-preferences"
              onClick={onDiscard}
              disabled={!isDirty || isSaving || isEditingLocked || conflictRefreshing}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.discardChangesBtn}</span>
            </button>

            <button
              type="button"
              data-action="reset-template-defaults"
              onClick={onRequestResetDefaults}
              disabled={isSaving || isEditingLocked || conflictRefreshing}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.resetDefaultsBtn}</span>
            </button>
          </div>
        </div>

        {/* ATS-Friendly Notice */}
        {atsRestricted && (
          <div
            data-ats-notice="true"
            className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-xs text-[#334155] space-y-1"
          >
            <p className="font-bold text-[#0D2942] flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#475569]" aria-hidden="true" />
              <span>{rb.atsBannerTitle}</span>
            </p>
            <p className="leading-relaxed">{rb.atsBannerBody}</p>
          </div>
        )}
      </section>

      {/* GROUP 1: DESIGN SETTINGS */}
      <section className="rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenDesign((v) => !v)}
          aria-expanded={openDesign}
          className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold text-[#0D2942] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <span>{rb.groupDesignTitle}</span>
          {openDesign ? (
            <ChevronUp className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          )}
        </button>

        {openDesign && (
          <div className="border-t border-[#EEF2F6] p-4 space-y-5">
            {/* Colour Theme (6 palettes) */}
            <fieldset disabled={isEditingLocked || atsRestricted} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  {rb.colorThemeLabel}
                </legend>
                {atsRestricted && (
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {rb.atsLockedShort}
                  </span>
                )}
              </div>
              <div
                role="radiogroup"
                aria-label={rb.colorThemeAria}
                className="grid grid-cols-2 gap-2"
              >
                {RESUME_COLOR_THEMES.map((themeId: ResumeColorTheme) => {
                  const tokens = RESUME_COLOR_THEME_TOKENS[themeId];
                  const copy = rb.colorThemes[themeId];
                  const selected = effective.color_theme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked || atsRestricted}
                      data-color-theme-option={themeId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, color_theme: themeId }))
                      }
                      className={`flex min-h-11 flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white hover:border-[#008278]'
                      } disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer`}
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1" aria-hidden="true">
                          <span
                            className="h-4 w-4 rounded-sm border border-black/15"
                            style={{ backgroundColor: tokens.primary }}
                          />
                          <span
                            className="h-4 w-4 rounded-sm border border-black/15"
                            style={{ backgroundColor: tokens.accent }}
                          />
                        </span>
                        {selected && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#006B63]">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span className="sr-only">{rb.selectedBadge}</span>
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#102536] leading-tight">
                        {copy.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Font Preset (5 options) */}
            <fieldset disabled={isEditingLocked} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {rb.fontPresetLabel}
              </legend>
              <div
                role="radiogroup"
                aria-label={rb.fontPresetAria}
                className="space-y-1.5"
              >
                {RESUME_FONT_PRESETS.map((fontId: ResumeFontPreset) => {
                  const copy = rb.fontPresets[fontId];
                  const selected = effective.font_preset === fontId;
                  return (
                    <button
                      key={fontId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked}
                      data-font-preset-option={fontId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, font_preset: fontId }))
                      }
                      className={`flex min-h-11 w-full items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white hover:border-[#008278]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#102536]">
                          {copy.name}
                        </span>
                        <span className="block text-[11px] leading-snug text-[#607080]">
                          {copy.desc}
                        </span>
                      </div>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-[#006B63] mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Paper Size (A4 / Letter) */}
            <fieldset disabled={isEditingLocked} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {rb.pageSizeLabel}
              </legend>
              <div
                role="radiogroup"
                aria-label={rb.pageSizeAria}
                className="grid grid-cols-2 gap-2"
              >
                {RESUME_PAGE_SIZES.map((sizeId: ResumePageSize) => {
                  const copy = rb.pageSizes[sizeId];
                  const selected = effective.page_size === sizeId;
                  return (
                    <button
                      key={sizeId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked}
                      data-page-size-option={sizeId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, page_size: sizeId }))
                      }
                      className={`flex min-h-11 flex-col items-start rounded-xl border px-3 py-2 text-left cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white hover:border-[#008278]'
                      }`}
                    >
                      <span className="flex w-full items-center justify-between text-xs font-bold text-[#102536]">
                        <span>{copy.name}</span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-[#006B63]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-[11px] text-[#607080]">{copy.dimensions}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Layout (single_column / two_column) */}
            <fieldset disabled={isEditingLocked || atsRestricted} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  {rb.layoutLabel}
                </legend>
                {atsRestricted && (
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {rb.atsLockedShort}
                  </span>
                )}
              </div>
              <div
                role="radiogroup"
                aria-label={rb.layoutAria}
                className="grid grid-cols-2 gap-2"
              >
                {RESUME_LAYOUTS.map((layoutId: ResumeLayout) => {
                  const copy = rb.layouts[layoutId];
                  const selected = effective.layout === layoutId;
                  return (
                    <button
                      key={layoutId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked || atsRestricted}
                      data-layout-option={layoutId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, layout: layoutId }))
                      }
                      className={`flex min-h-11 flex-col items-start rounded-xl border px-3 py-2 text-left cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white hover:border-[#008278]'
                      }`}
                    >
                      <span className="flex w-full items-center justify-between text-xs font-bold text-[#102536]">
                        <span>{copy.name}</span>
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-[#006B63]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="mt-0.5 text-[11px] leading-snug text-[#607080]">
                        {copy.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Independent Resume Language (EN / BM) */}
            <fieldset disabled={isEditingLocked} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {rb.docLanguageLabel}
              </legend>
              <div
                role="radiogroup"
                aria-label={rb.docLanguageAria}
                className="grid grid-cols-2 gap-2"
              >
                {RESUME_LANGUAGES.map((langId: ResumeLanguage) => {
                  const selected = effective.language === langId;
                  const label = langId === 'bm' ? rb.docLanguageBm : rb.docLanguageEn;
                  return (
                    <button
                      key={langId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked}
                      data-doc-language-option={langId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, language: langId }))
                      }
                      className={`flex min-h-11 items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] text-[#0D2942] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white text-[#102536] hover:border-[#008278]'
                      }`}
                    >
                      <span>{label}</span>
                      {selected && (
                        <Check className="h-3.5 w-3.5 text-[#006B63]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] leading-relaxed text-[#607080]">{rb.docLanguageHint}</p>
            </fieldset>

            {/* Spacing (compact / standard / relaxed) */}
            <fieldset disabled={isEditingLocked} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {rb.spacingLabel}
              </legend>
              <div
                role="radiogroup"
                aria-label={rb.spacingAria}
                className="grid grid-cols-3 gap-1.5"
              >
                {RESUME_SPACING_PRESETS.map((spId: ResumeSpacingPreset) => {
                  const copy = rb.spacings[spId];
                  const selected = effective.spacing === spId;
                  return (
                    <button
                      key={spId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked}
                      data-spacing-option={spId}
                      onClick={() =>
                        onUpdateDraft((prev) => ({ ...prev, spacing: spId }))
                      }
                      className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] text-[#0D2942] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white text-[#102536] hover:border-[#008278]'
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{copy.name}</span>
                      {selected && (
                        <Check
                          className="mt-0.5 h-3 w-3 text-[#006B63]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#607080]">
                {rb.spacings[effective.spacing].desc}
              </p>
            </fieldset>
          </div>
        )}
      </section>

      {/* GROUP 2: SECTION VISIBILITY & ORDERING */}
      <section className="rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenContent((v) => !v)}
          aria-expanded={openContent}
          className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold text-[#0D2942] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <span>{rb.groupContentTitle}</span>
          {openContent ? (
            <ChevronUp className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          )}
        </button>

        {openContent && (
          <div className="border-t border-[#EEF2F6] p-4 space-y-3">
            <p className="text-[11px] leading-relaxed text-[#607080]">{rb.sectionsHelp}</p>

            {effective.layout === 'two_column' && (
              <div className="flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF] p-2.5 text-[11px] leading-relaxed text-[#1E3A8A]">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{rb.twoColumnOrderNote}</span>
              </div>
            )}

            <ul className="space-y-1.5" aria-label={rb.groupContentTitle}>
              {effective.section_order.map((secId, idx) => {
                const isVisible = effective.section_visibility[secId] === true;
                const hasContent = hasResumeSectionContent(
                  docData,
                  secId,
                  secId === 'references' && effective.reference_display_mode === 'hidden'
                    ? 'hidden'
                    : 'upon_request',
                  printableRefCount
                );
                const sectionName = rb.sections[secId];
                return (
                  <li
                    key={secId}
                    data-section-control={secId}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 ${
                      isVisible
                        ? 'border-[#DFE5EB] bg-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isVisible}
                        disabled={isEditingLocked}
                        aria-label={`${sectionName}: ${
                          isVisible ? rb.sectionVisibleLabel : rb.sectionHiddenLabel
                        }`}
                        data-toggle-section={secId}
                        onClick={() => handleToggleSection(secId)}
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          isVisible
                            ? 'border-[#BEECE8] bg-[#E6F7F5] text-[#006B63]'
                            : 'border-[#CBD5E1] bg-white text-[#64748B]'
                        }`}
                      >
                        {isVisible ? (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <span
                          className={`block truncate text-xs font-semibold ${
                            isVisible ? 'text-[#102536]' : 'text-[#64748B] line-through'
                          }`}
                        >
                          {sectionName}
                        </span>
                        {!hasContent && secId !== 'references' && (
                          <span className="block text-[10px] text-[#64748B]">
                            {rb.sectionEmptyTag}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isEditingLocked || idx === 0}
                        aria-label={`${rb.sectionMoveUpAria}: ${sectionName}`}
                        data-move-up-section={secId}
                        onClick={() => handleMoveSection(idx, -1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFE5EB] bg-white text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={isEditingLocked || idx === effective.section_order.length - 1}
                        aria-label={`${rb.sectionMoveDownAria}: ${sectionName}`}
                        data-move-down-section={secId}
                        onClick={() => handleMoveSection(idx, 1)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DFE5EB] bg-white text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <button
              type="button"
              data-action="reset-section-order"
              disabled={isEditingLocked}
              onClick={onResetSectionOrder}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#102536] hover:bg-[#F5F7FA] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{rb.resetOrderBtn}</span>
            </button>
          </div>
        )}
      </section>

      {/* GROUP 3: REFERENCES, OPTIONAL BRANDING & DEFERRED PHOTO */}
      <section className="rounded-2xl border border-[#DFE5EB] bg-white shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenRefsBranding((v) => !v)}
          aria-expanded={openRefsBranding}
          className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-bold text-[#0D2942] hover:bg-[#F8FAFC] cursor-pointer"
        >
          <span>{rb.groupReferencesBrandingTitle}</span>
          {openRefsBranding ? (
            <ChevronUp className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[#607080] shrink-0" aria-hidden="true" />
          )}
        </button>

        {openRefsBranding && (
          <div className="border-t border-[#EEF2F6] p-4 space-y-5">
            {/* Reference Display Mode */}
            <fieldset disabled={isEditingLocked} className="space-y-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {rb.referenceModeLabel}
              </legend>
              <div
                role="radiogroup"
                aria-label={rb.referenceModeAria}
                className="space-y-1.5"
              >
                {RESUME_REFERENCE_DISPLAY_MODES.map((modeId: ResumeReferenceDisplayMode) => {
                  const copy = rb.referenceModes[modeId];
                  const selected = effective.reference_display_mode === modeId;
                  return (
                    <button
                      key={modeId}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isEditingLocked}
                      data-reference-mode-option={modeId}
                      onClick={() => onSelectReferenceMode(modeId)}
                      className={`flex min-h-11 w-full items-start justify-between gap-2 rounded-xl border px-3 py-2 text-left cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
                        selected
                          ? 'border-[#0D2942] bg-[#F2FBF9] ring-1 ring-[#008278]'
                          : 'border-[#DFE5EB] bg-white hover:border-[#008278]'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-bold text-[#102536]">
                          {copy.name}
                        </span>
                        <span className="block text-[11px] leading-snug text-[#607080]">
                          {copy.desc}
                        </span>
                      </div>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-[#006B63] mt-0.5"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {!effective.section_visibility.references && (
                <p className="text-[11px] text-[#64748B]">{rb.refSectionHiddenNote}</p>
              )}

              {/* Saved/Selected show_details awaiting current-session confirmation */}
              {effective.reference_display_mode === 'show_details' &&
                effective.section_visibility.references &&
                !refSessionConfirmed && (
                  <div
                    role="status"
                    data-ref-confirm-banner="true"
                    className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-2"
                  >
                    <p className="font-bold flex items-center gap-1.5">
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{rb.refSessionConfirmRequiredTitle}</span>
                    </p>
                    <p className="leading-relaxed">{rb.refSessionConfirmRequiredBody}</p>
                    <button
                      type="button"
                      data-action="open-ref-confirm-modal"
                      disabled={isEditingLocked}
                      onClick={onOpenRefConfirmModal}
                      className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#0D2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {rb.refConfirmNowBtn}
                    </button>
                  </div>
                )}

              {/* Loading references */}
              {effective.reference_display_mode === 'show_details' &&
                effective.section_visibility.references &&
                refSessionConfirmed &&
                refLoadState === 'loading' && (
                  <div
                    role="status"
                    className="flex items-center gap-2 rounded-xl border border-[#DFE5EB] bg-[#F8FAFC] p-3 text-xs text-[#475569]"
                  >
                    <Loader2 className="h-4 w-4 animate-spin text-[#008278] shrink-0" />
                    <span>{rb.refLoadingText}</span>
                  </div>
                )}

              {/* Reference fetch error */}
              {effective.reference_display_mode === 'show_details' &&
                effective.section_visibility.references &&
                refSessionConfirmed &&
                refLoadState === 'error' && (
                  <div
                    role="alert"
                    data-ref-error-banner="true"
                    className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] space-y-2"
                  >
                    <p className="font-bold">{rb.refErrorTitle}</p>
                    <p className="leading-relaxed">{rb.refErrorBody}</p>
                    {refLoadError && <p className="text-[11px] opacity-90">{refLoadError}</p>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={isEditingLocked}
                        onClick={onRetryReferences}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0D2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{rb.refRetryBtn}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isEditingLocked}
                        onClick={() => onSelectReferenceMode('upon_request')}
                        className="inline-flex min-h-9 items-center rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#102536] hover:bg-[#F8FAFC] disabled:opacity-50 cursor-pointer"
                      >
                        {rb.refSwitchUponRequestBtn}
                      </button>
                    </div>
                  </div>
                )}

              {/* Confirmed & loaded, but 0 eligible references */}
              {effective.reference_display_mode === 'show_details' &&
                effective.section_visibility.references &&
                refSessionConfirmed &&
                refLoadState === 'ready' &&
                printableRefCount === 0 && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-1"
                  >
                    <p className="font-bold">{rb.refNoEligibleTitle}</p>
                    <p className="leading-relaxed">{rb.refNoEligibleBody}</p>
                  </div>
                )}

              {/* Some references excluded for missing consent/fields */}
              {effective.reference_display_mode === 'show_details' &&
                effective.section_visibility.references &&
                refSessionConfirmed &&
                refLoadState === 'ready' &&
                excludedRefCount > 0 && (
                  <p role="status" className="text-[11px] leading-relaxed text-[#92400E]">
                    {rb.refPartialExcludedNotice}
                  </p>
                )}
            </fieldset>

            {/* Optional SaHARA Branding */}
            <div className="space-y-1.5 border-t border-[#EEF2F6] pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  {rb.brandingLabel}
                </span>
                {atsRestricted && (
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {rb.atsLockedShort}
                  </span>
                )}
              </div>
              <label
                className={`flex min-h-11 items-start gap-2.5 rounded-xl border p-2.5 ${
                  isEditingLocked || atsRestricted
                    ? 'border-[#E2E8F0] bg-[#F8FAFC] opacity-60 cursor-not-allowed'
                    : 'border-[#DFE5EB] bg-white cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  data-toggle-branding="true"
                  disabled={isEditingLocked || atsRestricted}
                  checked={effective.show_sahara_branding}
                  onChange={(e) =>
                    onUpdateDraft((prev) => ({
                      ...prev,
                      show_sahara_branding: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] text-[#008278]"
                />
                <span className="text-xs font-medium leading-snug text-[#102536]">
                  {rb.brandingToggleLabel}
                </span>
              </label>
              <p className="text-[11px] text-[#607080]">{rb.brandingHint}</p>
            </div>

            {/* Deferred Step 5F Photo Control */}
            <div className="space-y-1.5 border-t border-[#EEF2F6] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  {rb.photoLabel}
                </span>
                <span className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                  {rb.photoDeferredBadge}
                </span>
              </div>
              <label className="flex min-h-11 items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 opacity-65 cursor-not-allowed">
                <input
                  type="checkbox"
                  disabled
                  checked={false}
                  readOnly
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1]"
                />
                <span className="text-xs leading-snug text-[#475569]">
                  {rb.photoDeferredBody}
                </span>
              </label>
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}

/* ============================================================================
 * Accessible Current-Session Private Reference Disclosure Confirmation Modal
 * ============================================================================ */
export function ReferenceDisclosureModal({
  open,
  locale,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  locale: Locale;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useModalFocusTrap({
    open,
    dialogRef,
    initialFocusRef: cancelBtnRef,
    onDismiss: onCancel,
  });

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[65] flex items-center justify-center bg-[#0D2942]/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ref-disclosure-modal-title"
        aria-describedby="ref-disclosure-modal-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-xl space-y-4 outline-none"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="ref-disclosure-modal-title" className="text-base font-bold text-[#0D2942]">
              {rb.refModalTitle}
            </h2>
            <p
              id="ref-disclosure-modal-desc"
              className="mt-1.5 text-sm leading-relaxed text-[#475569]"
            >
              {rb.refModalIntro}
            </p>
          </div>
        </div>

        <ul className="list-disc pl-5 space-y-1.5 text-xs leading-relaxed text-[#334155]">
          {rb.refModalPoints.map((point, idx) => (
            <li key={idx}>{point}</li>
          ))}
        </ul>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            {rb.refModalCancelBtn}
          </button>
          <button
            type="button"
            data-action="confirm-ref-disclosure"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] cursor-pointer"
          >
            {rb.refModalConfirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * Accessible Reset-to-Template-Defaults Confirmation Modal
 * ============================================================================ */
export function ResetTemplateDefaultsModal({
  open,
  locale,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  locale: Locale;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useModalFocusTrap({
    open,
    dialogRef,
    initialFocusRef: cancelBtnRef,
    onDismiss: onCancel,
  });

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[65] flex items-center justify-center bg-[#0D2942]/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={onCancel}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="reset-defaults-modal-title"
        aria-describedby="reset-defaults-modal-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#DFE5EB] bg-white p-6 shadow-xl space-y-4 outline-none"
      >
        <div className="flex items-start gap-3">
          <RotateCcw className="mt-0.5 h-5 w-5 shrink-0 text-[#0D2942]" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="reset-defaults-modal-title" className="text-base font-bold text-[#0D2942]">
              {rb.resetModalTitle}
            </h2>
            <p
              id="reset-defaults-modal-desc"
              className="mt-1.5 text-sm leading-relaxed text-[#475569]"
            >
              {rb.resetModalBody}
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
            {rb.resetModalCancelBtn}
          </button>
          <button
            type="button"
            data-action="confirm-reset-defaults"
            onClick={onConfirm}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] cursor-pointer"
          >
            {rb.resetModalConfirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
