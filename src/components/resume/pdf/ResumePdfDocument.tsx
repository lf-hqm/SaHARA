import React from 'react';
import { Document, Link, Page, Text, View } from '@react-pdf/renderer';
import type { ResumeSectionId } from '../../../shared/profileContracts';
import { formatResumeYearMonth } from '../../../shared/resumeBuilder';
import type { ResumePdfDocumentModel } from '../../../shared/resumePdfModel';
import { TRANSLATIONS } from '../../../shared/i18n';
import { resolvePdfFontFamily } from './pdfFonts';
import {
  getSectionHeadingMinPresenceAhead,
  PdfBrandingFooter,
  PdfSafeLink,
  PdfSectionBody,
  PdfSidebarLinks,
  shouldKeepSectionAtomic,
  type PdfTemplateVariant,
} from './ResumePdfSections';

/**
 * SaHARA — Step 5G All Eight Distinct Direct-PDF Resume Templates.
 *
 * Implements working, selectable-text PDF rendering for every approved template ID:
 * - ats_friendly
 * - classic
 * - modern
 * - professional
 * - executive
 * - creative
 * - fresh_graduate
 * - stem_technical
 *
 * Consumes ONLY the strictly projected `ResumePdfDocumentModel` (zero raw DB records,
 * zero internal IDs, zero consent timestamps, zero photographs).
 */

function getTemplateSectionHeading(
  templateId: ResumePdfDocumentModel['templateId'],
  section: ResumeSectionId,
  docLanguage: ResumePdfDocumentModel['docLanguage']
): string {
  const rb = TRANSLATIONS[docLanguage].resumeBuilder;
  if (templateId === 'executive') {
    if (section === 'summary') return rb.sections.executiveSummary;
    if (section === 'activities_awards') return rb.sections.relevantAchievements;
    if (section === 'skills') return rb.sections.coreSkills;
  } else if (templateId === 'creative') {
    if (section === 'summary') return rb.sections.careerProfile;
    if (section === 'projects') return rb.sections.selectedProjects;
    if (section === 'skills') return rb.sections.coreSkills;
  } else if (templateId === 'fresh_graduate') {
    if (section === 'summary') return rb.sections.careerProfile;
    if (section === 'experience') return rb.sections.internshipsAndExperience;
    if (section === 'projects') return rb.sections.academicProjects;
    if (section === 'activities_awards') return rb.sections.leadershipActivities;
  } else if (templateId === 'stem_technical') {
    if (section === 'skills') return rb.sections.technicalSkills;
    if (section === 'projects') return rb.sections.technicalProjects;
  }
  return rb.sections[section];
}

function getContactItems(model: ResumePdfDocumentModel): string[] {
  return [model.data.email, model.data.phone, model.data.current_location].filter(Boolean);
}

// ============================================================================
// 1. ATS-FRIENDLY PDF TEMPLATE
// Strict single column, neutral charcoal/black ink, plain headings, pipe-separated
// contact/links, zero branding, zero decorative icons/sidebars/bars.
// ============================================================================
function AtsFriendlyPdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#171717',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX,
      }}
    >
      <View
        wrap={false}
        style={{
          borderBottomWidth: 1,
          borderBottomColor: '#171717',
          paddingBottom: 9,
          marginBottom: spacing.sectionGap,
        }}
      >
        {data.full_name ? (
          <Text
            style={{
              fontFamily: headingFont,
              fontSize: 18,
              fontWeight: 700,
              color: '#171717',
            }}
          >
            {data.full_name}
          </Text>
        ) : null}
        {data.headline ? (
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: 10.5,
              color: '#262626',
              marginTop: 2,
            }}
          >
            {data.headline}
          </Text>
        ) : null}
        {contactItems.length > 0 ? (
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: spacing.metaFontSize + 0.3,
              color: '#262626',
              marginTop: 5,
            }}
          >
            {contactItems.join(' | ')}
          </Text>
        ) : null}
        {data.links.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              columnGap: 12,
              rowGap: 2,
              marginTop: 3.5,
            }}
          >
            {data.links.map((link) => (
              <PdfSafeLink
                key={link.url}
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                plainTextUrl
                color="#171717"
                fontSize={spacing.metaFontSize}
                fontFamily={bodyFont}
              />
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.primarySections.map((section, idx) => (
        <View
          key={section}
          wrap={!shouldKeepSectionAtomic(section, model)}
          style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
        >
          <View
            wrap={false}
            minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model)}
            style={{
              borderBottomWidth: 0.9,
              borderBottomColor: '#171717',
              paddingBottom: 2.5,
              marginBottom: spacing.headingMb,
            }}
          >
            <Text
              style={{
                fontFamily: headingFont,
                fontSize: 9.8,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: 0.25,
                color: '#171717',
              }}
            >
              {getTemplateSectionHeading('ats_friendly', section, model.docLanguage)}
            </Text>
          </View>
          <PdfSectionBody section={section} model={model} variant="ats" />
        </View>
      ))}
    </Page>
  );
}

