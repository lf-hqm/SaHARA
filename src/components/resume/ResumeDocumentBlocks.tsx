import React from 'react';
import {
  formatCertificationDates,
  formatCgpaDisplay,
  formatEducationTimeline,
  formatResumeDateRange,
  getActivityCategoryLabel,
  getProjectCategoryLabel,
  getWorkExperienceTypeLabel,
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
  locale: Locale;
}

function getDateClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[12.5px] text-[#374151] shrink-0';
  if (variant === 'stem') {
    return 'font-mono text-[11.5px] tabular-nums text-[#475569] shrink-0';
  }
  if (variant === 'classic' || variant === 'executive') {
    return 'text-[12.5px] italic text-[#475569] shrink-0';
  }
  return 'text-[12px] font-medium tabular-nums text-[#475569] shrink-0';
}

function getTitleClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[13.5px] font-bold text-[#111827]';
  if (variant === 'executive') return 'text-[14px] font-bold text-[#0F172A]';
  if (variant === 'stem') return 'text-[13.5px] font-bold text-[#0D2942]';
  return 'text-[13.5px] font-bold text-[#102536]';
}

function getSubtitleClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[13px] font-medium text-[#1F2937]';
  if (variant === 'modern' || variant === 'creative' || variant === 'fresh') {
    return 'text-[13px] font-semibold text-[#006B63]';
  }
  if (variant === 'stem') return 'text-[12.5px] font-semibold text-[#006B63]';
  return 'text-[13px] font-medium text-[#334155]';
}

function getBodyClass(variant: ResumeBlockVariant): string {
  if (variant === 'ats') return 'text-[13px] leading-[1.5] text-[#1F2937]';
  if (variant === 'classic' || variant === 'executive') {
    return 'text-[13px] leading-[1.55] text-[#1E293B]';
  }
  return 'text-[13px] leading-[1.5] text-[#1E293B]';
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
    <div className="space-y-3.5">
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

        return (
          <div key={edu.id} className="resume-entry break-inside-avoid">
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
              <p className={`mt-1 ${bodyCls} text-[12.5px] text-[#334155] break-words`}>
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
              <p className={`mt-1 ${bodyCls} text-[12.5px] break-words`}>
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
    <div className="space-y-4">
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

        return (
          <div key={exp.id} className="resume-entry break-inside-avoid">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>
                {exp.role_title || exp.organisation}
              </h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {orgMeta && <p className={`${subCls} mt-0.5 break-words`}>{orgMeta}</p>}
            {exp.summary && (
              <p className={`mt-1.5 ${bodyCls} break-words`}>{exp.summary}</p>
            )}
            {exp.highlights.length > 0 && (
              <ul className={`mt-1.5 list-disc pl-4 space-y-1 ${bodyCls}`}>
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
    <div className={showcase ? 'space-y-4' : 'space-y-3.5'}>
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

        return (
          <div
            key={proj.id}
            className={`resume-entry break-inside-avoid ${
              showcase
                ? 'rounded-lg border border-[#DCE7E6] bg-[#FAFDFC] p-3.5 print:bg-white'
                : ''
            }`}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>{proj.title}</h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {metaLine && <p className={`${subCls} mt-0.5 break-words`}>{metaLine}</p>}
            {proj.summary && (
              <p className={`mt-1.5 ${bodyCls} break-words`}>{proj.summary}</p>
            )}
            {proj.highlights.length > 0 && (
              <ul className={`mt-1.5 list-disc pl-4 space-y-1 ${bodyCls}`}>
                {proj.highlights.map((hl, idx) => (
                  <li key={`${proj.id}-hl-${idx}`} className="break-words">
                    {hl}
                  </li>
                ))}
              </ul>
            )}
            {proj.technologies.length > 0 && (
              <p
                className={`mt-1.5 break-words ${
                  variant === 'stem'
                    ? 'font-mono text-[11.5px] text-[#0D2942]'
                    : 'text-[12px] text-[#475569]'
                }`}
              >
                <span className="font-semibold text-[#102536]">
                  {rb.labels.technologiesPrefix}
                </span>{' '}
                {variant === 'stem'
                  ? proj.technologies.join(' · ')
                  : proj.technologies.join(', ')}
              </p>
            )}
            {proj.url && (
              <p className="mt-1 text-[12px] text-[#0D2942] break-all">
                <ResumeSafeLink
                  href={proj.url}
                  displayUrl={proj.displayUrl}
                  label={variant === 'ats' ? rb.labels.projectLinkLabel : undefined}
                  plainTextUrl={variant === 'ats'}
                  className={
                    variant === 'ats'
                      ? 'text-[#111827]'
                      : 'text-[#006B63] hover:text-[#0D2942]'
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

  if (variant === 'stem') {
    return (
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[150px_1fr] sm:gap-y-2">
        {groups.map((group) => (
          <React.Fragment key={group.key}>
            <div className="font-mono text-[11.5px] font-semibold uppercase tracking-wide text-[#0D2942]">
              {group.label.replace(/:$/, '')}
            </div>
            <div className="font-mono text-[12px] leading-relaxed text-[#1E293B] break-words">
              {group.items.join(' · ')}
            </div>
          </React.Fragment>
        ))}
      </div>
    );
  }

  if (compact) {
    return (
      <div className="space-y-3">
        {groups.map((group) => (
          <div key={group.key} className="resume-entry break-inside-avoid">
            <p className="text-[11.5px] font-bold uppercase tracking-wide text-[#0D2942]">
              {group.label.replace(/:$/, '')}
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#334155] break-words">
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
          <span className="font-semibold text-[#111827]">{group.label}</span>{' '}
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
    <div className={compact ? 'space-y-2.5' : 'space-y-2'}>
      {items.map((cert) => {
        const dates = formatCertificationDates(cert, locale);
        return (
          <div key={cert.id} className="resume-entry break-inside-avoid">
            {compact ? (
              <div>
                <p className="text-[12.5px] font-semibold text-[#102536] break-words">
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
                      className="text-[#006B63]"
                    />
                  </p>
                )}
              </div>
            ) : (
              <div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                  <p className={`${bodyCls} font-semibold text-[#111827] break-words`}>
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
                      className={variant === 'ats' ? 'text-[#111827]' : 'text-[#006B63]'}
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
    <div className="space-y-3">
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

        return (
          <div key={act.id} className="resume-entry break-inside-avoid">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h4 className={`${titleCls} break-words`}>
                {act.title || act.organisation}
              </h4>
              {range && <span className={dateCls}>{range}</span>}
            </div>
            {meta && <p className={`${subCls} mt-0.5 break-words`}>{meta}</p>}
            {act.achievement && (
              <p className={`mt-1 ${bodyCls} font-medium break-words`}>
                {act.achievement}
              </p>
            )}
            {act.summary && (
              <p className={`mt-1 ${bodyCls} break-words`}>{act.summary}</p>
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
      <p className="text-[12.5px] leading-relaxed text-[#334155] break-words">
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

export function ResumeReferencesBlock({
  locale,
  variant,
}: {
  locale: Locale;
  variant: ResumeBlockVariant;
}) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  return (
    <p className={`${getBodyClass(variant)} italic text-[#475569]`}>
      {rb.labels.referencesUponRequest}
    </p>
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
              dark ? 'text-[#BEECE8]' : 'text-[#64748B]'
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
                : 'text-[#006B63] underline decoration-[#008278]/40 underline-offset-2 hover:text-[#0D2942]'
            }
          >
            {link.displayUrl}
          </a>
        </li>
      ))}
    </ul>
  );
}
