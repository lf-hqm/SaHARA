import React from 'react';
import {
  formatResumeYearMonth,
  getVisibleResumeSections,
  getResumeTemplateMetadata,
  type SafeResumeDocumentData,
} from '../../../shared/resumeBuilder';
import type { ResumeSectionId } from '../../../shared/profileContracts';
import { TRANSLATIONS, type Locale } from '../../../shared/i18n';
import {
  ResumeActivitiesList,
  ResumeCertificationsList,
  ResumeEducationList,
  ResumeExperienceList,
  ResumeLanguagesBlock,
  ResumeProjectsList,
  ResumeReferencesBlock,
  ResumeSafeLink,
  ResumeSkillsBlock,
  type ResumeBlockVariant,
  type ResumeTemplateProps,
} from '../ResumeDocumentBlocks';

function renderSectionBody(
  section: ResumeSectionId,
  data: SafeResumeDocumentData,
  locale: Locale,
  variant: ResumeBlockVariant
) {
  switch (section) {
    case 'summary':
      return (
        <p
          className={`text-[13px] leading-[1.55] break-words ${
            variant === 'ats' ? 'text-[#111827]' : 'text-[#1E293B]'
          }`}
        >
          {data.career_summary}
        </p>
      );
    case 'education':
      return <ResumeEducationList items={data.education} locale={locale} variant={variant} />;
    case 'experience':
      return (
        <ResumeExperienceList items={data.work_experiences} locale={locale} variant={variant} />
      );
    case 'projects':
      return <ResumeProjectsList items={data.projects} locale={locale} variant={variant} />;
    case 'skills':
      return <ResumeSkillsBlock skills={data.skills} locale={locale} variant={variant} />;
    case 'certifications':
      return (
        <ResumeCertificationsList items={data.certifications} locale={locale} variant={variant} />
      );
    case 'activities_awards':
      return (
        <ResumeActivitiesList items={data.activities_awards} locale={locale} variant={variant} />
      );
    case 'languages':
      return <ResumeLanguagesBlock languages={data.languages} variant={variant} />;
    case 'references':
      return <ResumeReferencesBlock locale={locale} variant={variant} />;
    default:
      return null;
  }
}

/* ============================================================================
 * 1. ATS-FRIENDLY TEMPLATE (ats_friendly)
 * Strict single-column, white bg, black/charcoal ink, plain headings,
 * zero icons/photos/bars/sidebars/tables/branding, full selectable text.
 * ============================================================================ */
export function AtsFriendlyTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('ats_friendly');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  return (
    <div
      data-resume-template="ats_friendly"
      className="bg-white text-[#111827] font-sans p-6 sm:p-10 space-y-5"
    >
      <header className="border-b border-[#111827] pb-3.5">
        {data.full_name && (
          <h2 className="text-[22px] font-bold tracking-tight text-[#111827] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-0.5 text-[14px] font-medium text-[#1F2937] break-words">
            {data.headline}
          </p>
        )}
        {contactItems.length > 0 && (
          <p className="mt-2 text-[12.5px] text-[#1F2937] break-words">
            {contactItems.join(' | ')}
          </p>
        )}
        {data.links.length > 0 && (
          <p className="mt-1 text-[12px] text-[#111827] break-words">
            {data.links.map((link, idx) => (
              <React.Fragment key={link.url}>
                {idx > 0 && <span aria-hidden="true"> | </span>}
                <ResumeSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  plainTextUrl
                  className="text-[#111827]"
                />
              </React.Fragment>
            ))}
          </p>
        )}
      </header>

      {sections.map((section) => (
        <section key={section} data-resume-section={section} className="space-y-2">
          <h3 className="resume-section-heading border-b border-[#111827] pb-1 text-[12.5px] font-bold uppercase tracking-[0.06em] text-[#111827]">
            {rb.sections[section]}
          </h3>
          <div>{renderSectionBody(section, data, locale, 'ats')}</div>
        </section>
      ))}
    </div>
  );
}

/* ============================================================================
 * 2. CLASSIC TEMPLATE (classic)
 * Traditional single-column serif layout, centred candidate header,
 * refined horizontal dividers, restrained navy/slate ink, grayscale-printable.
 * ============================================================================ */
export function ClassicTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('classic');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  return (
    <div
      data-resume-template="classic"
      className="bg-white text-[#1E293B] p-6 sm:p-11 space-y-6"
      style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
    >
      <header className="border-b-2 border-[#0D2942] pb-4 text-center">
        {data.full_name && (
          <h2 className="text-[26px] font-bold tracking-[0.02em] text-[#0D2942] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-1 text-[14.5px] italic text-[#334155] break-words">
            {data.headline}
          </p>
        )}
        {contactItems.length > 0 && (
          <p className="mt-2.5 text-[12.5px] text-[#334155] break-words">
            {contactItems.join('  •  ')}
          </p>
        )}
        {data.links.length > 0 && (
          <p className="mt-1 text-[12px] text-[#334155] break-words">
            {data.links.map((link, idx) => (
              <React.Fragment key={link.url}>
                {idx > 0 && <span aria-hidden="true">  •  </span>}
                <ResumeSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  className="text-[#0D2942]"
                />
              </React.Fragment>
            ))}
          </p>
        )}
      </header>

      {sections.map((section) => (
        <section key={section} data-resume-section={section} className="space-y-2.5">
          <div className="resume-section-heading flex items-center gap-3">
            <h3 className="text-[12.5px] font-bold uppercase tracking-[0.14em] text-[#0D2942] shrink-0">
              {rb.sections[section]}
            </h3>
            <span className="h-px flex-1 bg-[#CBD5E1]" aria-hidden="true" />
          </div>
          <div>{renderSectionBody(section, data, locale, 'classic')}</div>
        </section>
      ))}
    </div>
  );
}

