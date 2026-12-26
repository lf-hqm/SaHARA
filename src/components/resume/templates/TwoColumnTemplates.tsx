import React from 'react';
import {
  getVisibleResumeSections,
  hasResumeSectionContent,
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
  ResumeSidebarLinksList,
  ResumeSkillsBlock,
  type ResumeBlockVariant,
  type ResumeTemplateProps,
} from '../ResumeDocumentBlocks';

function renderPrimarySection(
  section: ResumeSectionId,
  data: SafeResumeDocumentData,
  locale: Locale,
  variant: ResumeBlockVariant,
  showcaseProjects = false
) {
  switch (section) {
    case 'summary':
      return (
        <p className="text-[13px] leading-[1.55] text-[#1E293B] break-words">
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
          showcase={showcaseProjects}
        />
      );
    case 'activities_awards':
      return (
        <ResumeActivitiesList items={data.activities_awards} locale={locale} variant={variant} />
      );
    case 'references':
      return <ResumeReferencesBlock locale={locale} variant={variant} />;
    default:
      return null;
  }
}

/* ============================================================================
 * 3. MODERN TEMPLATE (modern)
 * Contemporary two-column layout: subtle slate-teal left sidebar for Contact,
 * Links, Skills, Languages, Certifications; spacious right primary column for
 * Candidate Identity, Summary, Experience, Education, Projects, Activities.
 * Print-safe: clean column proportion on screen and controlled flow in print.
 * ============================================================================ */
