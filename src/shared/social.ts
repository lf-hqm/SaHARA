export type SocialPlatformId = 'tiktok' | 'instagram' | 'whatsapp';

export type SocialLinkPlacement =
  | 'landing_footer'
  | 'graduate_portal'
  | 'career_centre_portal'
  | 'employer_portal';

export type SocialAriaLabelKey = 'followTikTok' | 'followInstagram' | 'followWhatsApp';

export interface OfficialSocialLink {
  readonly id: SocialPlatformId;
  readonly name: string;
  readonly handle?: string;
  readonly url: string;
  readonly ariaLabelKey: SocialAriaLabelKey;
}

export const OFFICIAL_SOCIAL_HANDLE = '@sahara_kinatech';

/**
 * Centralised configuration for official KiNaTECH / SaHARA social media channels.
 * Reuse this array everywhere social links are rendered so official URLs stay consistent.
 */
export const OFFICIAL_SOCIAL_LINKS: readonly OfficialSocialLink[] = [
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: OFFICIAL_SOCIAL_HANDLE,
    url: 'https://www.tiktok.com/@sahara_kinatech?_r=1&_t=ZS-9CLQmnkCGl4',
    ariaLabelKey: 'followTikTok',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    handle: OFFICIAL_SOCIAL_HANDLE,
    url: 'https://www.instagram.com/sahara_kinatech?knvt=MTJ0dnozemFsdWFseQ==',
    ariaLabelKey: 'followInstagram',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Channel',
    url: 'https://whatsapp.com/channel/0029VbEl6jq0gcfIyseX8y3m',
    ariaLabelKey: 'followWhatsApp',
  },
] as const;
