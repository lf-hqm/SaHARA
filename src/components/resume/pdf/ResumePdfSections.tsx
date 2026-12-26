import React from 'react';
import { Link, Text, View } from '@react-pdf/renderer';
import type { ResumeSectionId } from '../../../shared/profileContracts';
import {
  formatCertificationDates,
  formatCgpaDisplay,
  formatEducationTimeline,
  formatResumeDateRange,
  getActivityCategoryLabel,
  getProjectCategoryLabel,
  getWorkExperienceTypeLabel,
  type SafeResumeLink,
} from '../../../shared/resumeBuilder';
import type { ResumePdfDocumentModel } from '../../../shared/resumePdfModel';
import {
  getQualificationLabel,
  getTranscriptStatusLabel,
  TRANSLATIONS,
} from '../../../shared/i18n';
import { resolvePdfFontFamily } from './pdfFonts';

export type PdfTemplateVariant =
  | 'ats'
  | 'classic'
  | 'modern'
  | 'professional'
  | 'executive'
  | 'creative'
  | 'fresh'
  | 'stem';

export interface PdfSectionRenderOptions {
  compact?: boolean;
  showcaseProjects?: boolean;
}

export function PdfSafeLink({
  href,
  label,
  displayUrl,
  plainTextUrl = false,
  color,
  fontSize,
  fontFamily,
}: {
  href: string;
  label?: string;
  displayUrl: string;
  plainTextUrl?: boolean;
  color: string;
  fontSize: number;
  fontFamily: string | string[];
}) {
  if (!href) return null;
  const text = plainTextUrl
    ? label
      ? `${label}: ${displayUrl}`
      : displayUrl
    : label
    ? `${label} (${displayUrl})`
    : displayUrl;

  return (
    <Link
      src={href}
      style={{
        color,
        fontSize,
        fontFamily,
        textDecoration: 'underline',
      }}
    >
      {text}
    </Link>
  );
}

function getTitleColor(variant: PdfTemplateVariant, model: ResumePdfDocumentModel): string {
  return variant === 'ats' ? '#171717' : model.theme.primary;
}

function getSubtitleColor(variant: PdfTemplateVariant, model: ResumePdfDocumentModel): string {
  if (variant === 'ats') return '#262626';
  if (
    variant === 'modern' ||
    variant === 'creative' ||
    variant === 'fresh' ||
    variant === 'stem'
  ) {
    return model.theme.accentText;
  }
  return '#334155';
}

function getBodyColor(variant: PdfTemplateVariant): string {
  return variant === 'ats' ? '#1F2937' : '#1E293B';
}

