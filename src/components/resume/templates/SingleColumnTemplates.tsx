import React from 'react';
import {
  formatResumeYearMonth,
  getVisibleResumeSections,
  type EffectiveReferenceDisplayState,
  type SafePrintableReferenceItem,
  type SafeResumeDocumentData,
} from '../../../shared/resumeBuilder';
import { planResumeLayoutSections } from '../../../shared/resumeTemplateDefaults';
import type { ResumeSectionId } from '../../../shared/profileContracts';
import { TRANSLATIONS, type Locale } from '../../../shared/i18n';
import {
  ResumeActivitiesList,
  ResumeBrandingFooter,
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
  variant: ResumeBlockVariant,
  referenceDisplayState: EffectiveReferenceDisplayState,
  printableReferences: SafePrintableReferenceItem[],
  compact = false
) {
  switch (section) {
    case 'summary':
      return (
        <p
          className={`resume-body-text text-[13px] break-words ${
            variant === 'ats' ? 'text-[#171717]' : 'text-[#1E293B]'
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
      return (
        <ResumeSkillsBlock
          skills={data.skills}
          locale={locale}
          variant={variant}
          compact={compact}
        />
      );
    case 'certifications':
      return (
        <ResumeCertificationsList
          items={data.certifications}
          locale={locale}
          variant={variant}
          compact={compact}
        />
      );
    case 'activities_awards':
      return (
        <ResumeActivitiesList items={data.activities_awards} locale={locale} variant={variant} />
      );
    case 'languages':
      return (
        <ResumeLanguagesBlock
          languages={data.languages}
          variant={variant}
          compact={compact}
        />
      );
    case 'references':
      return (
        <ResumeReferencesBlock
          locale={locale}
          variant={variant}
          referenceDisplayState={referenceDisplayState}
          printableReferences={printableReferences}
        />
      );
    default:
      return null;
  }
}

function getSectionWrapperClass(
  section: ResumeSectionId,
  referenceDisplayState: EffectiveReferenceDisplayState
): string {
  return section === 'references' && referenceDisplayState === 'upon_request'
    ? 'resume-ref-statement-section'
    : '';
}

/* ============================================================================
 * 1. ATS-FRIENDLY TEMPLATE (ats_friendly)
 * Strict single-column, white bg, neutral charcoal/black ink, plain headings,
 * zero icons/photos/bars/sidebars/tables/branding, full selectable text.
 * ============================================================================ */
export function AtsFriendlyTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  return (
    <div
      data-resume-template="ats_friendly"
      data-layout-mode="single_column"
      className="resume-sheet-root resume-sheet-pad bg-white text-[#171717] resume-sections-stack"
    >
      <header className="border-b border-[#171717] pb-3.5">
        {data.full_name && (
          <h2 className="resume-font-heading text-[22px] font-bold tracking-tight text-[#171717] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-0.5 text-[14px] font-medium text-[#262626] break-words">
            {data.headline}
          </p>
        )}
        {contactItems.length > 0 && (
          <p className="mt-2 text-[12.5px] text-[#262626] break-words">
            {contactItems.join(' | ')}
          </p>
        )}
        {data.links.length > 0 && (
          <p className="mt-1 text-[12px] text-[#171717] break-words">
            {data.links.map((link, idx) => (
              <React.Fragment key={link.url}>
                {idx > 0 && <span aria-hidden="true"> | </span>}
                <ResumeSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  plainTextUrl
                  className="text-[#171717]"
                />
              </React.Fragment>
            ))}
          </p>
        )}
      </header>

      {plan.primarySections.map((section) => (
        <section
          key={section}
          data-resume-section={section}
          className={getSectionWrapperClass(section, referenceDisplayState)}
        >
          <h3 className="resume-section-heading border-b border-[#171717] pb-1 text-[12.5px] font-bold uppercase tracking-[0.06em] text-[#171717]">
            {rb.sections[section]}
          </h3>
          <div>
            {renderSectionBody(
              section,
              data,
              locale,
              'ats',
              referenceDisplayState,
              printableReferences
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ============================================================================
 * 2. CLASSIC TEMPLATE (classic)
 * Traditional editorial layout, centred candidate header, refined horizontal
 * dividers, controlled colour theme & font preset, single or two-column adaptive.
 * ============================================================================ */
export function ClassicTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const renderSection = (section: ResumeSectionId, compact = false) => (
    <section
      key={section}
      data-resume-section={section}
      className={getSectionWrapperClass(section, referenceDisplayState)}
    >
      <div className="resume-section-heading flex items-center gap-3">
        <h3 className="resume-font-heading text-[12px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-primary)] shrink-0">
          {rb.sections[section]}
        </h3>
        <span className="h-px flex-1 bg-[color:var(--r-border)]" aria-hidden="true" />
      </div>
      <div>
        {renderSectionBody(
          section,
          data,
          locale,
          'classic',
          referenceDisplayState,
          printableReferences,
          compact
        )}
      </div>
    </section>
  );

  return (
    <div
      data-resume-template="classic"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root resume-sheet-pad bg-white text-[#1E293B] resume-sections-stack"
    >
      <header className="border-b-2 border-[color:var(--r-primary)] pb-4 text-center">
        {data.full_name && (
          <h2 className="resume-font-heading text-[26px] font-bold tracking-[0.02em] text-[color:var(--r-primary)] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-1 text-[14.5px] italic text-[color:var(--r-accent-text)] break-words">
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
                  className="text-[color:var(--r-primary)]"
                />
              </React.Fragment>
            ))}
          </p>
        )}
      </header>

      {plan.isTwoColumn && plan.sidebarSections.length > 0 ? (
        <div className="resume-two-col-adaptive grid grid-cols-1 gap-6 md:grid-cols-[67%_33%]">
          <div className="resume-primary-col resume-sections-stack">
            {plan.primarySections.map((sec) => renderSection(sec, false))}
          </div>
          <aside className="resume-sidebar-col border-t border-[color:var(--r-subtle-border)] pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5 resume-sections-stack">
            {plan.sidebarSections.map((sec) => renderSection(sec, true))}
          </aside>
        </div>
      ) : (
        <div className="resume-sections-stack">
          {plan.primarySections.map((sec) => renderSection(sec, false))}
        </div>
      )}

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} />
    </div>
  );
}

/* ============================================================================
 * 4. PROFESSIONAL TEMPLATE (professional)
 * Corporate themed header band on screen with guaranteed high-contrast dark-ink
 * print fallback (PRINT-5D-002), single or two-column adaptive.
 * ============================================================================ */
export function ProfessionalTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const renderSection = (section: ResumeSectionId, compact = false) => (
    <section
      key={section}
      data-resume-section={section}
      className={getSectionWrapperClass(section, referenceDisplayState)}
    >
      <h3 className="resume-section-heading border-b border-[color:var(--r-border)] pb-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-[color:var(--r-primary)]">
        {rb.sections[section]}
      </h3>
      <div>
        {renderSectionBody(
          section,
          data,
          locale,
          'professional',
          referenceDisplayState,
          printableReferences,
          compact
        )}
      </div>
    </section>
  );

  return (
    <div
      data-resume-template="professional"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root bg-white text-[#1E293B]"
    >
      <header className="resume-dark-banner bg-[color:var(--r-header-bg)] text-[color:var(--r-header-text)] px-6 py-6 sm:px-10 sm:py-7 border-b-2 border-[color:var(--r-accent)]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="resume-dark-banner-name resume-font-heading text-[24px] font-bold tracking-tight text-[color:var(--r-header-text)] break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="resume-dark-banner-headline mt-1 text-[14px] font-medium text-[color:var(--r-header-muted)] break-words">
                {data.headline}
              </p>
            )}
          </div>
          {contactItems.length > 0 && (
            <div className="resume-dark-banner-meta text-[12px] text-[color:var(--r-header-link)] space-y-0.5 sm:text-right shrink-0">
              {contactItems.map((item) => (
                <p key={item} className="break-words">
                  {item}
                </p>
              ))}
            </div>
          )}
        </div>
        {data.links.length > 0 && (
          <div className="resume-dark-banner-links mt-3 pt-2.5 border-t border-white/15 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[color:var(--r-header-link)]">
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

      <div className="resume-sheet-pad">
        {plan.isTwoColumn && plan.sidebarSections.length > 0 ? (
          <div className="resume-two-col-adaptive grid grid-cols-1 gap-6 md:grid-cols-[67%_33%]">
            <div className="resume-primary-col resume-sections-stack">
              {plan.primarySections.map((sec) => renderSection(sec, false))}
            </div>
            <aside className="resume-sidebar-col rounded-lg bg-[color:var(--r-surface)] p-4 border border-[color:var(--r-subtle-border)] resume-sections-stack self-start">
              {plan.sidebarSections.map((sec) => renderSection(sec, true))}
            </aside>
          </div>
        ) : (
          <div className="resume-sections-stack">
            {plan.primarySections.map((sec) => renderSection(sec, false))}
          </div>
        )}
      </div>

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} padded />
    </div>
  );
}

/* ============================================================================
 * 5. EXECUTIVE TEMPLATE (executive)
 * Refined senior-professional editorial aesthetic: framed masthead, prominent
 * Executive Summary surface, single or two-column adaptive.
 * ============================================================================ */
export function ExecutiveTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const getExecutiveHeading = (section: ResumeSectionId): string => {
    if (section === 'summary') return rb.sections.executiveSummary;
    if (section === 'activities_awards') return rb.sections.relevantAchievements;
    if (section === 'skills') return rb.sections.coreSkills;
    return rb.sections[section];
  };

  const renderSection = (section: ResumeSectionId, compact = false) => {
    if (section === 'summary') {
      return (
        <section
          key={section}
          data-resume-section={section}
          className="rounded-md border border-[color:var(--r-border)] bg-[color:var(--r-surface)] px-4 py-3.5 print:bg-white"
        >
          <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-accent-text)]">
            {getExecutiveHeading(section)}
          </h3>
          <p className="resume-body-text text-[13.5px] text-[#0F172A] break-words">
            {data.career_summary}
          </p>
        </section>
      );
    }

    return (
      <section
        key={section}
        data-resume-section={section}
        className={getSectionWrapperClass(section, referenceDisplayState)}
      >
        <h3 className="resume-section-heading border-b border-[color:var(--r-primary)]/30 pb-1 text-[11.5px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-primary)]">
          {getExecutiveHeading(section)}
        </h3>
        <div>
          {renderSectionBody(
            section,
            data,
            locale,
            'executive',
            referenceDisplayState,
            printableReferences,
            compact
          )}
        </div>
      </section>
    );
  };

  return (
    <div
      data-resume-template="executive"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root resume-sheet-pad bg-white text-[#0F172A] resume-sections-stack"
    >
      <header className="border-t-2 border-b border-[color:var(--r-primary)] py-4">
        {data.full_name && (
          <h2 className="resume-font-heading text-[28px] font-bold tracking-tight text-[color:var(--r-primary)] break-words">
            {data.full_name}
          </h2>
        )}
        {data.headline && (
          <p className="mt-1 text-[13.5px] font-semibold uppercase tracking-[0.1em] text-[color:var(--r-accent-text)] break-words">
            {data.headline}
          </p>
        )}
        {(contactItems.length > 0 || data.links.length > 0) && (
          <div className="mt-3 text-[12px] text-[#334155] flex flex-wrap gap-x-4 gap-y-1">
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
                className="text-[color:var(--r-primary)]"
              />
            ))}
          </div>
        )}
      </header>

      {plan.isTwoColumn && plan.sidebarSections.length > 0 ? (
        <div className="resume-two-col-adaptive grid grid-cols-1 gap-6 md:grid-cols-[67%_33%]">
          <div className="resume-primary-col resume-sections-stack">
            {plan.primarySections.map((sec) => renderSection(sec, false))}
          </div>
          <aside className="resume-sidebar-col border-t border-[color:var(--r-subtle-border)] pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5 resume-sections-stack">
            {plan.sidebarSections.map((sec) => renderSection(sec, true))}
          </aside>
        </div>
      ) : (
        <div className="resume-sections-stack">
          {plan.primarySections.map((sec) => renderSection(sec, false))}
        </div>
      )}

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} />
    </div>
  );
}

/* ============================================================================
 * 7. FRESH GRADUATE TEMPLATE (fresh_graduate)
 * Education-first structure tailored for current students, final-year students,
 * and early-career graduates. Single or two-column adaptive.
 * ============================================================================ */
export function FreshGraduateTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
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

  const renderSection = (section: ResumeSectionId, compact = false) => (
    <section
      key={section}
      data-resume-section={section}
      className={getSectionWrapperClass(section, referenceDisplayState)}
    >
      <h3 className="resume-section-heading flex items-center gap-2 border-b border-[color:var(--r-subtle-border)] pb-1.5 text-[12.5px] font-bold uppercase tracking-[0.08em] text-[color:var(--r-accent-text)]">
        <span>{getFreshHeading(section)}</span>
      </h3>
      <div>
        {renderSectionBody(
          section,
          data,
          locale,
          'fresh',
          referenceDisplayState,
          printableReferences,
          compact
        )}
      </div>
    </section>
  );

  return (
    <div
      data-resume-template="fresh_graduate"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root bg-white text-[#102536]"
    >
      <header className="bg-[color:var(--r-surface)] border-b border-[color:var(--r-border)] px-6 py-5 sm:px-9 sm:py-6 print:bg-white print:border-[#CBD5E1]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="resume-font-heading text-[24px] font-bold tracking-tight text-[color:var(--r-primary)] break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="mt-1 text-[14px] font-semibold text-[color:var(--r-accent-text)] break-words">
                {data.headline}
              </p>
            )}
          </div>
          {expectedGradLabel && (
            <p className="text-[12px] font-semibold text-[color:var(--r-primary)] border border-[color:var(--r-border)] bg-white px-2.5 py-1 rounded-md shrink-0 self-start">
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
                className="text-[color:var(--r-accent-text)]"
              />
            ))}
          </div>
        )}
      </header>

      <div className="resume-sheet-pad">
        {plan.isTwoColumn && plan.sidebarSections.length > 0 ? (
          <div className="resume-two-col-adaptive grid grid-cols-1 gap-6 md:grid-cols-[67%_33%]">
            <div className="resume-primary-col resume-sections-stack">
              {plan.primarySections.map((sec) => renderSection(sec, false))}
            </div>
            <aside className="resume-sidebar-col rounded-lg bg-[color:var(--r-surface)] p-4 border border-[color:var(--r-subtle-border)] resume-sections-stack self-start">
              {plan.sidebarSections.map((sec) => renderSection(sec, true))}
            </aside>
          </div>
        ) : (
          <div className="resume-sections-stack">
            {plan.primarySections.map((sec) => renderSection(sec, false))}
          </div>
        )}
      </div>

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} padded />
    </div>
  );
}

/* ============================================================================
 * 8. STEM / TECHNICAL TEMPLATE (stem_technical)
 * Technical professional aesthetic preserving IBM Plex Mono tabular headings
 * & technical metadata as a controlled template characteristic, while respecting
 * user colour theme, body font preset, spacing, ordering, and single/two-column layout.
 * ============================================================================ */
export function StemTechnicalTemplate({
  data,
  locale,
  effectivePrefs,
  printableReferences,
  referenceDisplayState,
}: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const contentVisible = getVisibleResumeSections(
    data,
    effectivePrefs.section_order,
    referenceDisplayState,
    printableReferences.length
  );
  const plan = planResumeLayoutSections(effectivePrefs, contentVisible);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);

  const getStemHeading = (section: ResumeSectionId): string => {
    if (section === 'skills') return rb.sections.technicalSkills;
    if (section === 'projects') return rb.sections.technicalProjects;
    return rb.sections[section];
  };

  const renderSection = (section: ResumeSectionId, idx: number, compact = false) => (
    <section
      key={section}
      data-resume-section={section}
      className={getSectionWrapperClass(section, referenceDisplayState)}
    >
      <div className="resume-section-heading flex items-baseline gap-2 border-b border-[color:var(--r-border)] pb-1">
        <span
          className="resume-font-mono text-[11px] font-semibold tabular-nums text-[color:var(--r-accent)]"
          aria-hidden="true"
        >
          {String(idx + 1).padStart(2, '0')}
        </span>
        <h3 className="resume-font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-[color:var(--r-primary)]">
          {getStemHeading(section)}
        </h3>
      </div>
      <div>
        {renderSectionBody(
          section,
          data,
          locale,
          'stem',
          referenceDisplayState,
          printableReferences,
          compact
        )}
      </div>
    </section>
  );

  return (
    <div
      data-resume-template="stem_technical"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root resume-sheet-pad bg-white text-[#102536] resume-sections-stack"
    >
      <header className="border-b-2 border-[color:var(--r-primary)] pb-4">
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
          {data.full_name && (
            <h2 className="resume-font-heading text-[23px] font-bold tracking-tight text-[color:var(--r-primary)] break-words">
              {data.full_name}
            </h2>
          )}
          {data.current_location && (
            <span className="resume-font-mono text-[11.5px] text-[#475569] shrink-0">
              {data.current_location}
            </span>
          )}
        </div>
        {data.headline && (
          <p className="mt-0.5 resume-font-mono text-[12.5px] font-medium text-[color:var(--r-accent-text)] break-words">
            {data.headline}
          </p>
        )}
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 resume-font-mono text-[11.5px] text-[#334155]">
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
              className="text-[color:var(--r-primary)]"
            />
          ))}
        </div>
      </header>

      {plan.isTwoColumn && plan.sidebarSections.length > 0 ? (
        <div className="resume-two-col-adaptive grid grid-cols-1 gap-6 md:grid-cols-[67%_33%]">
          <div className="resume-primary-col resume-sections-stack">
            {plan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </div>
          <aside className="resume-sidebar-col rounded-lg bg-[color:var(--r-surface)] p-4 border border-[color:var(--r-subtle-border)] resume-sections-stack self-start">
            {plan.sidebarSections.map((sec, idx) =>
              renderSection(sec, plan.primarySections.length + idx, true)
            )}
          </aside>
        </div>
      ) : (
        <div className="resume-sections-stack">
          {plan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </div>
      )}

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} />
    </div>
  );
}
