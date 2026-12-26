import React from 'react';
import type { ResumePreferences } from '../../shared/profileContracts';
import {
  formatCertificationDates,
  formatCgpaDisplay,
  formatEducationTimeline,
  formatResumeDateRange,
  getActivityCategoryLabel,
  getProjectCategoryLabel,
  getWorkExperienceTypeLabel,
  type EffectiveReferenceDisplayState,
  type SafePrintableReferenceItem,
  type SafeResumeActivityItem,
  type SafeResumeCertificationItem,
  type SafeResumeDocumentData,
  type SafeResumeEducationItem,
  type SafeResumeExperienceItem,
  type SafeResumeLink,
  type SafeResumeProjectItem,
} from '../../shared/resumeBuilder';
import {
  getQualificationLabel,
  getTranscriptStatusLabel,
  TRANSLATIONS,
  type Locale,
} from '../../shared/i18n';

export type ResumeBlockVariant =
  | 'ats'
  | 'classic'
  | 'modern'
  | 'professional'
  | 'executive'
  | 'creative'
  | 'fresh'
  | 'stem';

export interface ResumeTemplateProps {
  data: SafeResumeDocumentData;
  /** Independent document language from effectivePrefs.language (NOT website UI locale). */
  locale: Locale;
  effectivePrefs: ResumePreferences;
  printableReferences: SafePrintableReferenceItem[];
  referenceDisplayState: EffectiveReferenceDisplayState;
}

function getDateClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[12.5px] text-[#374151] shrink-0';
  if (variant === 'stem') {
    return 'resume-font-mono text-[11.5px] tabular-nums text-[#475569] shrink-0';
  }
  if (variant === 'classic' || variant === 'executive') {
    return 'text-[12.5px] italic text-[#475569] shrink-0';
  }
  return 'text-[12px] font-medium tabular-nums text-[#475569] shrink-0';
}

function getTitleClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[13.5px] font-bold text-[#171717]';
  if (variant === 'executive') return 'text-[14px] font-bold text-[color:var(--r-primary)]';
  if (variant === 'stem') return 'text-[13.5px] font-bold text-[color:var(--r-primary)]';
  return 'text-[13.5px] font-bold text-[color:var(--r-primary)]';
}

function getSubtitleClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[13px] font-medium text-[#262626]';
  if (variant === 'modern' || variant === 'creative' || variant === 'fresh') {
    return 'text-[13px] font-semibold text-[color:var(--r-accent-text)]';
  }
  if (variant === 'stem') return 'text-[12.5px] font-semibold text-[color:var(--r-accent-text)]';
  return 'text-[13px] font-medium text-[#334155]';
}

function getBodyClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'resume-body-text text-[13px] text-[#1F2937]';
  return 'resume-body-text text-[13px] text-[#1E293B]';
}

export function ResumeSafeLink({
  href,
  label,
  displayUrl,
  plainTextUrl = false,
  className = '',
}: {
  href: string;
  label?: string;
  displayUrl: string;
  plainTextUrl?: boolean;
  className?: string;
}) {
  if (!href) return null;
  if (plainTextUrl) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`break-all underline underline-offset-2 ${className}`}
      >
        {label ? `${label}: ${displayUrl}` : displayUrl}
      </a>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`break-all underline decoration-[#94A3B8] underline-offset-2 hover:decoration-current ${className}`}
    >
      {label ? `${label} (${displayUrl})` : displayUrl}
    </a>
  );
}

