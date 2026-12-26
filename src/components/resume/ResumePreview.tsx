import React, { useEffect, useMemo } from 'react';
import type { ResumePreferences } from '../../shared/profileContracts';
import type {
  EffectiveReferenceDisplayState,
  SafePrintableReferenceItem,
  SafeResumeDocumentData,
} from '../../shared/resumeBuilder';
import {
  buildResumeDocumentCssVars,
  RESUME_PAGE_SIZE_TOKENS,
} from '../../shared/resumeTemplateDefaults';
import { TRANSLATIONS, type Locale } from '../../shared/i18n';
import { getResumeTemplateEntry } from './templateRegistry';

interface ResumePreviewProps {
  effectivePrefs: ResumePreferences;
  data: SafeResumeDocumentData;
  /** Website interface locale for ARIA labels. Document text uses effectivePrefs.language. */
  uiLocale: Locale;
  printableReferences: SafePrintableReferenceItem[];
  referenceDisplayState: EffectiveReferenceDisplayState;
  isIncompletePreview?: boolean;
}

const DYNAMIC_PAGE_STYLE_ID = 'sahara-resume-page-size';

/**
 * Visually distinct document canvas wrapping the A4 or US Letter proportioned resume sheet.
 *
 * - Applies strictly allowlisted CSS custom properties from `buildResumeDocumentCssVars`.
 * - Manages a scoped `<style id="sahara-resume-page-size">` rule with ONLY allowlisted
 *   A4 or US Letter `@page` declarations while the resume preview is active, and cleans it
 *   up on unmount so unrelated application printing is never affected.
 * - Never imposes fixed height or overflow clipping so multi-page resumes remain completely
 *   readable on screen and flow naturally across print pages.
 * - When `isIncompletePreview` is true, excludes the incomplete sheet from print output
 *   (`no-print`) so native browser printing cannot print an incomplete resume as complete.
 */
export function ResumePreview({
  effectivePrefs,
  data,
  uiLocale,
  printableReferences,
  referenceDisplayState,
  isIncompletePreview = false,
}: ResumePreviewProps) {
  const rb = TRANSLATIONS[uiLocale].resumeBuilder;
  const { Component } = getResumeTemplateEntry(effectivePrefs.template_id);
  const pageSpec =
    RESUME_PAGE_SIZE_TOKENS[effectivePrefs.page_size] || RESUME_PAGE_SIZE_TOKENS.A4;

  // Inject strictly allowlisted @page size rule while active and clean up on unmount
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = DYNAMIC_PAGE_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: ${pageSpec.cssPageSize}; margin: ${pageSpec.marginCss}; }`;

    return () => {
      const existing = document.getElementById(DYNAMIC_PAGE_STYLE_ID);
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    };
  }, [pageSpec.cssPageSize, pageSpec.marginCss]);

  const sheetCssVars = useMemo(
    () => buildResumeDocumentCssVars(effectivePrefs) as React.CSSProperties,
    [effectivePrefs]
  );

  const paperWidthClass =
    effectivePrefs.page_size === 'Letter' ? 'max-w-[215.9mm]' : 'max-w-[210mm]';

  return (
    <div
      aria-label={rb.previewAria}
      className={`${
        isIncompletePreview ? 'no-print ' : ''
      }resume-preview-canvas rounded-2xl border border-[#DCE4EC] bg-[#EEF2F6] p-3 sm:p-6 md:p-7 print:rounded-none print:border-0 print:bg-white print:p-0`}
    >
      <article
        data-resume-sheet="true"
        data-active-template={effectivePrefs.template_id}
        data-color-theme={effectivePrefs.color_theme}
        data-font-preset={effectivePrefs.font_preset}
        data-page-size={effectivePrefs.page_size}
        data-layout={effectivePrefs.layout}
        data-spacing={effectivePrefs.spacing}
        data-doc-language={effectivePrefs.language}
        data-branding={effectivePrefs.show_sahara_branding ? 'true' : 'false'}
        data-ref-mode={referenceDisplayState}
        data-incomplete-preview={isIncompletePreview ? 'true' : 'false'}
        style={sheetCssVars}
        className={`${
          isIncompletePreview ? 'no-print ' : 'print-only-sheet resume-print-sheet '
        }mx-auto w-full ${paperWidthClass} rounded-lg bg-white shadow-sm ring-1 ring-[#CBD5E1]/80 print:max-w-none print:rounded-none print:shadow-none print:ring-0`}
      >
        <Component
          data={data}
          locale={effectivePrefs.language}
          effectivePrefs={effectivePrefs}
          printableReferences={printableReferences}
          referenceDisplayState={referenceDisplayState}
        />
      </article>
    </div>
  );
}