export function PdfSectionBody({
  section,
  model,
  variant,
  options = {},
}: {
  section: ResumeSectionId;
  model: ResumePdfDocumentModel;
  variant: PdfTemplateVariant;
  options?: PdfSectionRenderOptions;
}) {
  const { data, docLanguage, spacing, theme, fontSpec, unicode } = model;
  const rb = TRANSLATIONS[docLanguage].resumeBuilder;
  const connector = TRANSLATIONS[docLanguage].wizard.summaryInConnector;
  const bodyFont = resolvePdfFontFamily(fontSpec.bodyFamily, unicode.needsUnicodeFallback);
  const monoFont = resolvePdfFontFamily(fontSpec.monoFamily, unicode.needsUnicodeFallback);

  const titleColor = getTitleColor(variant, model);
  const subtitleColor = getSubtitleColor(variant, model);
  const bodyColor = getBodyColor(variant);
  const bodySize = options.compact ? Math.max(8.4, spacing.bodyFontSize - 0.6) : spacing.bodyFontSize;
  const metaSize = options.compact ? Math.max(7.8, spacing.metaFontSize - 0.5) : spacing.metaFontSize;
  const dateStyle = {
    fontSize: variant === 'stem' ? Math.max(7.8, metaSize - 0.4) : metaSize,
    fontFamily: variant === 'stem' ? monoFont : bodyFont,
    fontStyle: variant === 'classic' || variant === 'executive' ? ('italic' as const) : ('normal' as const),
    color: variant === 'ats' ? '#374151' : '#475569',
    flexShrink: 0,
    marginLeft: 8,
  };

  switch (section) {
    case 'summary':
      return (
        <Text
          style={{
            fontFamily: bodyFont,
            fontSize: bodySize,
            lineHeight: spacing.lineHeight,
            color: bodyColor,
          }}
        >
          {data.career_summary}
        </Text>
      );

    case 'education':
      return (
        <View>
          {data.education.map((edu, idx) => {
            const qual = edu.qualification_level
              ? getQualificationLabel(edu.qualification_level, docLanguage)
              : '';
            const degreeLine =
              qual && edu.programme
                ? `${qual} ${connector} ${edu.programme}`
                : edu.programme || qual;
            const timeline = formatEducationTimeline(edu, docLanguage);
            const cgpaText = formatCgpaDisplay(edu.cgpa, edu.cgpa_scale, docLanguage);
            const transcriptText =
              edu.is_primary && edu.transcript_status
                ? getTranscriptStatusLabel(edu.transcript_status, docLanguage)
                : '';
            const detailLine = [
              cgpaText,
              edu.honours_or_awards
                ? `${rb.labels.honoursPrefix} ${edu.honours_or_awards}`
                : '',
              edu.timeline_status === 'completed' && transcriptText ? transcriptText : '',
            ]
              .filter(Boolean)
              .join(' · ');

            const eduTotalChars =
              (degreeLine || edu.institution).length +
              edu.institution.length +
              edu.faculty.length +
              detailLine.length +
              edu.relevant_coursework.join(', ').length;
            const keepEntireEntry =
              eduTotalChars <= 260 && edu.relevant_coursework.length <= 6;

            return (
              <View
                key={edu.id}
                wrap={!keepEntireEntry}
                style={{ marginTop: idx === 0 ? 0 : spacing.entryGap }}
              >
                <View wrap={false} minPresenceAhead={24}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize + 0.4,
                        fontWeight: 700,
                        color: titleColor,
                        flex: 1,
                      }}
                    >
                      {degreeLine || edu.institution}
                    </Text>
                    {timeline ? <Text style={dateStyle}>{timeline}</Text> : null}
                  </View>

                  {(edu.institution && degreeLine) || edu.faculty ? (
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize - 0.1,
                        fontWeight: variant === 'ats' ? 400 : 700,
                        color: subtitleColor,
                        marginTop: 1.5,
                      }}
                    >
                      {[edu.institution, edu.faculty].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                </View>

                {detailLine ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: metaSize,
                      lineHeight: spacing.lineHeight,
                      color: '#334155',
                      marginTop: spacing.paraGap,
                    }}
                  >
                    {detailLine}
                  </Text>
                ) : null}

                {edu.relevant_coursework.length > 0 ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: metaSize,
                      lineHeight: spacing.lineHeight,
                      color: bodyColor,
                      marginTop: spacing.paraGap,
                    }}
                  >
                    <Text style={{ fontWeight: 700 }}>{rb.labels.courseworkPrefix} </Text>
                    {edu.relevant_coursework.join(', ')}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      );

    case 'experience':
      return (
        <View>
          {data.work_experiences.map((exp, idx) => {
            const range = formatResumeDateRange(
              exp.start_month,
              exp.end_month,
              exp.is_current,
              docLanguage,
              'present'
            );
            const typeLabel = getWorkExperienceTypeLabel(exp.experience_type, docLanguage);
            const orgMeta = [exp.organisation, typeLabel, exp.location]
              .filter(Boolean)
              .join(' · ');

            // Allow long multi-bullet or verbose work entries to flow cleanly across pages;
            // keep the role header + organisation together with minPresenceAhead.
            const expHighlightChars = exp.highlights.reduce((sum, h) => sum + h.length, 0);
            const expTotalChars =
              exp.role_title.length + orgMeta.length + exp.summary.length + expHighlightChars;
            const keepEntireEntry = exp.highlights.length <= 2 && expTotalChars <= 280;

            return (
              <View
                key={exp.id}
                wrap={!keepEntireEntry}
                style={{ marginTop: idx === 0 ? 0 : spacing.entryGap }}
              >
                <View wrap={false} minPresenceAhead={24}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize + 0.4,
                        fontWeight: 700,
                        color: titleColor,
                        flex: 1,
                      }}
                    >
                      {exp.role_title || exp.organisation}
                    </Text>
                    {range ? <Text style={dateStyle}>{range}</Text> : null}
                  </View>
                  {orgMeta ? (
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize - 0.1,
                        fontWeight: variant === 'ats' ? 400 : 700,
                        color: subtitleColor,
                        marginTop: 1.5,
                      }}
                    >
                      {orgMeta}
                    </Text>
                  ) : null}
                </View>

                {exp.summary ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      lineHeight: spacing.lineHeight,
                      color: bodyColor,
                      marginTop: spacing.paraGap,
                    }}
                  >
                    {exp.summary}
                  </Text>
                ) : null}

                {exp.highlights.length > 0 ? (
                  <View style={{ marginTop: spacing.paraGap }}>
                    {exp.highlights.map((hl, hIdx) => (
                      <View
                        key={`${exp.id}-hl-${hIdx}`}
                        style={{
                          flexDirection: 'row',
                          marginTop: hIdx === 0 ? 0 : spacing.bulletGap,
                          paddingLeft: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: bodySize,
                            lineHeight: spacing.lineHeight,
                            color: bodyColor,
                            width: 10,
                          }}
                        >
                          •
                        </Text>
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: bodySize,
                            lineHeight: spacing.lineHeight,
                            color: bodyColor,
                            flex: 1,
                          }}
                        >
                          {hl}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      );

    case 'projects':
      return (
        <View>
          {data.projects.map((proj, idx) => {
            const range = formatResumeDateRange(
              proj.start_month,
              proj.end_month,
              proj.is_ongoing,
              docLanguage,
              'ongoing'
            );
            const catLabel = getProjectCategoryLabel(proj.category, docLanguage);
            const metaLine = [catLabel, proj.role].filter(Boolean).join(' · ');
            const isShowcase = Boolean(options.showcaseProjects);
            const projHighlightChars = proj.highlights.reduce((sum, h) => sum + h.length, 0);
            const projTotalChars =
              proj.title.length +
              metaLine.length +
              proj.summary.length +
              projHighlightChars +
              proj.technologies.join(', ').length +
              proj.displayUrl.length;
            const keepEntireEntry = proj.highlights.length <= 2 && projTotalChars <= 280;

            return (
              <View
                key={proj.id}
                wrap={!keepEntireEntry}
                style={{
                  marginTop: idx === 0 ? 0 : spacing.entryGap,
                  ...(isShowcase
                    ? {
                        backgroundColor: theme.lightSurface,
                        borderWidth: 0.75,
                        borderColor: theme.subtleBorder,
                        borderRadius: 4,
                        padding: 8,
                      }
                    : {}),
                }}
              >
                <View wrap={false} minPresenceAhead={24}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize + 0.4,
                        fontWeight: 700,
                        color: titleColor,
                        flex: 1,
                      }}
                    >
                      {proj.title}
                    </Text>
                    {range ? <Text style={dateStyle}>{range}</Text> : null}
                  </View>
                  {metaLine ? (
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize - 0.1,
                        fontWeight: variant === 'ats' ? 400 : 700,
                        color: subtitleColor,
                        marginTop: 1.5,
                      }}
                    >
                      {metaLine}
                    </Text>
                  ) : null}
                </View>

                {proj.summary ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      lineHeight: spacing.lineHeight,
                      color: bodyColor,
                      marginTop: spacing.paraGap,
                    }}
                  >
                    {proj.summary}
                  </Text>
                ) : null}

                {proj.highlights.length > 0 ? (
                  <View style={{ marginTop: spacing.paraGap }}>
                    {proj.highlights.map((hl, hIdx) => (
                      <View
                        key={`${proj.id}-hl-${hIdx}`}
                        style={{
                          flexDirection: 'row',
                          marginTop: hIdx === 0 ? 0 : spacing.bulletGap,
                          paddingLeft: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: bodySize,
                            lineHeight: spacing.lineHeight,
                            color: bodyColor,
                            width: 10,
                          }}
                        >
                          •
                        </Text>
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: bodySize,
                            lineHeight: spacing.lineHeight,
                            color: bodyColor,
                            flex: 1,
                          }}
                        >
                          {hl}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {proj.technologies.length > 0 ? (
                  <Text
                    style={{
                      fontFamily: variant === 'stem' ? monoFont : bodyFont,
                      fontSize: variant === 'stem' ? Math.max(7.8, metaSize - 0.3) : metaSize,
                      lineHeight: spacing.lineHeight,
                      color: variant === 'stem' ? theme.primary : '#475569',
                      marginTop: spacing.paraGap,
                    }}
                  >
                    <Text
                      style={{
                        fontWeight: 700,
                        color: variant === 'ats' ? '#171717' : theme.primary,
                      }}
                    >
                      {rb.labels.technologiesPrefix}{' '}
                    </Text>
                    {variant === 'stem'
                      ? proj.technologies.join(' · ')
                      : proj.technologies.join(', ')}
                  </Text>
                ) : null}

                {proj.url ? (
                  <View style={{ marginTop: 2 }}>
                    <PdfSafeLink
                      href={proj.url}
                      displayUrl={proj.displayUrl}
                      label={variant === 'ats' ? rb.labels.projectLinkLabel : undefined}
                      plainTextUrl={variant === 'ats'}
                      color={variant === 'ats' ? '#171717' : theme.accentText}
                      fontSize={metaSize}
                      fontFamily={bodyFont}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      );

    case 'skills': {
      const groups = [
        { key: 'technical', label: rb.labels.technicalSkills, items: data.skills.technical },
        { key: 'practical', label: rb.labels.practicalSkills, items: data.skills.practical },
        { key: 'soft', label: rb.labels.softSkills, items: data.skills.soft },
      ].filter((g) => g.items.length > 0);

      if (groups.length === 0) return null;

      if (variant === 'stem' && !options.compact) {
        return (
          <View>
            {groups.map((group, idx) => {
              const joined = group.items.join(' · ');
              const keepGroupAtomic = group.items.length <= 8 && joined.length <= 160;
              return (
                <View
                  key={group.key}
                  wrap={!keepGroupAtomic}
                  style={{
                    flexDirection: 'row',
                    marginTop: idx === 0 ? 0 : 4,
                    alignItems: 'flex-start',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: monoFont,
                      fontSize: Math.max(7.8, metaSize - 0.3),
                      fontWeight: 700,
                      color: theme.primary,
                      width: 112,
                      textTransform: 'uppercase',
                    }}
                  >
                    {group.label.replace(/:$/, '')}
                  </Text>
                  <Text
                    style={{
                      fontFamily: monoFont,
                      fontSize: Math.max(8.0, metaSize - 0.1),
                      lineHeight: spacing.lineHeight,
                      color: '#1E293B',
                      flex: 1,
                    }}
                  >
                    {joined}
                  </Text>
                </View>
              );
            })}
          </View>
        );
      }

      if (options.compact) {
        return (
          <View>
            {groups.map((group, idx) => {
              const joined = group.items.join(', ');
              const keepGroupAtomic = group.items.length <= 8 && joined.length <= 150;
              return (
                <View
                  key={group.key}
                  wrap={!keepGroupAtomic}
                  style={{ marginTop: idx === 0 ? 0 : Math.max(5, spacing.entryGap - 2) }}
                >
                  <Text
                    minPresenceAhead={18}
                    style={{
                      fontFamily: bodyFont,
                      fontSize: Math.max(7.8, metaSize - 0.3),
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      color: theme.primary,
                      letterSpacing: 0.4,
                    }}
                  >
                    {group.label.replace(/:$/, '')}
                  </Text>
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      lineHeight: spacing.lineHeight,
                      color: '#334155',
                      marginTop: 2,
                    }}
                  >
                    {joined}
                  </Text>
                </View>
              );
            })}
          </View>
        );
      }

      return (
        <View>
          {groups.map((group, idx) => (
            <Text
              key={group.key}
              style={{
                fontFamily: bodyFont,
                fontSize: bodySize,
                lineHeight: spacing.lineHeight,
                color: bodyColor,
                marginTop: idx === 0 ? 0 : 3,
              }}
            >
              <Text
                style={{
                  fontWeight: 700,
                  color: variant === 'ats' ? '#171717' : theme.primary,
                }}
              >
                {group.label}{' '}
              </Text>
              {group.items.join(', ')}
            </Text>
          ))}
        </View>
      );
    }

    case 'certifications':
      return (
        <View>
          {data.certifications.map((cert, idx) => {
            const dates = formatCertificationDates(cert, docLanguage);
            const certChars = cert.name.length + cert.issuer.length + cert.displayUrl.length;
            const keepCertAtomic = certChars <= 160;
            if (options.compact) {
              return (
                <View
                  key={cert.id}
                  wrap={!keepCertAtomic}
                  style={{ marginTop: idx === 0 ? 0 : Math.max(5, spacing.entryGap - 2) }}
                >
                  <Text
                    minPresenceAhead={18}
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      fontWeight: 700,
                      color: theme.primary,
                    }}
                  >
                    {cert.name}
                  </Text>
                  {cert.issuer || dates ? (
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: metaSize,
                        color: '#475569',
                        marginTop: 1,
                      }}
                    >
                      {[cert.issuer, dates].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                  {cert.credential_url ? (
                    <View style={{ marginTop: 1.5 }}>
                      <PdfSafeLink
                        href={cert.credential_url}
                        displayUrl={cert.displayUrl}
                        color={theme.accentText}
                        fontSize={Math.max(7.5, metaSize - 0.4)}
                        fontFamily={bodyFont}
                      />
                    </View>
                  ) : null}
                </View>
              );
            }

            return (
              <View
                key={cert.id}
                wrap={!keepCertAtomic}
                style={{ marginTop: idx === 0 ? 0 : Math.max(4, spacing.entryGap - 2) }}
              >
                <View
                  wrap={false}
                  minPresenceAhead={18}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      color: bodyColor,
                      flex: 1,
                    }}
                  >
                    <Text style={{ fontWeight: 700, color: titleColor }}>{cert.name}</Text>
                    {cert.issuer ? ` — ${cert.issuer}` : ''}
                  </Text>
                  {dates ? <Text style={dateStyle}>{dates}</Text> : null}
                </View>
                {cert.credential_url ? (
                  <View style={{ marginTop: 1.5 }}>
                    <PdfSafeLink
                      href={cert.credential_url}
                      displayUrl={cert.displayUrl}
                      label={variant === 'ats' ? rb.labels.credentialLinkLabel : undefined}
                      plainTextUrl={variant === 'ats'}
                      color={variant === 'ats' ? '#171717' : theme.accentText}
                      fontSize={metaSize}
                      fontFamily={bodyFont}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      );

    case 'activities_awards':
      return (
        <View>
          {data.activities_awards.map((act, idx) => {
            const range = formatResumeDateRange(
              act.start_month,
              act.end_month,
              act.is_ongoing,
              docLanguage,
              'ongoing'
            );
            const catLabel = getActivityCategoryLabel(act.category, docLanguage);
            const meta = [act.organisation, act.role, catLabel].filter(Boolean).join(' · ');

            const actTotalChars =
              act.title.length + meta.length + act.achievement.length + act.summary.length;

            return (
              <View
                key={act.id}
                wrap={actTotalChars > 260}
                style={{ marginTop: idx === 0 ? 0 : spacing.entryGap }}
              >
                <View wrap={false} minPresenceAhead={20}>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize + 0.3,
                        fontWeight: 700,
                        color: titleColor,
                        flex: 1,
                      }}
                    >
                      {act.title || act.organisation}
                    </Text>
                    {range ? <Text style={dateStyle}>{range}</Text> : null}
                  </View>
                  {meta ? (
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize - 0.1,
                        fontWeight: variant === 'ats' ? 400 : 700,
                        color: subtitleColor,
                        marginTop: 1.5,
                      }}
                    >
                      {meta}
                    </Text>
                  ) : null}
                </View>

                {act.achievement ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      fontWeight: 700,
                      lineHeight: spacing.lineHeight,
                      color: bodyColor,
                      marginTop: spacing.paraGap,
                    }}
                  >
                    {act.achievement}
                  </Text>
                ) : null}

                {act.summary ? (
                  <Text
                    style={{
                      fontFamily: bodyFont,
                      fontSize: bodySize,
                      lineHeight: spacing.lineHeight,
                      color: bodyColor,
                      marginTop: spacing.paraGap,
                    }}
                  >
                    {act.summary}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      );

    case 'languages':
      if (data.languages.length === 0) return null;
      return (
        <Text
          style={{
            fontFamily: variant === 'stem' && !options.compact ? monoFont : bodyFont,
            fontSize: bodySize,
            lineHeight: spacing.lineHeight,
            color: options.compact ? '#334155' : bodyColor,
          }}
        >
          {variant === 'stem' ? data.languages.join(' · ') : data.languages.join(', ')}
        </Text>
      );

    case 'references': {
      if (model.referenceDisplayState === 'hidden') {
        return null;
      }

      if (
        model.referenceDisplayState === 'details' &&
        model.printableReferences.length > 0
      ) {
        if (variant === 'ats') {
          return (
            <View>
              {model.printableReferences.map((ref, idx) => {
                const contactParts = [ref.email, ref.phone].filter(Boolean);
                return (
                  <View
                    key={`ref-${idx}`}
                    wrap={false}
                    style={{ marginTop: idx === 0 ? 0 : spacing.entryGap }}
                  >
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize + 0.2,
                        fontWeight: 700,
                        color: '#171717',
                      }}
                    >
                      {ref.name}
                    </Text>
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: bodySize,
                        color: '#262626',
                        marginTop: 1,
                      }}
                    >
                      {[ref.position, ref.organisation].filter(Boolean).join(' · ')}
                    </Text>
                    {ref.relationship ? (
                      <Text
                        style={{
                          fontFamily: bodyFont,
                          fontSize: metaSize,
                          color: '#475569',
                          marginTop: 1,
                        }}
                      >
                        {ref.relationship}
                      </Text>
                    ) : null}
                    {contactParts.length > 0 ? (
                      <Text
                        style={{
                          fontFamily: bodyFont,
                          fontSize: metaSize,
                          color: '#334155',
                          marginTop: 1.5,
                        }}
                      >
                        {contactParts.join(' | ')}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        }

        // Two-up responsive grid for non-ATS templates
        const rows: typeof model.printableReferences[] = [];
        for (let i = 0; i < model.printableReferences.length; i += 2) {
          rows.push(model.printableReferences.slice(i, i + 2));
        }
        return (
          <View>
            {rows.map((pair, rIdx) => (
              <View
                key={`ref-row-${rIdx}`}
                wrap={false}
                style={{
                  flexDirection: 'row',
                  marginTop: rIdx === 0 ? 0 : spacing.entryGap,
                }}
              >
                {pair.map((ref, cIdx) => {
                  const contactParts = [ref.email, ref.phone].filter(Boolean);
                  return (
                    <View
                      key={`ref-${rIdx}-${cIdx}`}
                      style={{
                        width: pair.length === 1 ? '100%' : '48%',
                        marginLeft: cIdx === 1 ? '4%' : 0,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: bodyFont,
                          fontSize: bodySize + 0.2,
                          fontWeight: 700,
                          color: titleColor,
                        }}
                      >
                        {ref.name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: bodyFont,
                          fontSize: bodySize - 0.1,
                          fontWeight: 700,
                          color: subtitleColor,
                          marginTop: 1,
                        }}
                      >
                        {[ref.position, ref.organisation].filter(Boolean).join(' · ')}
                      </Text>
                      {ref.relationship ? (
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: metaSize,
                            color: '#475569',
                            marginTop: 1,
                          }}
                        >
                          {ref.relationship}
                        </Text>
                      ) : null}
                      {contactParts.length > 0 ? (
                        <Text
                          style={{
                            fontFamily: bodyFont,
                            fontSize: metaSize,
                            color: '#334155',
                            marginTop: 1.5,
                          }}
                        >
                          {contactParts.join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        );
      }

      return (
        <Text
          style={{
            fontFamily: bodyFont,
            fontSize: bodySize,
            fontStyle: 'italic',
            color: '#475569',
          }}
        >
          {rb.labels.referencesUponRequest}
        </Text>
      );
    }

    default:
      return null;
  }
}

export function PdfSidebarLinks({
  links,
  model,
}: {
  links: SafeResumeLink[];
  model: ResumePdfDocumentModel;
}) {
  if (links.length === 0) return null;
  const bodyFont = resolvePdfFontFamily(
    model.fontSpec.bodyFamily,
    model.unicode.needsUnicodeFallback
  );
  return (
    <View>
      {links.map((link, idx) => (
        <View key={link.url} style={{ marginTop: idx === 0 ? 0 : 5 }}>
          <Text
            style={{
              fontFamily: bodyFont,
              fontSize: 7.5,
              fontWeight: 700,
              textTransform: 'uppercase',
              color: '#64748B',
              letterSpacing: 0.4,
            }}
          >
            {link.label}
          </Text>
          <Link
            src={link.url}
            style={{
              fontFamily: bodyFont,
              fontSize: 8.2,
              color: model.theme.accentText,
              textDecoration: 'underline',
              marginTop: 1,
            }}
          >
            {link.displayUrl}
          </Link>
        </View>
      ))}
    </View>
  );
}

/**
 * Discreet optional attribution footer rendered ONLY when `model.showBranding` is true
 * (which is always false for `ats_friendly` and defaults to false everywhere else).
 */
export function PdfBrandingFooter({
  model,
  horizontalPadding = 0,
}: {
  model: ResumePdfDocumentModel;
  horizontalPadding?: number;
}) {
  if (!model.showBranding) return null;
  const rb = TRANSLATIONS[model.docLanguage].resumeBuilder;
  const bodyFont = resolvePdfFontFamily(
    model.fontSpec.bodyFamily,
    model.unicode.needsUnicodeFallback
  );
  return (
    <View
      wrap={false}
      style={{
        marginTop: Math.max(8, model.spacing.sectionGap - 2),
        paddingTop: 5,
        paddingHorizontal: horizontalPadding,
        borderTopWidth: 0.6,
        borderTopColor: model.theme.subtleBorder,
      }}
    >
      <Text
        style={{
          fontFamily: bodyFont,
          fontSize: 7.5,
          color: '#64748B',
          textAlign: 'right',
        }}
      >
        {rb.brandingAttribution}
      </Text>
    </View>
  );
}

/**
 * Returns true when a section is compact enough (<= 1 structured item or short summary/skills/languages/references)
 * to keep its heading and body atomically together across PDF page breaks so headings are never orphaned at the
 * bottom of a page. Multi-entry sections remain wrappable so long histories flow naturally across pages.
 */
export function shouldKeepSectionAtomic(
  section: ResumeSectionId,
  model: ResumePdfDocumentModel
): boolean {
  const { data } = model;
  switch (section) {
    case 'summary':
      return data.career_summary.length <= 360;
    case 'languages':
      return data.languages.join(', ').length <= 220;
    case 'skills': {
      const totalCount =
        data.skills.technical.length +
        data.skills.practical.length +
        data.skills.soft.length;
      const totalChars =
        data.skills.technical.join(', ').length +
        data.skills.practical.join(', ').length +
        data.skills.soft.join(', ').length;
      return totalCount <= 16 && totalChars <= 240;
    }
    case 'references':
      return (
        model.referenceDisplayState === 'upon_request' ||
        (model.printableReferences.length <= 2 &&
          model.printableReferences.reduce(
            (sum, r) =>
              sum +
              r.name.length +
              r.position.length +
              r.organisation.length +
              r.relationship.length +
              r.email.length +
              r.phone.length,
            0
          ) <= 420)
      );
    case 'education': {
      if (data.education.length !== 1) return false;
      const e = data.education[0];
      const chars =
        e.programme.length +
        e.institution.length +
        e.faculty.length +
        e.honours_or_awards.length +
        e.relevant_coursework.join(', ').length;
      return chars <= 260 && e.relevant_coursework.length <= 6;
    }
    case 'experience': {
      if (data.work_experiences.length !== 1) return false;
      const exp = data.work_experiences[0];
      const hlChars = exp.highlights.reduce((sum, h) => sum + h.length, 0);
      return exp.highlights.length <= 2 && exp.summary.length + hlChars <= 280;
    }
    case 'projects': {
      if (data.projects.length !== 1) return false;
      const proj = data.projects[0];
      const hlChars = proj.highlights.reduce((sum, h) => sum + h.length, 0);
      return (
        proj.highlights.length <= 2 &&
        proj.summary.length + hlChars + proj.technologies.join(', ').length <= 280
      );
    }
    case 'activities_awards': {
      if (data.activities_awards.length !== 1) return false;
      const act = data.activities_awards[0];
      return act.title.length + act.achievement.length + act.summary.length <= 260;
    }
    case 'certifications': {
      if (data.certifications.length > 2) return false;
      const chars = data.certifications.reduce(
        (sum, c) => sum + c.name.length + c.issuer.length + c.displayUrl.length,
        0
      );
      return chars <= 260;
    }
    default:
      return false;
  }
}

/**
 * Section-aware anti-orphan lookahead (QA-5H-008).
 * Short 1-line sections (e.g. `references` in `upon_request` mode or `languages`)
 * should not demand 96pt of trailing whitespace and spill onto an almost-empty final page.
 */
export function getSectionHeadingMinPresenceAhead(
  section: ResumeSectionId,
  model: ResumePdfDocumentModel,
  compact = false
): number {
  if (section === 'references' && model.referenceDisplayState === 'upon_request') {
    return 14;
  }
  if (section === 'languages') {
    return 14;
  }
  if (section === 'summary') {
    return compact ? 22 : 28;
  }
  if (section === 'skills' || section === 'certifications') {
    return compact ? 26 : 32;
  }
  return compact ? 36 : 44;
}