// ============================================================================
// 2. CLASSIC PDF TEMPLATE
// Centred editorial candidate header, horizontal hairline section dividers,
// serif-oriented presentation, single or adaptive two-column support.
// ============================================================================
function ClassicPdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderSection = (section: ResumeSectionId, idx: number, compact = false) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
    >
      <View
        wrap={false}
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, compact)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: spacing.headingMb,
        }}
      >
        <Text
          style={{
            fontFamily: headingFont,
            fontSize: 9.4,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.25,
            color: theme.primary,
            marginRight: 8,
          }}
        >
          {getTemplateSectionHeading('classic', section, model.docLanguage)}
        </Text>
        <View style={{ flex: 1, height: 0.75, backgroundColor: theme.border }} />
      </View>
      <PdfSectionBody section={section} model={model} variant="classic" options={{ compact }} />
    </View>
  );

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#1E293B',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX,
      }}
    >
      <View
        wrap={false}
        style={{
          borderBottomWidth: 1.6,
          borderBottomColor: theme.primary,
          paddingBottom: 11,
          marginBottom: spacing.sectionGap,
          alignItems: 'center',
        }}
      >
        {data.full_name ? (
          <Text
            style={{
              fontFamily: headingFont,
              fontSize: 20,
              fontWeight: 700,
              color: theme.primary,
              textAlign: 'center',
            }}
          >
            {data.full_name}
          </Text>
        ) : null}
        {data.headline ? (
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: 10.8,
              fontStyle: 'italic',
              color: theme.accentText,
              marginTop: 2.5,
              textAlign: 'center',
            }}
          >
            {data.headline}
          </Text>
        ) : null}
        {contactItems.length > 0 ? (
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: spacing.metaFontSize + 0.2,
              color: '#334155',
              marginTop: 6,
              textAlign: 'center',
            }}
          >
            {contactItems.join('  •  ')}
          </Text>
        ) : null}
        {data.links.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              columnGap: 12,
              rowGap: 2,
              marginTop: 3.5,
            }}
          >
            {data.links.map((link) => (
              <PdfSafeLink
                key={link.url}
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                color={theme.primary}
                fontSize={spacing.metaFontSize}
                fontFamily={bodyFont}
              />
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.isTwoColumn && layoutPlan.sidebarSections.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ width: '66%', paddingRight: 14 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </View>
          <View
            style={{
              width: '34%',
              paddingLeft: 12,
              borderLeftWidth: 0.75,
              borderLeftColor: theme.subtleBorder,
            }}
          >
            {layoutPlan.sidebarSections.map((sec, idx) => renderSection(sec, idx, true))}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 3. MODERN PDF TEMPLATE
// Left tinted sidebar (Contact, Links, Skills, Languages, Certifications) +
// bold accent primary column; adapts cleanly to single-column when selected.
// ============================================================================
function ModernPdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const rb = TRANSLATIONS[model.docLanguage].resumeBuilder;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderPrimarySection = (section: ResumeSectionId, idx: number) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
    >
      <Text
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model)}
        style={{
          fontFamily: headingFont,
          fontSize: 9.4,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: 0.25,
          color: theme.primary,
          marginBottom: spacing.headingMb,
        }}
      >
        {getTemplateSectionHeading('modern', section, model.docLanguage)}
      </Text>
      <PdfSectionBody section={section} model={model} variant="modern" />
    </View>
  );

  if (!layoutPlan.isTwoColumn) {
    return (
      <Page
        size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
        style={{
          backgroundColor: '#FFFFFF',
          color: '#102536',
          fontFamily: bodyFont,
          paddingTop: spacing.pagePadTop,
          paddingBottom: spacing.pagePadBottom,
          paddingHorizontal: spacing.pagePadX,
        }}
      >
        <View
          wrap={false}
          style={{
            borderBottomWidth: 0.9,
            borderBottomColor: theme.subtleBorder,
            paddingBottom: 10,
            marginBottom: spacing.sectionGap,
          }}
        >
          {data.full_name ? (
            <Text
              style={{
                fontFamily: headingFont,
                fontSize: 20,
                fontWeight: 700,
                color: theme.primary,
              }}
            >
              {data.full_name}
            </Text>
          ) : null}
          {data.headline ? (
            <Text
              style={{
                fontFamily: bodyFont,
                fontSize: 10.6,
                fontWeight: 700,
                color: theme.accentText,
                marginTop: 2,
              }}
            >
              {data.headline}
            </Text>
          ) : null}
          <View
            style={{
              width: 38,
              height: 2.5,
              backgroundColor: theme.accent,
              marginTop: 6,
            }}
          />
          {contactItems.length > 0 || data.links.length > 0 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 7 }}>
              {contactItems.map((item, idx) => (
                <Text
                  key={item}
                  style={{
                    fontFamily: bodyFont,
                    fontSize: spacing.metaFontSize,
                    color: '#334155',
                    marginRight: 10,
                    marginBottom: 2,
                  }}
                >
                  {idx > 0 ? `•  ${item}` : item}
                </Text>
              ))}
              {data.links.map((link) => (
                <View key={link.url} style={{ marginRight: 10, marginBottom: 2 }}>
                  <PdfSafeLink
                    href={link.url}
                    label={link.label}
                    displayUrl={link.displayUrl}
                    color={theme.accentText}
                    fontSize={spacing.metaFontSize}
                    fontFamily={bodyFont}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </View>

        {layoutPlan.primarySections.map((sec, idx) => renderPrimarySection(sec, idx))}
        <PdfBrandingFooter model={model} />
      </Page>
    );
  }

  // Two-column Modern layout: left tinted sidebar (31%) + main column (69%)
  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#102536',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop - 6,
        paddingBottom: spacing.pagePadBottom - 4,
        paddingHorizontal: spacing.pagePadX - 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {/* Left Sidebar Column (31%) */}
        <View
          style={{
            width: '31%',
            backgroundColor: theme.lightSurface,
            borderRightWidth: 0.9,
            borderRightColor: theme.subtleBorder,
            borderRadius: 4,
            padding: 12,
          }}
        >
          {contactItems.length > 0 ? (
            <View wrap={false}>
              <Text
                style={{
                  fontFamily: headingFont,
                  fontSize: 8.2,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 0.25,
                  color: theme.accentText,
                  marginBottom: 4,
                }}
              >
                {rb.sections.contact}
              </Text>
              {contactItems.map((item) => (
                <Text
                  key={item}
                  style={{
                    fontFamily: bodyFont,
                    fontSize: Math.max(8.0, spacing.metaFontSize - 0.2),
                    lineHeight: 1.38,
                    color: '#1E293B',
                    marginBottom: 2,
                  }}
                >
                  {item}
                </Text>
              ))}
            </View>
          ) : null}

          {data.links.length > 0 ? (
            <View wrap={data.links.length > 3} style={{ marginTop: spacing.sectionGap - 2 }}>
              <Text
                minPresenceAhead={36}
                style={{
                  fontFamily: headingFont,
                  fontSize: 8.2,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 0.25,
                  color: theme.accentText,
                  marginBottom: 4,
                }}
              >
                {rb.sections.links}
              </Text>
              <PdfSidebarLinks links={data.links} model={model} />
            </View>
          ) : null}

          {layoutPlan.sidebarSections.map((section) => (
            <View key={section} style={{ marginTop: spacing.sectionGap - 1 }}>
              <Text
                minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, true)}
                style={{
                  fontFamily: headingFont,
                  fontSize: 8.2,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: 0.25,
                  color: theme.accentText,
                  marginBottom: Math.max(4, spacing.headingMb - 1),
                }}
              >
                {getTemplateSectionHeading('modern', section, model.docLanguage)}
              </Text>
              <PdfSectionBody
                section={section}
                model={model}
                variant="modern"
                options={{ compact: true }}
              />
            </View>
          ))}
        </View>

        {/* Primary Right Column (69%) */}
        <View style={{ width: '69%', paddingLeft: 16, paddingTop: 2 }}>
          <View
            wrap={false}
            style={{
              borderBottomWidth: 0.9,
              borderBottomColor: theme.subtleBorder,
              paddingBottom: 10,
              marginBottom: spacing.sectionGap,
            }}
          >
            {data.full_name ? (
              <Text
                style={{
                  fontFamily: headingFont,
                  fontSize: 20,
                  fontWeight: 700,
                  color: theme.primary,
                }}
              >
                {data.full_name}
              </Text>
            ) : null}
            {data.headline ? (
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: theme.accentText,
                  marginTop: 2,
                }}
              >
                {data.headline}
              </Text>
            ) : null}
            <View
              style={{
                width: 38,
                height: 2.5,
                backgroundColor: theme.accent,
                marginTop: 7,
              }}
            />
          </View>

          {layoutPlan.primarySections.map((sec, idx) => renderPrimarySection(sec, idx))}
        </View>
      </View>

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 4. PROFESSIONAL PDF TEMPLATE
// Full-width corporate themed header banner with white typography, accent base
// rule, right-aligned contact metadata, and crisp structured sections.
// ============================================================================
function ProfessionalPdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderSection = (section: ResumeSectionId, idx: number, compact = false) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
    >
      <View
        wrap={false}
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, compact)}
        style={{
          borderBottomWidth: 0.9,
          borderBottomColor: theme.border,
          paddingBottom: 3,
          marginBottom: spacing.headingMb,
        }}
      >
        <Text
          style={{
            fontFamily: headingFont,
            fontSize: 9.4,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.25,
            color: theme.primary,
          }}
        >
          {getTemplateSectionHeading('professional', section, model.docLanguage)}
        </Text>
      </View>
      <PdfSectionBody
        section={section}
        model={model}
        variant="professional"
        options={{ compact }}
      />
    </View>
  );

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#1E293B',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop - 6,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX - 4,
      }}
    >
      {/* Corporate Header Banner */}
      <View
        wrap={false}
        style={{
          backgroundColor: theme.headerBg,
          borderBottomWidth: 2.5,
          borderBottomColor: theme.accent,
          borderRadius: 4,
          paddingVertical: 15,
          paddingHorizontal: 18,
          marginBottom: spacing.sectionGap,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
          }}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            {data.full_name ? (
              <Text
                style={{
                  fontFamily: headingFont,
                  fontSize: 19,
                  fontWeight: 700,
                  color: theme.headerText,
                }}
              >
                {data.full_name}
              </Text>
            ) : null}
            {data.headline ? (
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: 10.4,
                  fontWeight: 700,
                  color: theme.headerMuted,
                  marginTop: 2.5,
                }}
              >
                {data.headline}
              </Text>
            ) : null}
          </View>
          {contactItems.length > 0 ? (
            <View style={{ alignItems: 'flex-end', maxWidth: '42%' }}>
              {contactItems.map((item) => (
                <Text
                  key={item}
                  style={{
                    fontFamily: bodyFont,
                    fontSize: spacing.metaFontSize,
                    color: theme.headerLink,
                    textAlign: 'right',
                    marginBottom: 1.5,
                  }}
                >
                  {item}
                </Text>
              ))}
            </View>
          ) : null}
        </View>

        {data.links.length > 0 ? (
          <View
            style={{
              marginTop: 8,
              paddingTop: 6,
              borderTopWidth: 0.6,
              borderTopColor: theme.headerMuted,
              flexDirection: 'row',
              flexWrap: 'wrap',
            }}
          >
            {data.links.map((link) => (
              <View key={link.url} style={{ marginRight: 12, marginBottom: 2 }}>
                <Link
                  src={link.url}
                  style={{
                    fontFamily: bodyFont,
                    fontSize: Math.max(7.8, spacing.metaFontSize - 0.3),
                    color: theme.headerText,
                    textDecoration: 'underline',
                  }}
                >
                  {`${link.label} (${link.displayUrl})`}
                </Link>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.isTwoColumn && layoutPlan.sidebarSections.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ width: '66%', paddingRight: 14 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </View>
          <View
            style={{
              width: '34%',
              backgroundColor: theme.lightSurface,
              borderWidth: 0.75,
              borderColor: theme.subtleBorder,
              borderRadius: 4,
              padding: 10,
            }}
          >
            {layoutPlan.sidebarSections.map((sec, idx) => renderSection(sec, idx, true))}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 5. EXECUTIVE PDF TEMPLATE
// Framed editorial masthead (2pt top + 0.75pt bottom rule), prominent Executive
// Summary callout panel, leadership & achievements emphasis.
// ============================================================================
function ExecutivePdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderSection = (section: ResumeSectionId, idx: number, compact = false) => {
    if (section === 'summary') {
      return (
        <View
          key={section}
          style={{
            marginTop: idx === 0 ? 0 : spacing.sectionGap,
            backgroundColor: theme.lightSurface,
            borderWidth: 0.8,
            borderColor: theme.border,
            borderRadius: 4,
            paddingVertical: 9,
            paddingHorizontal: 11,
          }}
        >
          <Text
            minPresenceAhead={getSectionHeadingMinPresenceAhead('summary', model, compact)}
            style={{
              fontFamily: headingFont,
              fontSize: 8.6,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.25,
              color: theme.accentText,
              marginBottom: Math.max(3, spacing.headingMb - 1),
            }}
          >
            {getTemplateSectionHeading('executive', section, model.docLanguage)}
          </Text>
          <PdfSectionBody section={section} model={model} variant="executive" />
        </View>
      );
    }

    return (
      <View
        key={section}
        wrap={!shouldKeepSectionAtomic(section, model)}
        style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
      >
        <View
          wrap={false}
          minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, compact)}
          style={{
            borderBottomWidth: 0.75,
            borderBottomColor: theme.primary,
            paddingBottom: 2.5,
            marginBottom: spacing.headingMb,
          }}
        >
          <Text
            style={{
              fontFamily: headingFont,
              fontSize: 9.2,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.25,
              color: theme.primary,
            }}
          >
            {getTemplateSectionHeading('executive', section, model.docLanguage)}
          </Text>
        </View>
        <PdfSectionBody
          section={section}
          model={model}
          variant="executive"
          options={{ compact }}
        />
      </View>
    );
  };

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX,
      }}
    >
      <View
        wrap={false}
        style={{
          borderTopWidth: 2,
          borderTopColor: theme.primary,
          borderBottomWidth: 0.8,
          borderBottomColor: theme.primary,
          paddingVertical: 11,
          marginBottom: spacing.sectionGap,
        }}
      >
        {data.full_name ? (
          <Text
            style={{
              fontFamily: headingFont,
              fontSize: 21,
              fontWeight: 700,
              color: theme.primary,
            }}
          >
            {data.full_name}
          </Text>
        ) : null}
        {data.headline ? (
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: 9.8,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: 0.25,
              color: theme.accentText,
              marginTop: 3,
            }}
          >
            {data.headline}
          </Text>
        ) : null}
        {contactItems.length > 0 || data.links.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 7 }}>
            {contactItems.map((item) => (
              <Text
                key={item}
                style={{
                  fontFamily: bodyFont,
                  fontSize: spacing.metaFontSize,
                  color: '#334155',
                  marginRight: 12,
                  marginBottom: 2,
                }}
              >
                {item}
              </Text>
            ))}
            {data.links.map((link) => (
              <View key={link.url} style={{ marginRight: 12, marginBottom: 2 }}>
                <PdfSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  color={theme.primary}
                  fontSize={spacing.metaFontSize}
                  fontFamily={bodyFont}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.isTwoColumn && layoutPlan.sidebarSections.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ width: '66%', paddingRight: 14 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </View>
          <View
            style={{
              width: '34%',
              paddingLeft: 12,
              borderLeftWidth: 0.75,
              borderLeftColor: theme.subtleBorder,
            }}
          >
            {layoutPlan.sidebarSections.map((sec, idx) => renderSection(sec, idx, true))}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 6. CREATIVE PDF TEMPLATE
// Top geometric accent masthead, portfolio showcase project cards, right
// portfolio rail (32%) + wide primary column (68%); adapts to single-column.
// ============================================================================
function CreativePdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const rb = TRANSLATIONS[model.docLanguage].resumeBuilder;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderPrimarySection = (section: ResumeSectionId, idx: number) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
    >
      <View
        wrap={false}
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: spacing.headingMb,
        }}
      >
        <Text
          style={{
            fontFamily: headingFont,
            fontSize: 9.4,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.25,
            color: theme.primary,
            marginRight: 7,
          }}
        >
          {getTemplateSectionHeading('creative', section, model.docLanguage)}
        </Text>
        <View style={{ width: 22, height: 2, backgroundColor: theme.accent }} />
      </View>
      <PdfSectionBody
        section={section}
        model={model}
        variant="creative"
        options={{ showcaseProjects: section === 'projects' }}
      />
    </View>
  );

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#102536',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop - 6,
        paddingBottom: spacing.pagePadBottom - 2,
        paddingHorizontal: spacing.pagePadX - 6,
      }}
    >
      {/* Top Geometric Accent Bar & Masthead */}
      <View
        wrap={false}
        style={{
          borderTopWidth: 4.5,
          borderTopColor: theme.accent,
          borderBottomWidth: 0.9,
          borderBottomColor: theme.subtleBorder,
          paddingTop: 11,
          paddingBottom: 10,
          marginBottom: spacing.sectionGap,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
          }}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            {data.full_name ? (
              <Text
                style={{
                  fontFamily: headingFont,
                  fontSize: 21,
                  fontWeight: 700,
                  color: theme.primary,
                }}
              >
                {data.full_name}
              </Text>
            ) : null}
            {data.headline ? (
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: 10.8,
                  fontWeight: 700,
                  color: theme.accentText,
                  marginTop: 2,
                }}
              >
                {data.headline}
              </Text>
            ) : null}
          </View>
          {contactItems.length > 0 ? (
            <Text
              style={{
                fontFamily: bodyFont,
                fontSize: spacing.metaFontSize,
                color: '#475569',
                textAlign: 'right',
                maxWidth: '42%',
              }}
            >
              {contactItems.join(' · ')}
            </Text>
          ) : null}
        </View>

        {!layoutPlan.isTwoColumn && data.links.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
            {data.links.map((link) => (
              <View key={link.url} style={{ marginRight: 12, marginBottom: 2 }}>
                <PdfSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  color={theme.accentText}
                  fontSize={spacing.metaFontSize}
                  fontFamily={bodyFont}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.isTwoColumn ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {/* Wide Projects-Forward Primary Column (68%) */}
          <View style={{ width: '68%', paddingRight: 15 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderPrimarySection(sec, idx))}
          </View>

          {/* Right Portfolio Rail (32%) */}
          <View
            style={{
              width: '32%',
              backgroundColor: theme.lightSurface,
              borderLeftWidth: 0.9,
              borderLeftColor: theme.subtleBorder,
              borderRadius: 4,
              padding: 11,
            }}
          >
            {data.links.length > 0 ? (
              <View wrap={data.links.length > 3}>
                <Text
                  minPresenceAhead={36}
                  style={{
                    fontFamily: headingFont,
                    fontSize: 8.2,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.25,
                    color: theme.primary,
                    marginBottom: 4,
                  }}
                >
                  {rb.sections.portfolioLinks}
                </Text>
                <PdfSidebarLinks links={data.links} model={model} />
              </View>
            ) : null}

            {layoutPlan.sidebarSections.map((section, idx) => (
              <View
                key={section}
                style={{
                  marginTop: idx === 0 && data.links.length === 0 ? 0 : spacing.sectionGap - 1,
                }}
              >
                <Text
                  minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, true)}
                  style={{
                    fontFamily: headingFont,
                    fontSize: 8.2,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: 0.25,
                    color: theme.primary,
                    marginBottom: Math.max(4, spacing.headingMb - 1),
                  }}
                >
                  {getTemplateSectionHeading('creative', section, model.docLanguage)}
                </Text>
                <PdfSectionBody
                  section={section}
                  model={model}
                  variant="creative"
                  options={{ compact: true }}
                />
              </View>
            ))}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderPrimarySection(sec, idx))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 7. FRESH GRADUATE PDF TEMPLATE
// Education-first layout with light surface masthead, Expected Graduation badge
// for current students, and student/internship contextual section labels.
// ============================================================================
function FreshGraduatePdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const rb = TRANSLATIONS[model.docLanguage].resumeBuilder;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const expectedGradLabel = data.is_current_student
    ? data.expected_graduation_month
      ? `${rb.labels.expectedGraduationPrefix} ${formatResumeYearMonth(
          data.expected_graduation_month,
          model.docLanguage
        )}`
      : data.education[0]?.graduation_year
      ? `${rb.labels.expectedGraduationPrefix} ${data.education[0].graduation_year}`
      : rb.labels.currentStudentTag
    : '';

  const renderSection = (section: ResumeSectionId, idx: number, compact = false) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: idx === 0 ? 0 : spacing.sectionGap }}
    >
      <View
        wrap={false}
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, compact)}
        style={{
          borderBottomWidth: 0.9,
          borderBottomColor: theme.subtleBorder,
          paddingBottom: 3,
          marginBottom: spacing.headingMb,
        }}
      >
        <Text
          style={{
            fontFamily: headingFont,
            fontSize: 9.6,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.25,
            color: theme.accentText,
          }}
        >
          {getTemplateSectionHeading('fresh_graduate', section, model.docLanguage)}
        </Text>
      </View>
      <PdfSectionBody section={section} model={model} variant="fresh" options={{ compact }} />
    </View>
  );

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#102536',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop - 6,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX - 4,
      }}
    >
      <View
        wrap={false}
        style={{
          backgroundColor: theme.lightSurface,
          borderWidth: 0.9,
          borderColor: theme.border,
          borderRadius: 4,
          paddingVertical: 13,
          paddingHorizontal: 16,
          marginBottom: spacing.sectionGap,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
          }}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            {data.full_name ? (
              <Text
                style={{
                  fontFamily: headingFont,
                  fontSize: 19,
                  fontWeight: 700,
                  color: theme.primary,
                }}
              >
                {data.full_name}
              </Text>
            ) : null}
            {data.headline ? (
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: 10.4,
                  fontWeight: 700,
                  color: theme.accentText,
                  marginTop: 2,
                }}
              >
                {data.headline}
              </Text>
            ) : null}
          </View>
          {expectedGradLabel ? (
            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderWidth: 0.8,
                borderColor: theme.border,
                borderRadius: 4,
                paddingVertical: 3,
                paddingHorizontal: 7,
                flexShrink: 0,
              }}
            >
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: 8.2,
                  fontWeight: 700,
                  color: theme.primary,
                }}
              >
                {expectedGradLabel}
              </Text>
            </View>
          ) : null}
        </View>

        {contactItems.length > 0 || data.links.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {contactItems.map((item) => (
              <Text
                key={item}
                style={{
                  fontFamily: bodyFont,
                  fontSize: spacing.metaFontSize,
                  color: '#334155',
                  marginRight: 12,
                  marginBottom: 2,
                }}
              >
                {item}
              </Text>
            ))}
            {data.links.map((link) => (
              <View key={link.url} style={{ marginRight: 12, marginBottom: 2 }}>
                <PdfSafeLink
                  href={link.url}
                  label={link.label}
                  displayUrl={link.displayUrl}
                  color={theme.accentText}
                  fontSize={spacing.metaFontSize}
                  fontFamily={bodyFont}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {layoutPlan.isTwoColumn && layoutPlan.sidebarSections.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ width: '66%', paddingRight: 14 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </View>
          <View
            style={{
              width: '34%',
              backgroundColor: theme.lightSurface,
              borderWidth: 0.75,
              borderColor: theme.subtleBorder,
              borderRadius: 4,
              padding: 10,
            }}
          >
            {layoutPlan.sidebarSections.map((sec, idx) => renderSection(sec, idx, true))}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// 8. STEM / TECHNICAL PDF TEMPLATE
// Technical engineering hierarchy with JetBrains Mono numbered section headers
// (01, 02...), structured skills matrix, monospace metadata & technologies.
// ============================================================================
function StemTechnicalPdfPage({ model }: { model: ResumePdfDocumentModel }) {
  const { data, spacing, theme, fontSpec, unicode, layoutPlan, pageDimensions } = model;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const headingFont = resolvePdfFontFamily(fontSpec.headingFamily, unicode.needsUnicodeFallback);
  const monoFont = resolvePdfFontFamily(fontSpec.monoFamily, unicode.needsUnicodeFallback);
  const contactItems = getContactItems(model);

  const renderSection = (section: ResumeSectionId, displayIdx: number, compact = false) => (
    <View
      key={section}
      wrap={!shouldKeepSectionAtomic(section, model)}
      style={{ marginTop: displayIdx === 0 ? 0 : spacing.sectionGap }}
    >
      <View
        wrap={false}
        minPresenceAhead={getSectionHeadingMinPresenceAhead(section, model, compact)}
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          borderBottomWidth: 0.9,
          borderBottomColor: theme.border,
          paddingBottom: 2.5,
          marginBottom: spacing.headingMb,
        }}
      >
        <Text
          style={{
            fontFamily: monoFont,
            fontSize: 8.4,
            fontWeight: 700,
            color: theme.accent,
            marginRight: 6,
          }}
        >
          {String(displayIdx + 1).padStart(2, '0')}
        </Text>
        <Text
          style={{
            fontFamily: monoFont,
            fontSize: 9.2,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.25,
            color: theme.primary,
          }}
        >
          {getTemplateSectionHeading('stem_technical', section, model.docLanguage)}
        </Text>
      </View>
      <PdfSectionBody section={section} model={model} variant="stem" options={{ compact }} />
    </View>
  );

  return (
    <Page
      size={{ width: pageDimensions.widthPt, height: pageDimensions.heightPt }}
      style={{
        backgroundColor: '#FFFFFF',
        color: '#102536',
        fontFamily: bodyFont,
        paddingTop: spacing.pagePadTop,
        paddingBottom: spacing.pagePadBottom,
        paddingHorizontal: spacing.pagePadX,
      }}
    >
      <View
        wrap={false}
        style={{
          borderBottomWidth: 1.6,
          borderBottomColor: theme.primary,
          paddingBottom: 10,
          marginBottom: spacing.sectionGap,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
          }}
        >
          {data.full_name ? (
            <Text
              style={{
                fontFamily: headingFont,
                fontSize: 18.5,
                fontWeight: 700,
                color: theme.primary,
                flex: 1,
                paddingRight: 8,
              }}
            >
              {data.full_name}
            </Text>
          ) : null}
          {data.current_location ? (
            <Text
              style={{
                fontFamily: monoFont,
                fontSize: 8.4,
                color: '#475569',
                flexShrink: 0,
              }}
            >
              {data.current_location}
            </Text>
          ) : null}
        </View>
        {data.headline ? (
          <Text
            style={{
              fontFamily: monoFont,
              fontSize: 9.5,
              color: theme.accentText,
              marginTop: 2.5,
            }}
          >
            {data.headline}
          </Text>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
          {contactItems
            .filter((item) => item !== data.current_location)
            .map((item) => (
              <Text
                key={item}
                style={{
                  fontFamily: monoFont,
                  fontSize: 8.2,
                  color: '#334155',
                  marginRight: 12,
                  marginBottom: 2,
                }}
              >
                {item}
              </Text>
            ))}
          {data.links.map((link) => (
            <View key={link.url} style={{ marginRight: 12, marginBottom: 2 }}>
              <PdfSafeLink
                href={link.url}
                label={link.label}
                displayUrl={link.displayUrl}
                color={theme.primary}
                fontSize={8.2}
                fontFamily={monoFont}
              />
            </View>
          ))}
        </View>
      </View>

      {layoutPlan.isTwoColumn && layoutPlan.sidebarSections.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <View style={{ width: '66%', paddingRight: 14 }}>
            {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
          </View>
          <View
            style={{
              width: '34%',
              backgroundColor: theme.lightSurface,
              borderWidth: 0.75,
              borderColor: theme.subtleBorder,
              borderRadius: 4,
              padding: 10,
            }}
          >
            {layoutPlan.sidebarSections.map((sec, idx) =>
              renderSection(sec, layoutPlan.primarySections.length + idx, true)
            )}
          </View>
        </View>
      ) : (
        <View>
          {layoutPlan.primarySections.map((sec, idx) => renderSection(sec, idx, false))}
        </View>
      )}

      <PdfBrandingFooter model={model} />
    </Page>
  );
}

// ============================================================================
// Root PDF Document Dispatcher
// ============================================================================
export function ResumePdfDocument({ model }: { model: ResumePdfDocumentModel }) {
  const renderPage = () => {
    switch (model.templateId) {
      case 'ats_friendly':
        return <AtsFriendlyPdfPage model={model} />;
      case 'classic':
        return <ClassicPdfPage model={model} />;
      case 'modern':
        return <ModernPdfPage model={model} />;
      case 'professional':
        return <ProfessionalPdfPage model={model} />;
      case 'executive':
        return <ExecutivePdfPage model={model} />;
      case 'creative':
        return <CreativePdfPage model={model} />;
      case 'fresh_graduate':
        return <FreshGraduatePdfPage model={model} />;
      case 'stem_technical':
        return <StemTechnicalPdfPage model={model} />;
      default: {
        const _exhaustive: never = model.templateId;
        void _exhaustive;
        return <AtsFriendlyPdfPage model={model} />;
      }
    }
  };

  return (
    <Document
      title={model.metadata.title}
      author={model.metadata.author}
      subject={model.metadata.subject}
      creator={model.metadata.creator}
      producer={model.metadata.producer}
      language={model.docLanguage === 'bm' ? 'ms-MY' : 'en-MY'}
    >
      {renderPage()}
    </Document>
  );
}
