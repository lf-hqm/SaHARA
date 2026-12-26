import React from 'react';
import type { ResumeTemplateId } from '../../shared/profileContracts';

interface TemplateThumbnailProps {
  templateId: ResumeTemplateId;
}

/**
 * Miniature structural wireframe preview accurately reflecting each template's
 * layout, header treatment, column structure, and visual hierarchy.
 */
export function TemplateThumbnail({ templateId }: TemplateThumbnailProps) {
  switch (templateId) {
    case 'ats_friendly':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden"
        >
          <div className="border-b border-[#111827] pb-1 space-y-1">
            <div className="h-2 w-16 rounded-[1px] bg-[#111827]" />
            <div className="h-1 w-24 rounded-[1px] bg-[#64748B]" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-10 bg-[#111827]" />
            <div className="h-1 w-full bg-[#CBD5E1]" />
            <div className="h-1 w-4/5 bg-[#CBD5E1]" />
          </div>
          <div className="space-y-1 pt-0.5">
            <div className="h-1 w-12 bg-[#111827]" />
            <div className="h-1 w-11/12 bg-[#CBD5E1]" />
            <div className="h-1 w-3/4 bg-[#CBD5E1]" />
          </div>
        </div>
      );

    case 'classic':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden"
        >
          <div className="border-b border-[#0D2942] pb-1.5 flex flex-col items-center gap-1">
            <div className="h-2 w-16 rounded-[1px] bg-[#0D2942]" />
            <div className="h-1 w-20 rounded-[1px] bg-[#94A3B8]" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <div className="h-1 w-8 bg-[#0D2942]" />
              <div className="h-px flex-1 bg-[#CBD5E1]" />
            </div>
            <div className="h-1 w-full bg-[#CBD5E1]" />
            <div className="h-1 w-4/5 bg-[#CBD5E1]" />
          </div>
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center gap-1">
              <div className="h-1 w-10 bg-[#0D2942]" />
              <div className="h-px flex-1 bg-[#CBD5E1]" />
            </div>
            <div className="h-1 w-5/6 bg-[#CBD5E1]" />
          </div>
        </div>
      );

    case 'modern':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white grid grid-cols-[33%_67%] overflow-hidden"
        >
          <div className="bg-[#EEF6F6] border-r border-[#DCE7E6] p-1.5 space-y-1.5">
            <div className="h-1 w-7 bg-[#008278]" />
            <div className="space-y-0.5">
              <div className="h-1 w-full bg-[#94A3B8]" />
              <div className="h-1 w-4/5 bg-[#CBD5E1]" />
            </div>
            <div className="h-1 w-6 bg-[#008278] pt-0.5" />
            <div className="space-y-0.5">
              <div className="h-1 w-full bg-[#CBD5E1]" />
              <div className="h-1 w-3/4 bg-[#CBD5E1]" />
            </div>
          </div>
          <div className="p-2 space-y-1.5">
            <div className="space-y-1 pb-1 border-b border-[#E2E8F0]">
              <div className="h-2 w-14 bg-[#0D2942]" />
              <div className="h-0.5 w-6 bg-[#008278]" />
            </div>
            <div className="space-y-1">
              <div className="h-1 w-10 bg-[#0D2942]" />
              <div className="h-1 w-full bg-[#CBD5E1]" />
              <div className="h-1 w-5/6 bg-[#CBD5E1]" />
            </div>
            <div className="space-y-1">
              <div className="h-1 w-8 bg-[#0D2942]" />
              <div className="h-1 w-4/5 bg-[#CBD5E1]" />
            </div>
          </div>
        </div>
      );

    case 'professional':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white flex flex-col overflow-hidden"
        >
          <div className="bg-[#0D2942] border-b-2 border-[#008278] px-2.5 py-2 flex items-center justify-between">
            <div className="space-y-1">
              <div className="h-2 w-14 bg-white" />
              <div className="h-1 w-10 bg-[#BEECE8]" />
            </div>
            <div className="space-y-0.5">
              <div className="h-0.5 w-7 bg-white/70" />
              <div className="h-0.5 w-7 bg-white/70" />
            </div>
          </div>
          <div className="p-2 space-y-1.5">
            <div className="border-b border-[#CBD5E1] pb-0.5">
              <div className="h-1 w-11 bg-[#0D2942]" />
            </div>
            <div className="h-1 w-full bg-[#CBD5E1]" />
            <div className="h-1 w-5/6 bg-[#CBD5E1]" />
            <div className="border-b border-[#CBD5E1] pb-0.5 pt-0.5">
              <div className="h-1 w-9 bg-[#0D2942]" />
            </div>
            <div className="h-1 w-4/5 bg-[#CBD5E1]" />
          </div>
        </div>
      );

    case 'executive':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden"
        >
          <div className="border-t-2 border-b border-[#0F172A] py-1 space-y-0.5">
            <div className="h-2 w-16 bg-[#0F172A]" />
            <div className="h-1 w-14 bg-[#1E3A5F]" />
          </div>
          <div className="rounded-[2px] border border-[#CBD5E1] bg-[#F8FAFC] p-1 space-y-0.5">
            <div className="h-1 w-10 bg-[#1E3A5F]" />
            <div className="h-1 w-full bg-[#94A3B8]" />
          </div>
          <div className="space-y-0.5">
            <div className="h-1 w-12 bg-[#0F172A]" />
            <div className="h-1 w-11/12 bg-[#CBD5E1]" />
            <div className="h-1 w-4/5 bg-[#CBD5E1]" />
          </div>
        </div>
      );

    case 'creative':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white flex flex-col overflow-hidden"
        >
          <div className="h-1.5 w-full bg-[#008278]" />
          <div className="px-2 py-1.5 border-b border-[#E2E8F0] space-y-0.5">
            <div className="h-2 w-14 bg-[#0D2942]" />
            <div className="h-1 w-10 bg-[#008278]" />
          </div>
          <div className="flex-1 grid grid-cols-[66%_34%]">
            <div className="p-1.5 space-y-1">
              <div className="rounded-[2px] border border-[#DCE7E6] bg-[#FAFDFC] p-1 space-y-0.5">
                <div className="h-1 w-10 bg-[#0D2942]" />
                <div className="h-1 w-full bg-[#CBD5E1]" />
              </div>
              <div className="h-1 w-4/5 bg-[#CBD5E1]" />
            </div>
            <div className="bg-[#F8FAFC] border-l border-[#E2E8F0] p-1.5 space-y-1">
              <div className="h-1 w-6 bg-[#0D2942]" />
              <div className="h-1 w-full bg-[#94A3B8]" />
              <div className="h-1 w-3/4 bg-[#CBD5E1]" />
            </div>
          </div>
        </div>
      );

    case 'fresh_graduate':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white flex flex-col overflow-hidden"
        >
          <div className="bg-[#F0FAF9] border-b border-[#BEECE8] px-2.5 py-1.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="h-2 w-14 bg-[#0D2942]" />
              <div className="h-1 w-10 bg-[#006B63]" />
            </div>
            <div className="h-2.5 w-8 rounded-[2px] border border-[#BEECE8] bg-white" />
          </div>
          <div className="p-2 space-y-1.5">
            <div className="h-1 w-10 bg-[#006B63]" />
            <div className="h-1 w-full bg-[#94A3B8]" />
            <div className="h-1 w-4/5 bg-[#CBD5E1]" />
            <div className="h-1 w-12 bg-[#006B63] pt-0.5" />
            <div className="h-1 w-11/12 bg-[#CBD5E1]" />
          </div>
        </div>
      );

    case 'stem_technical':
      return (
        <div
          aria-hidden="true"
          className="h-24 w-full rounded-md border border-[#CBD5E1] bg-white p-2.5 flex flex-col gap-1.5 overflow-hidden"
        >
          <div className="border-b-2 border-[#0D2942] pb-1 space-y-0.5">
            <div className="h-2 w-16 bg-[#0D2942]" />
            <div className="h-1 w-12 bg-[#006B63]" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <div className="h-1 w-2.5 bg-[#008278]" />
              <div className="h-1 w-10 bg-[#0D2942]" />
            </div>
            <div className="grid grid-cols-[32%_68%] gap-1">
              <div className="h-1 bg-[#475569]" />
              <div className="h-1 bg-[#CBD5E1]" />
              <div className="h-1 bg-[#475569]" />
              <div className="h-1 bg-[#CBD5E1]" />
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-1">
              <div className="h-1 w-2.5 bg-[#008278]" />
              <div className="h-1 w-12 bg-[#0D2942]" />
            </div>
            <div className="h-1 w-11/12 bg-[#CBD5E1]" />
          </div>
        </div>
      );
  }
}
