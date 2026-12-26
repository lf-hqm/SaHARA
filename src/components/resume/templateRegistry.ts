import type React from 'react';
import type { ResumeTemplateId } from '../../shared/profileContracts';
import {
  RESUME_TEMPLATE_METADATA,
  type ResumeTemplateMetadata,
} from '../../shared/resumeBuilder';
import type { ResumeTemplateProps } from './ResumeDocumentBlocks';
import {
  AtsFriendlyTemplate,
  ClassicTemplate,
  ExecutiveTemplate,
  FreshGraduateTemplate,
  ProfessionalTemplate,
  StemTechnicalTemplate,
} from './templates/SingleColumnTemplates';
import { CreativeTemplate, ModernTemplate } from './templates/TwoColumnTemplates';

export interface ResumeTemplateRegistryEntry {
  meta: ResumeTemplateMetadata;
  Component: React.ComponentType<ResumeTemplateProps>;
}

const TEMPLATE_COMPONENTS: Record<
  ResumeTemplateId,
  React.ComponentType<ResumeTemplateProps>
> = {
  ats_friendly: AtsFriendlyTemplate,
  classic: ClassicTemplate,
  modern: ModernTemplate,
  professional: ProfessionalTemplate,
  executive: ExecutiveTemplate,
  creative: CreativeTemplate,
  fresh_graduate: FreshGraduateTemplate,
  stem_technical: StemTechnicalTemplate,
};

export const RESUME_TEMPLATE_REGISTRY: readonly ResumeTemplateRegistryEntry[] =
  RESUME_TEMPLATE_METADATA.map((meta) => ({
    meta,
    Component: TEMPLATE_COMPONENTS[meta.id],
  }));

export function getResumeTemplateEntry(
  id: ResumeTemplateId
): ResumeTemplateRegistryEntry {
  return (
    RESUME_TEMPLATE_REGISTRY.find((entry) => entry.meta.id === id) ||
    RESUME_TEMPLATE_REGISTRY[0]
  );
}