/* ============================================================================
 * 4. PROFESSIONAL TEMPLATE (professional)
 * Corporate navy header band, high-clarity structured corporate body,
 * crisp alignment and section order tailored for established employers.
 * ============================================================================ */
export function ProfessionalTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('professional');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  return (
    <div
      data-resume-template="professional"
      className="bg-white text-[#1E293B] font-sans"
    >
      <header className="resume-dark-banner bg-[#0D2942] text-white px-6 py-6 sm:px-10 sm:py-7 border-b-2 border-[#008278]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="resume-dark-banner-name text-[24px] font-bold tracking-tight text-white break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="resume-dark-banner-headline mt-1 text-[14px] font-medium text-[#BEECE8] break-words">
                {data.headline}
              </p>
            )}
          </div>
          {contactItems.length > 0 && (
            <div className="resume-dark-banner-meta text-[12px] text-[#E2E8F0] space-y-0.5 sm:text-right shrink-0">
              {contactItems.map((item) => (
                <p key={item} className="break-words">
                  {item}
                </p>
              ))}
            </div>
          )}
        </div>
        {data.links.length > 0 && (
          <div className="resume-dark-banner-links mt-3 pt-2.5 border-t border-white/15 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#E2E8F0]">
            {data.links.map((link) => (
              <ResumeSafeLink
                key={link.url}
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                className="resume-dark-banner-link text-white decoration-white/40"
              />
            ))}
          </div>
        )}
      </header>

      <div className="px-6 py-6 sm:px-10 sm:py-8 space-y-6">
        {sections.map((section) => (
          <section key={section} data-resume-section={section} className="space-y-2.5">
            <h3 className="resume-section-heading border-b border-[#CBD5E1] pb-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-[#0D2942]">
              {rb.sections[section]}
            </h3>
            <div>{renderSectionBody(section, data, locale, 'professional')}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. EXECUTIVE TEMPLATE (executive)
 * Refined senior-professional editorial aesthetic: dark navy/slate framing,
 * prominent Executive Summary surface, experience & relevant achievements first,
 * strictly truthful to candidate data.
 * ============================================================================ */
export function ExecutiveTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('executive');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const getExecutiveHeading = (section: ResumeSectionId): string => {
    if (section === 'summary') return rb.sections.executiveSummary;
    if (section === 'activities_awards') return rb.sections.relevantAchievements;
    if (section === 'skills') return rb.sections.coreSkills;
    return rb.sections[section];
  };

  return (
    <div
      data-resume-template="executive"
      className="bg-white text-[#0F172A] p-6 sm:p-11 space-y-6"
      style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
    >
      <header className="border-t-2 border-b border-[#0F172A] py-4">
        {data.full_name && (
          <h2 className="text-[28px] font-bold tracking-tight text-[#0F172A] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-1 font-sans text-[13.5px] font-semibold uppercase tracking-[0.1em] text-[#1E3A5F] break-words">
            {data.headline}
          </p>
        )}
        {(contactItems.length > 0 || data.links.length > 0) && (
          <div className="mt-3 font-sans text-[12px] text-[#334155] flex flex-wrap gap-x-4 gap-y-1">
            {contactItems.map((item) => (
              <span key={item} className="break-words">
                {item}
              </span>
            ))}
            {data.links.map((link) => (
              <ResumeSafeLink
                key={link.url}
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                className="text-[#1E3A5F]"
              />
            ))}
          </div>
        )}
      </header>

      {sections.map((section) => {
        if (section === 'summary') {
          return (
            <section
              key={section}
              data-resume-section={section}
              className="rounded-md border border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3.5 print:bg-white"
            >
              <h3 className="resume-section-heading font-sans text-[11px] font-bold uppercase tracking-[0.14em] text-[#1E3A5F]">
                {getExecutiveHeading(section)}
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.6] text-[#0F172A] break-words">
                {data.career_summary}
              </p>
            </section>
          );
        }

        return (
          <section key={section} data-resume-section={section} className="space-y-2.5">
            <h3 className="resume-section-heading font-sans border-b border-[#0F172A]/25 pb-1 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#0F172A]">
              {getExecutiveHeading(section)}
            </h3>
            <div className="font-sans">
              {renderSectionBody(section, data, locale, 'executive')}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* ============================================================================
 * 7. FRESH GRADUATE TEMPLATE (fresh_graduate)
 * Education-first structure tailored for current students, final-year students,
 * and early-career graduates. Highlights expected graduation & coursework cleanly.
 * Never shows negative "No experience" labels.
 * ============================================================================ */
export function FreshGraduateTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('fresh_graduate');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);
  const expectedGradLabel = data.is_current_student
    ? data.expected_graduation_month
      ? `${rb.labels.expectedGraduationPrefix} ${formatResumeYearMonth(
          data.expected_graduation_month,
          locale
        )}`
      : data.education[0]?.graduation_year
      ? `${rb.labels.expectedGraduationPrefix} ${data.education[0].graduation_year}`
      : rb.labels.currentStudentTag
    : '';

  const getFreshHeading = (section: ResumeSectionId): string => {
    if (section === 'summary') return rb.sections.careerProfile;
    if (section === 'experience') return rb.sections.internshipsAndExperience;
    if (section === 'projects') return rb.sections.academicProjects;
    if (section === 'activities_awards') return rb.sections.leadershipActivities;
    return rb.sections[section];
  };

  return (
    <div
      data-resume-template="fresh_graduate"
      className="bg-white text-[#102536] font-sans"
    >
      <header className="bg-[#F0FAF9] border-b border-[#BEECE8] px-6 py-6 sm:px-10 sm:py-7 print:bg-white print:border-[#CBD5E1]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="text-[24px] font-bold tracking-tight text-[#0D2942] break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="mt-1 text-[14px] font-semibold text-[#006B63] break-words">
                {data.headline}
              </p>
            )}
          </div>
          {expectedGradLabel && (
            <p className="text-[12px] font-semibold text-[#0D2942] border border-[#BEECE8] bg-white px-2.5 py-1 rounded-md shrink-0 self-start">
              {expectedGradLabel}
            </p>
          )}
        </div>

        {(contactItems.length > 0 || data.links.length > 0) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#334155]">
            {contactItems.map((item) => (
              <span key={item} className="break-words">
                {item}
              </span>
            ))}
            {data.links.map((link) => (
              <ResumeSafeLink
                key={link.url}
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                className="text-[#006B63]"
              />
            ))}
          </div>
        )}
      </header>

      <div className="px-6 py-6 sm:px-10 sm:py-8 space-y-6">
        {sections.map((section) => (
          <section key={section} data-resume-section={section} className="space-y-2.5">
            <h3 className="resume-section-heading flex items-center gap-2 border-b border-[#DFE5EB] pb-1.5 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#006B63]">
              <span>{getFreshHeading(section)}</span>
            </h3>
            <div>{renderSectionBody(section, data, locale, 'fresh')}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 8. STEM / TECHNICAL TEMPLATE (stem_technical)
 * Technical professional aesthetic using IBM Plex Mono tabular accents,
 * prioritising Technical Skills & Technical Projects, preserving exact technical
 * symbols (C++, C#, .NET, Node.js, MATLAB, AutoCAD).
 * ============================================================================ */
export function StemTechnicalTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const meta = getResumeTemplateMetadata('stem_technical');
  const sections = getVisibleResumeSections(data, meta.defaultSectionOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const getStemHeading = (section: ResumeSectionId): string => {
    if (section === 'skills') return rb.sections.technicalSkills;
    if (section === 'projects') return rb.sections.technicalProjects;
    return rb.sections[section];
  };

  return (
    <div
      data-resume-template="stem_technical"
      className="bg-white text-[#102536] font-sans p-6 sm:p-10 space-y-5"
    >
      <header className="border-b-2 border-[#0D2942] pb-4">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
          {data.full_name && (
            <h2 className="text-[23px] font-bold tracking-tight text-[#0D2942] break-words">
              {data.full_name}
            </h2>
          )}
          {data.current_location && (
            <span className="font-mono text-[11.5px] text-[#475569] shrink-0">
              {data.current_location}
            </span>
          )}
        </div>
        {data.headline && (
          <p className="mt-0.5 font-mono text-[12.5px] font-medium text-[#006B63] break-words">
            {data.headline}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11.5px] text-[#334155]">
          {contactItems
            .filter((item) => item !== data.current_location)
            .map((item) => (
              <span key={item} className="break-words">
                {item}
              </span>
            ))}
          {data.links.map((link) => (
            <ResumeSafeLink
              key={link.url}
              href={link.url}
              label={link.label}
              displayUrl={link.displayUrl}
              className="text-[#0D2942]"
            />
          ))}
        </div>
      </header>

      {sections.map((section, idx) => (
        <section key={section} data-resume-section={section} className="space-y-2">
          <div className="resume-section-heading flex items-baseline gap-2 border-b border-[#CBD5E1] pb-1">
            <span
              className="font-mono text-[11px] font-semibold tabular-nums text-[#008278]"
              aria-hidden="true"
            >
              {String(idx + 1).padStart(2, '0')}
            </span>
            <h3 className="font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-[#0D2942]">
              {getStemHeading(section)}
            </h3>
          </div>
          <div>{renderSectionBody(section, data, locale, 'stem')}</div>
        </section>
      ))}
    </div>
  );
}
