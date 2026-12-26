import React from 'react';
import type { ResumeTemplateId } from '../../shared/profileContracts';
import type { SafeResumeDocumentData } from '../../shared/resumeBuilder';
import { TRANSLATIONS, type Locale } from '../../shared/i18n';
import { getResumeTemplateEntry } from './templateRegistry';

interface ResumePreviewProps {
  templateId: ResumeTemplateId;
  data: SafeResumeDocumentData;
  locale: Locale;
}

/**
 * Visually distinct document canvas wrapping the A4-proportioned resume sheet.
 * Never imposes fixed height or overflow clipping so multi-page resumes remain
 * completely readable on screen and flow naturally across print pages.
 */
export function ResumePreview({ templateId, data, locale }: ResumePreviewProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const { Component } = getResumeTemplateEntry(templateId);

  return (
    <div
      aria-label={rb.previewAria}
      className="resume-preview-canvas rounded-2xl border border-[#DCE4EC] bg-[#EEF2F6] p-3 sm:p-6 md:p-8 print:rounded-none print:border-0 print:bg-white print:p-0"
    >
      <article
        data-resume-sheet="true"
        data-active-template={templateId}
        className="print-only-sheet resume-print-sheet mx-auto w-full max-w-[210mm] rounded-lg bg-white shadow-sm ring-1 ring-[#CBD5E1]/80 print:max-w-none print:rounded-none print:shadow-none print:ring-0"
      >
        <Component data={data} locale={locale} />
      </article>
    </div>
  );
}
