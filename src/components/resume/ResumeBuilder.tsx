import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../../lib/apiClient';
import type { GraduateProfile } from '../../shared/types';
import type {
  ExtendedGraduateProfileFields,
  ResumeTemplateId,
} from '../../shared/profileContracts';
import { buildSafeResumeDocumentData } from '../../shared/resumeBuilder';
import { localizeErrorMessage, TRANSLATIONS, type Locale } from '../../shared/i18n';
import { ResumeTemplateSelector } from './ResumeTemplateSelector';
import { ResumePreview } from './ResumePreview';

interface ResumeBuilderProps {
  profile: GraduateProfile;
  locale: Locale;
  selectedTemplate: ResumeTemplateId;
  onSelectTemplate: (id: ResumeTemplateId) => void;
  onEditProfile: () => void;
  profileSaveVersion: number;
  sessionResetKey: string;
}

type ExtendedLoadStatus = 'loading' | 'ready' | 'error';

const EXPECTED_EXTENDED_KEYS = [
  'headline',
  'academic_stage',
  'opportunity_preference',
  'expected_graduation_month',
  'current_location',
  'cgpa',
  'cgpa_scale',
  'linkedin_url',
  'github_url',
  'other_links',
  'additional_education',
  'work_experiences',
  'projects',
  'activities_awards',
  'detailed_certifications',
] as const;

function isValidExtendedPayload(value: unknown): value is ExtendedGraduateProfileFields {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  // Accept empty extended records for legacy-only profiles as long as at least one
  // known extended schema key is present (reject unrelated/malformed envelopes like `{ foo: 1 }` or `{}`).
  return EXPECTED_EXTENDED_KEYS.some((key) => key in record);
}