export function ModernTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const primaryOrder: readonly ResumeSectionId[] = [
    'summary',
    'experience',
    'education',
    'projects',
    'activities_awards',
    'references',
  ];
  const primarySections = getVisibleResumeSections(data, primaryOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);
  const hasSkills = hasResumeSectionContent(data, 'skills');
  const hasLanguages = hasResumeSectionContent(data, 'languages');
  const hasCerts = hasResumeSectionContent(data, 'certifications');

  return (
    <div
      data-resume-template="modern"
      className="resume-two-col-modern bg-white text-[#102536] font-sans grid grid-cols-1 md:grid-cols-[31%_69%]"
    >
      {/* Secondary Sidebar Column */}
      <aside className="resume-sidebar-col bg-[#F3F8F8] border-b border-[#DCE7E6] md:border-b-0 md:border-r p-6 sm:p-7 space-y-5">
        {contactItems.length > 0 && (
          <section data-resume-section="contact" className="space-y-1.5">
            <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[#006B63]">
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
          <section data-resume-section="links" className="space-y-1.5">
            <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[#006B63]">
              {rb.sections.links}
            </h3>
            <ResumeSidebarLinksList links={data.links} />
          </section>
        )}

        {hasSkills && (
          <section data-resume-section="skills" className="space-y-2">
            <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[#006B63]">
              {rb.sections.skills}
            </h3>
            <ResumeSkillsBlock skills={data.skills} locale={locale} variant="modern" compact />
          </section>
        )}

        {hasLanguages && (
          <section data-resume-section="languages" className="space-y-1.5">
            <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[#006B63]">
              {rb.sections.languages}
            </h3>
            <ResumeLanguagesBlock languages={data.languages} variant="modern" compact />
          </section>
        )}

        {hasCerts && (
          <section data-resume-section="certifications" className="space-y-2">
            <h3 className="resume-section-heading text-[11px] font-bold uppercase tracking-[0.14em] text-[#006B63]">
              {rb.sections.certifications}
            </h3>
            <ResumeCertificationsList
              items={data.certifications}
              locale={locale}
              variant="modern"
              compact
            />
          </section>
        )}
      </aside>

      {/* Primary Column */}
      <div className="resume-primary-col p-6 sm:p-9 space-y-6">
        <header className="pb-4 border-b border-[#DFE5EB]">
          {data.full_name && (
            <h2 className="text-[26px] font-extrabold tracking-tight text-[#0D2942] break-words">
              {data.full_name}
            </h2>
          )}
          {data.headline && (
            <p className="mt-1 text-[14.5px] font-semibold text-[#008278] break-words">
              {data.headline}
            </p>
          )}
          <div className="mt-3 h-[3px] w-12 bg-[#008278]" aria-hidden="true" />
        </header>

        {primarySections.map((section) => (
          <section key={section} data-resume-section={section} className="space-y-2.5">
            <h3 className="resume-section-heading text-[12px] font-bold uppercase tracking-[0.12em] text-[#0D2942]">
              {rb.sections[section]}
            </h3>
            <div>{renderPrimarySection(section, data, locale, 'modern')}</div>
          </section>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * 6. CREATIVE TEMPLATE (creative)
 * Portfolio-oriented layout without photos: bold asymmetric editorial header
 * with teal top band, wide left column spotlighting Selected Projects first,
 * and right rail highlighting Portfolio & Links, Core Skills, Languages, Certs.
 * ============================================================================ */
export function CreativeTemplate({ data, locale }: ResumeTemplateProps) {
  const rb = TRANSLATIONS[locale].resumeBuilder;
  const primaryOrder: readonly ResumeSectionId[] = [
    'summary',
    'projects',
    'experience',
    'education',
    'activities_awards',
    'references',
  ];
  const primarySections = getVisibleResumeSections(data, primaryOrder);
  const contactItems = [data.email, data.phone, data.current_location].filter(Boolean);
  const hasSkills = hasResumeSectionContent(data, 'skills');
  const hasLanguages = hasResumeSectionContent(data, 'languages');
  const hasCerts = hasResumeSectionContent(data, 'certifications');

  const getCreativeHeading = (section: ResumeSectionId): string => {
    if (section === 'summary') return rb.sections.careerProfile;
    if (section === 'projects') return rb.sections.selectedProjects;
    return rb.sections[section];
  };

  return (
    <div
      data-resume-template="creative"
      className="bg-white text-[#102536] font-sans"
    >
      {/* Top Geometric Accent Masthead (No photo) */}
      <div className="h-2 w-full bg-[#008278] print:hidden" aria-hidden="true" />
      <header className="px-6 pt-6 pb-5 sm:px-9 sm:pt-7 sm:pb-6 border-b border-[#DFE5EB] print:border-t-[3px] print:border-t-[#0D2942] print:px-1 print:pt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {data.full_name && (
              <h2 className="text-[28px] font-extrabold tracking-tight text-[#0D2942] leading-tight break-words">
                {data.full_name}
              </h2>
            )}
            {data.headline && (
              <p className="mt-1 text-[15px] font-semibold text-[#006B63] break-words">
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
      </header>

      <div className="resume-two-col-creative grid grid-cols-1 md:grid-cols-[68%_32%]">
        {/* Wide Portfolio / Projects-Forward Primary Column */}
        <div className="resume-primary-col p-6 sm:p-9 space-y-6">
          {primarySections.map((section) => (
            <section key={section} data-resume-section={section} className="space-y-2.5">
              <div className="resume-section-heading flex items-center gap-2.5">
                <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#0D2942]">
                  {getCreativeHeading(section)}
                </h3>
                <span className="h-[2px] w-6 bg-[#008278]" aria-hidden="true" />
              </div>
              <div>
                {renderPrimarySection(
                  section,
                  data,
                  locale,
                  'creative',
                  section === 'projects'
                )}
              </div>
            </section>
          ))}
        </div>

        {/* Right Portfolio Rail */}
        <aside className="resume-sidebar-col bg-[#F8FAFC] border-t border-[#DFE5EB] md:border-t-0 md:border-l p-6 sm:p-7 space-y-5">
          {data.links.length > 0 && (
            <section data-resume-section="links" className="space-y-2">
              <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#0D2942]">
                {rb.sections.portfolioLinks}
              </h3>
              <ResumeSidebarLinksList links={data.links} />
            </section>
          )}

          {hasSkills && (
            <section data-resume-section="skills" className="space-y-2">
              <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#0D2942]">
                {rb.sections.coreSkills}
              </h3>
              <ResumeSkillsBlock skills={data.skills} locale={locale} variant="creative" compact />
            </section>
          )}

          {hasLanguages && (
            <section data-resume-section="languages" className="space-y-1.5">
              <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#0D2942]">
                {rb.sections.languages}
              </h3>
              <ResumeLanguagesBlock languages={data.languages} variant="creative" compact />
            </section>
          )}

          {hasCerts && (
            <section data-resume-section="certifications" className="space-y-2">
              <h3 className="resume-section-heading text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#0D2942]">
                {rb.sections.certifications}
              </h3>
              <ResumeCertificationsList
                items={data.certifications}
                locale={locale}
                variant="creative"
                compact
              />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