export function ResumeEducationList({
  items,
  locale,
  variant,
}: {
  items: SafeResumeEducationItem[];
  locale: Locale;
  variant: ResumeBlockVariant;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const connector = TRANSLATIONS[locale].wizard.summaryInConnector;
  const dateCls = getDateClass(variant);
  const titleCls = getTitleClass(variant);
  const subCls = getSubtitleClass(variant);
  const bodyCls = getBodyClass(variant);

  return (
    <div className="resume-entry-list">
      {items.map((edu) => {
        const qual = edu.qualification_level
          ? getQualificationLabel(edu.qualification_level, locale)
          : '';
        const degreeLine =
          qual && edu.programme
            ? `${qual} ${connector} ${edu.programme}`
            : edu.programme || qual;
        const timeline = formatEducationTimeline(edu, locale);
        const cgpaText = formatCgpaDisplay(edu.cgpa, edu.cgpa_scale, locale);
        const transcriptText =
          edu.is_primary && edu.transcript_status
            ? getTranscriptStatusLabel(edu.transcript_status, locale)
            : '';

        const isLongEntry =
          (degreeLine || edu.institution).length +
            edu.honours_or_awards.length +
            edu.relevant_coursework.join(', ').length >
          340;

        return (
          <div
            key={edu.id}
            className={`resume-entry ${isLongEntry ? 'resume-entry-long' : 'break-inside-avoid'}`}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>
                {degreeLine || edu.institution}
              </h4>
              {timeline && <span className={dateCls}>{timeline}</span>}
            </div>
            {(edu.institution && degreeLine) || edu.faculty ? (
              <p className={`${subCls} mt-0.5 break-words`}>
                {[edu.institution, edu.faculty].filter(Boolean).join(' · ')}
              </p>
            ) : null}

            {(cgpaText || edu.honours_or_awards || transcriptText) && (
              <p className={`resume-para-gap ${bodyCls} text-[12.5px] text-[#334155] break-words`}>
                {[
                  cgpaText,
                  edu.honours_or_awards
                    ? `${rb.labels.honoursPrefix} ${edu.honours_or_awards}`
                    : '',
                  edu.timeline_status === 'completed' && transcriptText ? transcriptText : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}

            {edu.relevant_coursework.length > 0 && (
              <p className={`resume-para-gap ${bodyCls} text-[12.5px] break-words`}>
                <span className="font-semibold">{rb.labels.courseworkPrefix}</span>{' '}
                {edu.relevant_coursework.join(', ')}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ResumeExperienceList({
  items,
  locale,
  variant,
}: {
  items: SafeResumeExperienceItem[];
  locale: Locale;
  variant: ResumeBlockVariant;
}) {
  const dateCls = getDateClass(variant);
  const titleCls = getTitleClass(variant);
  const subCls = getSubtitleClass(variant);
  const bodyCls = getBodyClass(variant);

  return (
    <div className="resume-entry-list">
      {items.map((exp) => {
        const range = formatResumeDateRange(
          exp.start_month,
          exp.end_month,
          exp.is_current,
          locale,
          'present'
        );
        const typeLabel = getWorkExperienceTypeLabel(exp.experience_type, locale);
        const orgMeta = [exp.organisation, typeLabel, exp.location]
          .filter(Boolean)
          .join(' · ');

        const isLongEntry =
          exp.summary.length + exp.highlights.reduce((s, h) => s + h.length, 0) > 360 ||
          exp.highlights.length > 3;

        return (
          <div
            key={exp.id}
            className={`resume-entry ${isLongEntry ? 'resume-entry-long' : 'break-inside-avoid'}`}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>
                {exp.role_title || exp.organisation}
              </h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {orgMeta && <p className={`${subCls} mt-0.5 break-words`}>{orgMeta}</p>}
            {exp.summary && (
              <p className={`resume-para-gap ${bodyCls} break-words`}>{exp.summary}</p>
            )}
            {exp.highlights.length > 0 && (
              <ul className={`resume-bullet-list list-disc pl-4 ${bodyCls}`}>
                {exp.highlights.map((hl, idx) => (
                  <li key={`${exp.id}-hl-${idx}`} className="break-words">
                    {hl}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ResumeProjectsList({
  items,
  locale,
  variant,
  showcase = false,
}: {
  items: SafeResumeProjectItem[];
  locale: Locale;
  variant: ResumeBlockVariant;
  showcase?: boolean;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const dateCls = getDateClass(variant);
  const titleCls = getTitleClass(variant);
  const subCls = getSubtitleClass(variant);
  const bodyCls = getBodyClass(variant);

  return (
    <div className="resume-entry-list">
      {items.map((proj) => {
        const range = formatResumeDateRange(
          proj.start_month,
          proj.end_month,
          proj.is_ongoing,
          locale,
          'ongoing'
        );
        const catLabel = getProjectCategoryLabel(proj.category, locale);
        const metaLine = [catLabel, proj.role].filter(Boolean).join(' · ');

        const isLongEntry =
          proj.summary.length +
            proj.highlights.reduce((s, h) => s + h.length, 0) +
            proj.technologies.join(', ').length >
            360 || proj.highlights.length > 3;

        return (
          <div
            key={proj.id}
            className={`resume-entry ${isLongEntry ? 'resume-entry-long' : 'break-inside-avoid'} ${
              showcase
                ? 'rounded-lg border border-[color:var(--r-subtle-border)] bg-[color:var(--r-surface)] p-3.5 print:bg-white'
                : ''
            }`}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>{proj.title}</h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {metaLine && <p className={`${subCls} mt-0.5 break-words`}>{metaLine}</p>}
            {proj.summary && (
              <p className={`resume-para-gap ${bodyCls} break-words`}>{proj.summary}</p>
            )}
            {proj.highlights.length > 0 && (
              <ul className={`resume-bullet-list list-disc pl-4 ${bodyCls}`}>
                {proj.highlights.map((hl, idx) => (
                  <li key={`${proj.id}-hl-${idx}`} className="break-words">
                    {hl}
                  </li>
                ))}
              </ul>
            )}
            {proj.technologies.length > 0 && (
              <p
                className={`resume-para-gap break-words ${
                  variant === 'stem'
                    ? 'resume-font-mono text-[11.5px] text-[color:var(--r-primary)]'
                    : 'text-[12px] text-[#475569]'
                }`}
              >
                <span className="font-semibold text-[color:var(--r-primary)]">
                  {rb.labels.technologiesPrefix}
                </span>{' '}
                {variant === 'stem'
                  ? proj.technologies.join(' · ')
                  : proj.technologies.join(', ')}
              </p>
            )}
            {proj.url && (
              <p className="mt-1 text-[12px] break-all">
                <ResumeSafeLink
                  href={proj.url}
                  displayUrl={proj.displayUrl}
                  label={variant === 'ats' ? rb.labels.projectLinkLabel : undefined}
                  plainTextUrl={variant === 'ats'}
                  className={
                    variant === 'ats'
                      ? 'text-[#171717]'
                      : 'text-[color:var(--r-accent-text)] hover:text-[color:var(--r-primary)]'
                  }
                />
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ResumeSkillsBlock({
  skills,
  locale,
  variant,
  compact = false,
}: {
  skills: SafeResumeDocumentData['skills'];
  locale: Locale;
  variant: ResumeBlockVariant;
  compact?: boolean;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const bodyCls = getBodyClass(variant);

  const groups = [
    { key: 'technical', label: rb.labels.technicalSkills, items: skills.technical },
    { key: 'practical', label: rb.labels.practicalSkills, items: skills.practical },
    { key: 'soft', label: rb.labels.softSkills, items: skills.soft },
  ].filter((g) => g.items.length > 0);

  if (groups.length === 0) return null;

  if (variant === 'stem' && !compact) {
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[150px_1fr] sm:gap-y-2">
        {groups.map((group) => (
          <React.Fragment key={group.key}>
            <div className="resume-font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[color:var(--r-primary)]">
              {group.label.replace(/:$/, '')}
            </div>
            <div className="resume-font-mono text-[12px] leading-relaxed text-[#1E293B] break-words">
              {group.items.join(' · ')}
            </div>
          </React.Fragment>
        ))}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="resume-entry-list">
        {groups.map((group) => (
          <div key={group.key} className="resume-entry break-inside-avoid">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-[color:var(--r-primary)]">
              {group.label.replace(/:$/, '')}
            </p>
            <p className="mt-1 resume-body-text text-[12.5px] text-[#334155] break-words">
              {group.items.join(', ')}
            </p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {groups.map((group) => (
        <p key={group.key} className={`${bodyCls} break-words`}>
          <span
            className={`font-semibold ${
              variant === 'ats' ? 'text-[#171717]' : 'text-[color:var(--r-primary)]'
            }`}
          >
            {group.label}
          </span>{' '}
          {group.items.join(', ')}
        </p>
      ))}
    </div>
  );
}

export function ResumeCertificationsList({
  items,
  locale,
  variant,
  compact = false,
}: {
  items: SafeResumeCertificationItem[];
  locale: Locale;
  variant: ResumeBlockVariant;
  compact?: boolean;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const bodyCls = getBodyClass(variant);
  const dateCls = getDateClass(variant);

  return (
    <div className="resume-entry-list">
      {items.map((cert) => {
        const dates = formatCertificationDates(cert, locale);
        return (
          <div key={cert.id} className="resume-entry break-inside-avoid">
            {compact ? (
              <div>
                <p className="text-[12.5px] font-semibold text-[color:var(--r-primary)] break-words">
                  {cert.name}
                </p>
                {(cert.issuer || dates) && (
                  <p className="text-[11.5px] text-[#475569] break-words">
                    {[cert.issuer, dates].filter(Boolean).join(' · ')}
                  </p>
                )}
                {cert.credential_url && (
                  <p className="mt-0.5 text-[11px] break-all">
                    <ResumeSafeLink
                      href={cert.credential_url}
                      displayUrl={cert.displayUrl}
                      className="text-[color:var(--r-accent-text)]"
                    />
                  </p>
                )}
              </div>
            ) : (
              <div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <p
                    className={`${bodyCls} font-semibold ${
                      variant === 'ats' ? 'text-[#171717]' : 'text-[color:var(--r-primary)]'
                    } break-words`}
                  >
                    {cert.name}
                    {cert.issuer ? (
                      <span className="font-normal text-[#334155]"> — {cert.issuer}</span>
                    ) : null}
                  </p>
                  {dates && <span className={dateCls}>{dates}</span>}
                </div>
                {cert.credential_url && (
                  <p className="mt-0.5 text-[12px] break-all">
                    <ResumeSafeLink
                      href={cert.credential_url}
                      displayUrl={cert.displayUrl}
                      label={variant === 'ats' ? rb.labels.credentialLinkLabel : undefined}
                      plainTextUrl={variant === 'ats'}
                      className={
                        variant === 'ats'
                          ? 'text-[#171717]'
                          : 'text-[color:var(--r-accent-text)]'
                      }
                    />
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ResumeActivitiesList({
  items,
  locale,
  variant,
}: {
  items: SafeResumeActivityItem[];
  locale: Locale;
  variant: ResumeBlockVariant;
}) {
  const dateCls = getDateClass(variant);
  const titleCls = getTitleClass(variant);
  const subCls = getSubtitleClass(variant);
  const bodyCls = getBodyClass(variant);

  return (
    <div className="resume-entry-list">
      {items.map((act) => {
        const range = formatResumeDateRange(
          act.start_month,
          act.end_month,
          act.is_ongoing,
          locale,
          'ongoing'
        );
        const catLabel = getActivityCategoryLabel(act.category, locale);
        const meta = [act.organisation, act.role, catLabel].filter(Boolean).join(' · ');

        const isLongEntry = act.achievement.length + act.summary.length > 340;

        return (
          <div
            key={act.id}
            className={`resume-entry ${isLongEntry ? 'resume-entry-long' : 'break-inside-avoid'}`}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>
                {act.title || act.organisation}
              </h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {meta && <p className={`${subCls} mt-0.5 break-words`}>{meta}</p>}
            {act.achievement && (
              <p className={`resume-para-gap ${bodyCls} font-medium break-words`}>
                {act.achievement}
              </p>
            )}
            {act.summary && (
              <p className={`resume-para-gap ${bodyCls} break-words`}>{act.summary}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ResumeLanguagesBlock({
  languages,
  variant,
  compact = false,
}: {
  languages: string[];
  variant: ResumeBlockVariant;
  compact?: boolean;
}) {
  if (languages.length === 0) return null;
  if (compact) {
    return (
      <p className="resume-body-text text-[12.5px] text-[#334155] break-words">
        {languages.join(', ')}
      </p>
    );
  }
  return (
    <p className={`${getBodyClass(variant)} break-words`}>
      {variant === 'stem' ? languages.join(' · ') : languages.join(', ')}
    </p>
  );
}

/**
 * Renders either the standard bilingual "References available upon request." statement
 * OR explicitly owner-confirmed, consent-attested printable referee entries.
 * NEVER outputs internal IDs, `consent_attested`, or `consent_attested_at`.
 */
export function ResumeReferencesBlock({
  locale,
  variant,
  referenceDisplayState,
  printableReferences,
}: {
  locale: Locale;
  variant: ResumeBlockVariant;
  referenceDisplayState: EffectiveReferenceDisplayState;
  printableReferences: SafePrintableReferenceItem[];
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const titleCls = getTitleClass(variant);
  const subCls = getSubtitleClass(variant);
  const bodyCls = getBodyClass(variant);

  if (referenceDisplayState === 'hidden') {
    return null;
  }

  if (referenceDisplayState === 'details' && printableReferences.length > 0) {
    return (
      <div
        data-resume-references-mode="details"
        className={
          variant === 'ats'
            ? 'resume-entry-list'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        {printableReferences.map((ref) => {
          const contactParts = [ref.email, ref.phone].filter(Boolean);
          return (
            <div key={ref.id} className="resume-entry break-inside-avoid">
              <p className={`${titleCls} break-words`}>{ref.name}</p>
              <p className={`${subCls} mt-0.5 break-words`}>
                {[ref.position, ref.organisation].filter(Boolean).join(' · ')}
              </p>
              {ref.relationship && (
                <p className={`${bodyCls} text-[12px] text-[#475569] break-words`}>
                  {ref.relationship}
                </p>
              )}
              {contactParts.length > 0 && (
                <p className={`mt-0.5 ${bodyCls} text-[12px] text-[#334155] break-words`}>
                  {contactParts.join(variant === 'ats' ? ' | ' : ' · ')}
                </p>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <p
      data-resume-references-mode="upon_request"
      className={`${getBodyClass(variant)} italic text-[#475569]`}
    >
      {rb.labels.referencesUponRequest}
    </p>
  );
}

/**
 * Discreet optional platform attribution rendered ONLY when `show_sahara_branding === true`
 * and `template_id !== 'ats_friendly'`. Small, clean, no slogans/watermarks, never adds an
 * unnecessary extra page.
 */
export function ResumeBrandingFooter({
  effectivePrefs,
  locale,
  padded = false,
}: {
  effectivePrefs: ResumePreferences;
  locale: Locale;
  padded?: boolean;
}) {
  if (!effectivePrefs.show_sahara_branding || effectivePrefs.template_id === 'ats_friendly') {
    return null;
  }
  const rb = TRANSLATIONS[locale].resumeBuilder;
  return (
    <footer
      data-resume-branding="true"
      className={`resume-branding-footer border-t border-[color:var(--r-subtle-border)] text-right text-[10.5px] font-medium text-[#64748B] ${
        padded ? 'px-5 pb-3 pt-2 sm:px-9' : 'mt-2 pt-2'
      }`}
    >
      {rb.brandingAttribution}
    </footer>
  );
}

export function ResumeSidebarLinksList({
  links,
  dark = false,
}: {
  links: SafeResumeLink[];
  dark?: boolean;
}) {
  if (links.length === 0) return null;
  return (
    <ul className="space-y-1.5 text-[12px]">
      {links.map((link) => (
        <li key={link.url} className="[overflow-wrap:anywhere]">
          <span
            className={`block text-[10.5px] font-semibold uppercase tracking-wide ${
              dark ? 'text-[color:var(--r-header-muted)]' : 'text-[#64748B]'
            }`}
          >
            {link.label}
          </span>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={
              dark
                ? 'text-white underline decoration-white/40 underline-offset-2'
                : 'text-[color:var(--r-accent-text)] underline decoration-[color:var(--r-border)] underline-offset-2 hover:text-[color:var(--r-primary)]'
            }
          >
            {link.displayUrl}
          </a>
        </li>
      ))}
    </ul>
  );
}
