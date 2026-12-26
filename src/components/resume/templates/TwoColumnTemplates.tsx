import React from 'react';
import {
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
  ResumeSidebarLinksList,
  ResumeSkillsBlock,
  type ResumeBlockVariant,
  type ResumeTemplateProps,
} from '../ResumeDocumentBlocks';

function renderTemplateSectionBody(
  section: ResumeSectionId,
  data: SafeResumeDocumentData,
  locale: Locale,
  variant: ResumeBlockVariant,
  referenceDisplayState: EffectiveReferenceDisplayState,
  printableReferences: SafePrintableReferenceItem[],
  options: { compact?: boolean; showcaseProjects?: boolean } = {}
) {
  switch (section) {
    case 'summary':
      return (
        <p className="resume-body-text text-[13px] text-[#1E293B] break-words">
          {data.career_summary}
        </p>
      );
    case 'experience':
      return (
        <ResumeExperienceList items={data.work_experiences} locale={locale} variant={variant} />
      );
    case 'education':
      return <ResumeEducationList items={data.education} locale={locale} variant={variant} />;
    case 'projects':
      return (
        <ResumeProjectsList
          items={data.projects}
          locale={locale}
          variant={variant}
          showcase={Boolean(options.showcaseProjects)}
        />
      );
    case 'skills':
      return (
        <ResumeSkillsBlock
          skills={data.skills}
          locale={locale}
          variant={variant}
          compact={Boolean(options.compact)}
        />
      );
    case 'certifications':
      return (
        <ResumeCertificationsList
          items={data.certifications}
          locale={locale}
          variant={variant}
          compact={Boolean(options.compact)}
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
          compact={Boolean(options.compact)}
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
 * 3. MODERN TEMPLATE (modern)
 * Contemporary two-column default with subtle themed left sidebar for Contact,
 * Links, Skills, Languages, Certifications; adapts cleanly to single-column when
 * requested while preserving its crisp accent header and hierarchy.
 * ============================================================================ */
export function ModernTemplate({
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

  if (!plan.isTwoColumn) {
    return (
      <div
        data-resume-template="modern"
        data-layout-mode="single_column"
        className="resume-sheet-root resume-sheet-pad bg-white text-[#102536] resume-sections-stack"
      >
        <header className="pb-4 border-b border-[color:var(--r-subtle-border)]">
          {data.full_name && (
            <h2 className="resume-font-heading text-[26px] font-extrabold tracking-tight text-[color:var(--r-primary)] break-words">
              {data.full_name}
            </h2>
          )}
          {data.headline && (
            <p className="mt-1 text-[14.5px] font-semibold text-[color:var(--r-accent-text)] break-words">
              {data.headline}
            </p>
          )}
          <div className="mt-2.5 h-[3px] w-12 bg-[color:var(--r-accent)]" aria-hidden="true" />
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

        {plan.primarySections.map((section) => (
          <section
            key={section}
            data-resume-section={section}
            className={getSectionWrapperClass(section, referenceDisplayState)}
          >
            <h3 className="resume-section-heading text-[12px] font-bold uppercase tracking-[0.12em] text-[color:var(--r-primary)]">
              {rb.sections[section]}
            </h3>
            <div>
              {renderTemplateSectionBody(
                section,
                data,
                locale,
                'modern',
                referenceDisplayState,
                printableReferences
              )}
            </div>
          </section>
        ))}

        <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} />
      </div>
    );
  }

  return (
    <div
      data-resume-template="modern"
      data-layout-mode="two_column"
      className="resume-sheet-root bg-white text-[#102536]"
    >
      <div className="resume-two-col-modern grid grid-cols-1 md:grid-cols-[31%_69%]">
        {/* Secondary Sidebar Column */}
        <aside className="resume-sidebar-col bg-[color:var(--r-surface)] border-b border-[color:var(--r-subtle-border)] md:border-b-0 md:border-r p-5 sm:p-7 resume-sections-stack">
          {contactItems.length > 0 && (
            <section data-resume-section="contact">
              <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-accent-text)]">
                {rb.sections.contact}
              </h3>
              <ul className="space-y-1 text-[12.5px] text-[#1E293B]">
                {contactItems.map((item) => (
                  <li key={item} className="break-words">
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.links.length > 0 && (
            <section data-resume-section="links">
              <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-accent-text)]">
                {rb.sections.links}
              </h3>
              <ResumeSidebarLinksList links={data.links} />
            </section>
          )}

          {plan.sidebarSections.map((section) => (
            <section key={section} data-resume-section={section}>
              <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[color:var(--r-accent-text)]">
                {rb.sections[section]}
              </h3>
              <div>
                {renderTemplateSectionBody(
                  section,
                  data,
                  locale,
                  'modern',
                  referenceDisplayState,
                  printableReferences,
                  { compact: true }
                )}
              </div>
            </section>
          ))}
        </aside>

        {/* Primary Column */}
        <div className="resume-primary-col resume-sheet-pad resume-sections-stack">
          <header className="pb-4 border-b border-[color:var(--r-subtle-border)]">
            {data.full_name && (
              <h2 className="resume-font-heading text-[26px] font-extrabold tracking-tight text-[color:var(--r-primary)] break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="mt-1 text-[14.5px] font-semibold text-[color:var(--r-accent-text)] break-words">
                {data.headline}
              </p>
            )}
            <div className="mt-3 h-[3px] w-12 bg-[color:var(--r-accent)]" aria-hidden="true" />
          </header>

          {plan.primarySections.map((section) => (
            <section
              key={section}
              data-resume-section={section}
              className={getSectionWrapperClass(section, referenceDisplayState)}
            >
              <h3 className="resume-section-heading text-[12px] font-bold uppercase tracking-[0.12em] text-[color:var(--r-primary)]">
                {rb.sections[section]}
              </h3>
              <div>
                {renderTemplateSectionBody(
                  section,
                  data,
                  locale,
                  'modern',
                  referenceDisplayState,
                  printableReferences
                )}
              </div>
            </section>
          ))}
        </div>
      </div>

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} padded />
    </div>
  );
}

/* ============================================================================
 * 6. CREATIVE TEMPLATE (creative)
 * Portfolio-oriented layout without photos: bold asymmetric editorial header
 * with themed top band, project showcase cards, wide left primary column and
 * right portfolio rail; adapts cleanly to single-column when requested.
 * ============================================================================ */
export function CreativeTemplate({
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

  const getCreativeHeading = (section: ResumeSectionId): string => {
    if (section === 'summary') return rb.sections.careerProfile;
    if (section === 'projects') return rb.sections.selectedProjects;
    if (section === 'skills') return rb.sections.coreSkills;
    return rb.sections[section];
  };

  return (
    <div
      data-resume-template="creative"
      data-layout-mode={plan.isTwoColumn ? 'two_column' : 'single_column'}
      className="resume-sheet-root bg-white text-[#102536]"
    >
      {/* Top Geometric Accent Masthead (No photo) */}
      <div className="h-2 w-full bg-[color:var(--r-accent)] print:hidden" aria-hidden="true" />
      <header className="px-6 pt-5 pb-4 sm:px-9 sm:pt-6 sm:pb-5 border-b border-[color:var(--r-subtle-border)] print:border-t-[3px] print:border-t-[color:var(--r-primary)] print:px-1 print:pt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="resume-font-heading text-[28px] font-extrabold tracking-tight text-[color:var(--r-primary)] leading-tight break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="mt-1 text-[15px] font-semibold text-[color:var(--r-accent-text)] break-words">
                {data.headline}
              </p>
            )}
          </div>
          {contactItems.length > 0 && (
            <p className="text-[12px] text-[#475569] sm:text-right break-words">
              {contactItems.join(' · ')}
            </p>
          )}
        </div>
        {!plan.isTwoColumn && data.links.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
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

      {plan.isTwoColumn ? (
        <div className="resume-two-col-creative grid grid-cols-1 md:grid-cols-[68%_32%]">
          {/* Wide Portfolio / Projects-Forward Primary Column */}
          <div className="resume-primary-col resume-sheet-pad resume-sections-stack">
            {plan.primarySections.map((section) => (
              <section
                key={section}
                data-resume-section={section}
                className={getSectionWrapperClass(section, referenceDisplayState)}
              >
                <div className="resume-section-heading flex items-center gap-2.5">
                  <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[color:var(--r-primary)]">
                    {getCreativeHeading(section)}
                  </h3>
                  <span className="h-[2px] w-6 bg-[color:var(--r-accent)]" aria-hidden="true" />
                </div>
                <div>
                  {renderTemplateSectionBody(
                    section,
                    data,
                    locale,
                    'creative',
                    referenceDisplayState,
                    printableReferences,
                    { showcaseProjects: section === 'projects' }
                  )}
                </div>
              </section>
            ))}
          </div>

          {/* Right Portfolio Rail */}
          <aside className="resume-sidebar-col bg-[color:var(--r-surface)] border-t border-[color:var(--r-subtle-border)] md:border-t-0 md:border-l p-5 sm:p-7 resume-sections-stack">
            {data.links.length > 0 && (
              <section data-resume-section="links">
                <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[color:var(--r-primary)]">
                  {rb.sections.portfolioLinks}
                </h3>
                <ResumeSidebarLinksList links={data.links} />
              </section>
            )}

            {plan.sidebarSections.map((section) => (
              <section key={section} data-resume-section={section}>
                <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[color:var(--r-primary)]">
                  {getCreativeHeading(section)}
                </h3>
                <div>
                  {renderTemplateSectionBody(
                    section,
                    data,
                    locale,
                    'creative',
                    referenceDisplayState,
                    printableReferences,
                    { compact: true }
                  )}
                </div>
              </section>
            ))}
          </aside>
        </div>
      ) : (
        <div className="resume-sheet-pad resume-sections-stack">
          {plan.primarySections.map((section) => (
            <section
              key={section}
              data-resume-section={section}
              className={getSectionWrapperClass(section, referenceDisplayState)}
            >
              <div className="resume-section-heading flex items-center gap-2.5">
                <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[color:var(--r-primary)]">
                  {getCreativeHeading(section)}
                </h3>
                <span className="h-[2px] w-6 bg-[color:var(--r-accent)]" aria-hidden="true" />
              </div>
              <div>
                {renderTemplateSectionBody(
                  section,
                  data,
                  locale,
                  'creative',
                  referenceDisplayState,
                  printableReferences,
                  { showcaseProjects: section === 'projects' }
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      <ResumeBrandingFooter effectivePrefs={effectivePrefs} locale={locale} padded />
    </div>
  );
}