export function ResumeBuilder({
  profile,
  locale,
  selectedTemplate,
  onSelectTemplate,
  onEditProfile,
  profileSaveVersion,
  sessionResetKey,
}: ResumeBuilderProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;

  const [extStatus, setExtStatus] = useState<ExtendedLoadStatus>('loading');
  const [extendedFields, setExtendedFields] =
    useState<ExtendedGraduateProfileFields | null>(null);
  const [extErrorMsg, setExtErrorMsg] = useState('');
  const [showPartialFallback, setShowPartialFallback] = useState(false);

  const fetchGenRef = useRef(0);
  const activeSessionRef = useRef(`${profile.id}::${sessionResetKey}`);
  activeSessionRef.current = `${profile.id}::${sessionResetKey}`;

  const loadExtendedProfile = useCallback(async () => {
    const gen = ++fetchGenRef.current;
    const expectedSession = `${profile.id}::${sessionResetKey}`;
    setExtStatus('loading');
    setExtendedFields(null);
    setExtErrorMsg('');
    setShowPartialFallback(false);

    try {
      // Strictly fetch core-extended profile only — NEVER fetch /references or private profile in Step 5D
      const response = await api.getGraduateExtended(profile.id);
      if (fetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      if (!isValidExtendedPayload(response)) {
        throw new ApiError('Invalid extended profile response from server.', 502);
      }
      setExtendedFields(response);
      setExtStatus('ready');
    } catch (err) {
      if (fetchGenRef.current !== gen || activeSessionRef.current !== expectedSession) return;
      setExtendedFields(null);
      setExtStatus('error');
      setExtErrorMsg(
        err instanceof ApiError
          ? localizeErrorMessage(err.message, locale)
          : rb.extendedErrorBody
      );
    }
  }, [profile.id, sessionResetKey, locale, rb.extendedErrorBody]);

  useEffect(() => {
    void loadExtendedProfile();
    return () => {
      fetchGenRef.current += 1;
    };
    // Re-fetch when profile ID, saved version, or session/demo reset changes (NOT on locale switch)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, profileSaveVersion, sessionResetKey]);

  const docData = useMemo(
    () =>
      buildSafeResumeDocumentData(
        profile,
        extStatus === 'ready' ? extendedFields : null,
        locale
      ),
    [profile, extendedFields, extStatus, locale]
  );

  const isCompleteReady = extStatus === 'ready';
  const canPrint = isCompleteReady && docData.hasAnyProfileContent;

  const handlePrint = () => {
    if (!canPrint) return;
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header & Primary Controls (Preserves Product Tour anchor) */}
      <div
        data-tour="grad-resume-section"
        className="no-print flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#008278]">{rb.kicker}</p>
          <h1 className="mt-1 text-2xl font-bold text-[#102536] sm:text-3xl">
            {rb.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#475569]">
            {rb.subtitle}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F5F7FA] cursor-pointer"
          >
            {rb.editProfileBtn}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!canPrint}
            className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#008278] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006B63] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Printer className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{rb.printBtn}</span>
          </button>
        </div>
      </div>

      {/* Template Selector */}
      <ResumeTemplateSelector
        selectedTemplate={selectedTemplate}
        onSelectTemplate={onSelectTemplate}
        locale={locale}
      />

      {/* Print-only bilingual safeguard when native print (Ctrl+P) is invoked before complete load */}
      {!isCompleteReady && (
        <section
          data-print-incomplete-notice="true"
          className="hidden print:block resume-incomplete-print-notice rounded-none border-2 border-[#0D2942] bg-white p-6 text-[#0D2942]"
        >
          <h2 className="text-lg font-bold text-[#0D2942]">{rb.printIncompleteTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#1E293B]">
            {extStatus === 'loading' ? rb.printIncompleteLoadingBody : rb.printIncompleteBody}
          </p>
        </section>
      )}

      {/* Loading State */}
      {extStatus === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          className="no-print flex items-center gap-3 rounded-2xl border border-[#DFE5EB] bg-white p-6 text-sm text-[#475569]"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[#008278] shrink-0" aria-hidden="true" />
          <span>{rb.loadingExtended}</span>
        </div>
      )}

      {/* Honest Error State with Retry & Guarded Partial Fallback */}
      {extStatus === 'error' && (
        <div
          role="alert"
          className="no-print rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-bold text-[#991B1B]">{rb.extendedErrorTitle}</h2>
              <p className="text-sm text-[#7F1D1D] leading-relaxed">{rb.extendedErrorBody}</p>
              {extErrorMsg && extErrorMsg !== rb.extendedErrorBody && (
                <p className="text-xs text-[#991B1B]/90">{extErrorMsg}</p>
              )}
              <p className="text-xs font-medium text-[#7F1D1D] pt-1">
                {rb.printBlockedErrorHint}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void loadExtendedProfile()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#0D2942] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{rb.retryBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPartialFallback((prev) => !prev)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-semibold text-[#102536] hover:bg-[#F8FAFC] cursor-pointer"
            >
              {showPartialFallback ? rb.hidePartialPreviewBtn : rb.showPartialPreviewBtn}
            </button>
          </div>
        </div>
      )}

      {/* Incomplete Preview Warning Banner when fallback is explicitly toggled */}
      {extStatus === 'error' && showPartialFallback && (
        <div
          role="status"
          className="no-print rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]"
        >
          {rb.partialPreviewBanner}
        </div>
      )}

      {/* Live Preview or Empty Profile Guidance */}
      {(isCompleteReady || (extStatus === 'error' && showPartialFallback)) && (
        <>
          {!docData.hasAnyProfileContent ? (
            <section className="no-print rounded-2xl border border-[#DFE5EB] bg-white p-8 text-center space-y-3">
              <FileText className="mx-auto h-8 w-8 text-[#008278]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[#102536]">{rb.emptyProfileTitle}</h2>
              <p className="mx-auto max-w-md text-sm text-[#475569] leading-relaxed">
                {rb.emptyProfileBody}
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#008278] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#006B63] cursor-pointer"
                >
                  {rb.goToProfileBtn}
                </button>
              </div>
            </section>
          ) : (
            <div className="space-y-3">
              <ResumePreview
                templateId={selectedTemplate}
                data={docData}
                locale={locale}
                isIncompletePreview={!isCompleteReady}
              />

              <div className="no-print flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-xs text-[#607080] px-1">
                <span>{rb.printHint}</span>
                <span className="inline-flex items-center gap-1.5 text-[#475569]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#008278]" aria-hidden="true" />
                  <span>{rb.referencesNotice}</span>
                </span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
