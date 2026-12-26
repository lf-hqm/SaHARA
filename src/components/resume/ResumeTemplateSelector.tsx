import React from 'react';
import { Check } from 'lucide-react';
import type { ResumeTemplateId } from '../../shared/profileContracts';
import { RESUME_TEMPLATE_METADATA } from '../../shared/resumeBuilder';
import { TRANSLATIONS, type Locale } from '../../shared/i18n';
import { TemplateThumbnail } from './TemplateThumbnail';

interface ResumeTemplateSelectorProps {
  selectedTemplate: ResumeTemplateId;
  onSelectTemplate: (id: ResumeTemplateId) => void;
  locale: Locale;
  disabled?: boolean;
}

export function ResumeTemplateSelector({
  selectedTemplate,
  onSelectTemplate,
  locale,
  disabled = false,
}: ResumeTemplateSelectorProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;

  return (
    <section
      aria-labelledby="resume-template-selector-heading"
      aria-disabled={disabled || undefined}
      className={`no-print space-y-3 ${disabled ? 'opacity-65' : ''}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="resume-template-selector-heading"
          className="text-sm font-bold uppercase tracking-wider text-[#0D2942]"
        >
          {rb.selectorTitle}
        </h2>
        <p className="text-xs text-[#607080]">
          {rb.activeTemplateLabel}{' '}
          <span className="font-semibold text-[#0D2942]">
            {rb.templates[selectedTemplate].name}
          </span>{' '}
          ·{' '}
          {RESUME_TEMPLATE_METADATA.find((m) => m.id === selectedTemplate)?.layout ===
          'two_column'
            ? rb.layoutTwoColumnLabel
            : rb.layoutSingleLabel}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={rb.selectorAria}
        aria-disabled={disabled || undefined}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {RESUME_TEMPLATE_METADATA.map((meta) => {
          const isSelected = meta.id === selectedTemplate;
          const copy = rb.templates[meta.id];

          return (
            <button
              key={meta.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              data-template-card={meta.id}
              onClick={() => {
                if (disabled) return;
                onSelectTemplate(meta.id);
              }}
              className={`group flex min-h-11 flex-col rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#008278] disabled:cursor-not-allowed ${
                isSelected
                  ? 'border-[#0D2942] bg-[#F2FBF9] ring-2 ring-[#008278]/30'
                  : 'border-[#DFE5EB] bg-white hover:border-[#008278] hover:bg-[#FAFDFC] disabled:hover:border-[#DFE5EB] disabled:hover:bg-white'
              } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <TemplateThumbnail templateId={meta.id} />

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#0D2942] leading-snug">
                  {copy.name}
                </span>
                {isSelected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#006B63] shrink-0">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{rb.selectedBadge}</span>
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs leading-relaxed text-[#475569] line-clamp-2">
                {copy.shortDesc}
              </p>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-[#475569]">
        {rb.templates[selectedTemplate].context}
      </p>
    </section>
  );
}
