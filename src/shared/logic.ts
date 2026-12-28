import type {
  AnalyticsSummary,
  Company,
  EmployerDemand,
  EmploymentStatus,
  GraduateProfile,
  QualificationLevel,
  Referral,
  ReferralStatus,
  TranscriptStatus,
} from './types.ts';

export const REFERRAL_PIPELINE_STEPS: ReferralStatus[] = [
  'Referred',
  'Shortlisted',
  'Interview Scheduled',
  'Offer Extended',
  'Placed',
];

export const ALL_REFERRAL_STATUSES: ReferralStatus[] = [
  ...REFERRAL_PIPELINE_STEPS,
  'Declined',
];

export const EMPLOYMENT_STATUS_OPTIONS: Array<{
  value: Exclude<EmploymentStatus, ''>;
  titleEn: string;
  titleBm: string;
  descEn: string;
  descBm: string;
}> = [
  {
    value: 'Looking for STEM/TVET Job',
    titleEn: 'Looking for a STEM or TVET job',
    titleBm: 'Mencari pekerjaan STEM atau TVET',
    descEn: 'Actively seeking a technical, engineering, science, computing, or vocational role.',
    descBm: 'Aktif mencari pekerjaan dalam bidang teknikal, kejuruteraan, sains, pengkomputeran atau vokasional.',
  },
  {
    value: 'Working in Field',
    titleEn: 'Working in my field',
    titleBm: 'Bekerja dalam bidang pengajian',
    descEn: 'Currently employed in a role related to your academic or vocational qualification.',
    descBm: 'Sedang bekerja dalam peranan yang berkaitan dengan kelayakan akademik atau vokasional anda.',
  },
  {
    value: 'Working Outside Field',
    titleEn: 'Working outside my field',
    titleBm: 'Bekerja di luar bidang pengajian',
    descEn: 'Currently employed in a different sector while open to relevant technical roles.',
    descBm: 'Sedang bekerja dalam sektor lain tetapi terbuka kepada peluang teknikal yang berkaitan.',
  },
  {
    value: 'Self-Employed / Freelance / Gig Work',
    titleEn: 'Self-employed, freelancing or doing gig work',
    titleBm: 'Bekerja sendiri, bebas (freelance) atau kerja gig',
    descEn: 'Running a small business, freelancing, contract projects, or helping in a family business.',
    descBm: 'Menjalankan perniagaan kecil, kerja bebas, projek kontrak atau membantu perniagaan keluarga.',
  },
  {
    value: 'Continuing Studies',
    titleEn: 'Continuing my studies',
    titleBm: 'Menyambung pengajian',
    descEn: 'Pursuing postgraduate study, advanced TVET certification, or professional training.',
    descBm: 'Mengikuti pengajian pascasiswazah, pensijilan TVET lanjutan atau latihan profesional.',
  },
];

export const DISCIPLINE_SKILL_SUGGESTIONS: Record<string, string[]> = {
  'Software Engineering': ['JavaScript', 'TypeScript', 'Python', 'SQL', 'Laravel', 'React', 'Git', 'REST APIs'],
  'Data Science': ['Python', 'Data Analysis', 'SQL', 'Power BI', 'Machine Learning', 'Statistics', 'Excel'],
  'Industrial Physics': ['Laboratory Testing', 'HPLC', 'FTIR', 'XRD', 'Instrumentation', 'Quality Control'],
  'Engineering': ['AutoCAD', 'Electrical Maintenance', 'Automation', 'PLC', 'Welding', 'SolidWorks', 'OSH Safety'],
  'Biotechnology & Science': ['Microbiology', 'PCR', 'Lab Safety', 'Sample Analysis', 'GMP Compliance', 'Report Writing'],
  'TVET Technical Trades': ['Electrical Wiring', 'HVAC Servicing', 'CNC Machining', 'Welding (SMAW/TIG)', 'Preventive Maintenance'],
};

export const PRACTICAL_SKILL_SUGGESTIONS = [
  'Technical Report Writing',
  'Laboratory Safety & Handling',
  'Equipment Calibration',
  'Troubleshooting & Diagnostics',
  'CAD Drafting',
  'System Testing & QA',
  'Field Sampling',
];

export const SOFT_SKILL_SUGGESTIONS = [
  'Team Collaboration',
  'Problem Solving',
  'Technical Communication',
  'Time Management',
  'Bilingual Presentation (EN/BM)',
  'Adaptability',
];

export const LANGUAGE_OPTIONS = [
  'Bahasa Melayu',
  'English',
  'Mandarin',
  'Kadazandusun',
  'Bajau',
  'Murut',
];

export const SABAH_LOCATIONS = [
  'Kota Kinabalu',
  'KKIP (Kota Kinabalu Industrial Park)',
  'Sandakan',
  'Tawau',
  'Lahad Datu',
  'Keningau',
  'Labuan',
  'Semporna',
  'Anywhere in Sabah',
  'Willing to Relocate (Malaysia)',
];

export const GRADUATION_YEAR_MIN = 1980;
export const GRADUATION_YEAR_MAX = 2035;

/**
 * Descending list of selectable graduation years from 2035 down to 1980 inclusive.
 */
export const GRADUATION_YEAR_OPTIONS: readonly number[] = Array.from(
  { length: GRADUATION_YEAR_MAX - GRADUATION_YEAR_MIN + 1 },
  (_, idx) => GRADUATION_YEAR_MAX - idx
);

export function isValidGraduationYear(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= GRADUATION_YEAR_MIN &&
    value <= GRADUATION_YEAR_MAX
  );
}

export function parseGraduationYear(value: unknown): {
  valid: boolean;
  value: number | null;
} {
  if (value === null || value === undefined) {
    return { valid: true, value: null };
  }
  if (typeof value === 'boolean') {
    return { valid: false, value: null };
  }
  const str = String(value).trim();
  if (str === '') {
    return { valid: true, value: null };
  }
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, value: null };
  }
  const num = Number(str);
  if (!isValidGraduationYear(num)) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

export const QUALIFICATION_LEVEL_OPTIONS: readonly Exclude<QualificationLevel, ''>[] = [
  'Bachelor Degree',
  'TVET Diploma',
  'SKM Certificate',
  'Postgraduate (Master / PhD)',
];

export const TRANSCRIPT_STATUS_OPTIONS: readonly Exclude<TranscriptStatus, ''>[] = [
  'Official Transcript Available',
  'Temporary / Provisional Transcript',
  'Final-Year Student (In Progress)',
];

export const AVAILABILITY_OPTIONS = [
  'Immediate',
  '2 Weeks Notice',
  '1 Month Notice',
  'After Graduation',
] as const;

export const EXPERIENCE_YEARS_OPTIONS = [
  'Fresh Graduate (No work experience yet)',
  'Less than 1 year (Internship)',
  '1–2 years',
  'More than 2 years',
] as const;

export const PROFILE_FIELD_MAX_LENGTHS = {
  full_name: 150,
  phone: 40,
  institution: 200,
  faculty: 200,
  programme: 200,
  career_summary: 1000,
  fyp_title: 200,
  fyp_summary: 2000,
  internship_org: 200,
  internship_role: 150,
  internship_summary: 2000,
  preferred_field: 200,
  portfolio_url: 300,
} as const;

export type ProfileLengthFieldKey = keyof typeof PROFILE_FIELD_MAX_LENGTHS;

export const PROFILE_ARRAY_FIELDS = [
  'technical_skills',
  'practical_skills',
  'soft_skills',
  'certifications',
  'languages',
] as const;

export type ProfileArrayFieldKey = (typeof PROFILE_ARRAY_FIELDS)[number];

export const PROFILE_ARRAY_MAX_ITEMS = 50;
export const PROFILE_ARRAY_MAX_ITEM_LENGTH = 80;

export function isStandardAvailability(value: string | null | undefined): boolean {
  if (!value) return true;
  return (AVAILABILITY_OPTIONS as readonly string[]).includes(value);
}

export function isStandardExperienceYears(value: string | null | undefined): boolean {
  if (!value) return true;
  return (EXPERIENCE_YEARS_OPTIONS as readonly string[]).includes(value);
}

export interface ResumeContactItem {
  type: 'email' | 'phone' | 'portfolio';
  value: string;
  href?: string;
}

/**
 * Builds the contact header items for the generated resume.
 * Intentionally excludes preferred_location because it represents desired work
 * location rather than the user's current residential address.
 */
export function getResumeContactItems(profile: Partial<GraduateProfile>): ResumeContactItem[] {
  const items: ResumeContactItem[] = [];
  const email = typeof profile.email === 'string' ? profile.email.trim() : '';
  if (email) {
    items.push({ type: 'email', value: email });
  }
  const phone = typeof profile.phone === 'string' ? profile.phone.trim() : '';
  if (phone) {
    items.push({ type: 'phone', value: phone });
  }
  const portfolioRaw = typeof profile.portfolio_url === 'string' ? profile.portfolio_url.trim() : '';
  if (portfolioRaw) {
    const check = validatePortfolioUrl(portfolioRaw);
    if (check.valid && check.normalized) {
      items.push({ type: 'portfolio', value: portfolioRaw, href: check.normalized });
    }
  }
  return items;
}

export function normalizeDisplayStringList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export interface ResumeSkillsAndLanguages {
  technical_skills: string[];
  practical_skills: string[];
  soft_skills: string[];
  languages: string[];
  hasTechnicalSkills: boolean;
  hasPracticalSkills: boolean;
  hasSoftSkills: boolean;
  hasAnySkills: boolean;
  hasLanguages: boolean;
}

/**
 * Normalizes resume skills and languages independently so languages render
 * whenever valid language entries exist even if all skill arrays are empty.
 */
export function getResumeSkillsAndLanguages(
  profile: Partial<GraduateProfile>
): ResumeSkillsAndLanguages {
  const technical_skills = normalizeDisplayStringList(profile.technical_skills);
  const practical_skills = normalizeDisplayStringList(profile.practical_skills);
  const soft_skills = normalizeDisplayStringList(profile.soft_skills);
  const languages = normalizeDisplayStringList(profile.languages);
  const hasTechnicalSkills = technical_skills.length > 0;
  const hasPracticalSkills = practical_skills.length > 0;
  const hasSoftSkills = soft_skills.length > 0;
  return {
    technical_skills,
    practical_skills,
    soft_skills,
    languages,
    hasTechnicalSkills,
    hasPracticalSkills,
    hasSoftSkills,
    hasAnySkills: hasTechnicalSkills || hasPracticalSkills || hasSoftSkills,
    hasLanguages: languages.length > 0,
  };
}

export interface ChecklistItem {
  id: 'education' | 'skills' | 'experience' | 'employment' | 'sharing';
  labelEn: string;
  labelBm: string;
  completed: boolean;
  targetSection: 'education' | 'skills' | 'experience' | 'employment' | 'settings';
}

export function getProfileChecklist(profile: Partial<GraduateProfile>): ChecklistItem[] {
  const educationDone = Boolean(
    profile.institution?.trim() &&
      profile.qualification_level?.trim() &&
      profile.programme?.trim() &&
      isValidGraduationYear(profile.graduation_year)
  );

  const skillsDone = Boolean(
    Array.isArray(profile.technical_skills) && profile.technical_skills.length > 0
  );

  const hasFyp = Boolean(profile.fyp_not_applicable || profile.fyp_title?.trim());
  const hasInternship = Boolean(
    profile.internship_not_applicable || profile.internship_org?.trim()
  );
  const experienceDone = hasFyp && hasInternship;

  const employmentDone = Boolean(
    profile.employment_status && profile.employment_status.trim().length > 0
  );

  const sharingDone = Boolean(profile.account_consent);

  return [
    {
      id: 'education',
      labelEn: 'Complete education information',
      labelBm: 'Lengkapkan maklumat pendidikan',
      completed: educationDone,
      targetSection: 'education',
    },
    {
      id: 'skills',
      labelEn: 'Add technical skills',
      labelBm: 'Tambah kemahiran teknikal',
      completed: skillsDone,
      targetSection: 'skills',
    },
    {
      id: 'experience',
      labelEn: 'Add projects or practical experience',
      labelBm: 'Tambah projek atau pengalaman praktikal',
      completed: experienceDone,
      targetSection: 'experience',
    },
    {
      id: 'employment',
      labelEn: 'Confirm employment status',
      labelBm: 'Sahkan status pekerjaan',
      completed: employmentDone,
      targetSection: 'employment',
    },
    {
      id: 'sharing',
      labelEn: 'Review profile-sharing preferences',
      labelBm: 'Semak tetapan perkongsian profil',
      completed: sharingDone,
      targetSection: 'settings',
    },
  ];
}

/**
 * Calculates profile completion strictly from meaningful user-supplied data.
 * Never fabricates credit for empty defaults.
 */
export function calculateProfileCompletion(profile: Partial<GraduateProfile>): number {
  let points = 0;
  const maxPoints = 100;

  // Basic identity (15)
  if (profile.full_name?.trim()) points += 10;
  if (profile.email?.trim()) points += 5;

  // Education (25)
  if (profile.institution?.trim()) points += 5;
  if (profile.qualification_level?.trim()) points += 5;
  if (profile.programme?.trim()) points += 10;
  if (isValidGraduationYear(profile.graduation_year)) {
    points += 5;
  }

  // Technical & practical skills (20)
  if (Array.isArray(profile.technical_skills) && profile.technical_skills.length > 0) points += 15;
  if (
    (Array.isArray(profile.practical_skills) && profile.practical_skills.length > 0) ||
    (Array.isArray(profile.soft_skills) && profile.soft_skills.length > 0)
  ) {
    points += 5;
  }

  // Projects / practical experience (15)
  if (profile.fyp_not_applicable || profile.fyp_title?.trim()) points += 8;
  if (profile.internship_not_applicable || profile.internship_org?.trim()) points += 7;

  // Employment status & preferences (20)
  if (profile.employment_status?.trim()) points += 10;
  if (profile.preferred_field?.trim() || profile.preferred_location?.trim()) points += 5;
  if (profile.availability?.trim() || (Array.isArray(profile.languages) && profile.languages.length > 0)) {
    points += 5;
  }

  // Explicit account consent (5)
  if (profile.account_consent) points += 5;

  return Math.min(maxPoints, Math.max(0, Math.round(points)));
}

const MYKAD_REGEX = /\b\d{6}[-\s]?\d{2}[-\s]?\d{4}\b/;
const MYKAD_STRICT_HYPHEN_REGEX = /\b\d{6}[-\s]\d{2}[-\s]\d{4}\b/;
const MALAYSIAN_INTL_MOBILE_REGEX = /^\+?601\d{8,9}$/;
const PROHIBITED_FIELD_KEYS = [
  'mykad',
  'ic_number',
  'ic_no',
  'nric',
  'identity_card',
  'mykad_image',
  'ic_upload',
  'ic_photo',
  'home_address',
];

function valueContainsMyKad(value: string, fieldKey = ''): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Allow valid Malaysian international mobile numbers (+6011xxxxxxxx) in phone fields
  if (
    (fieldKey === 'phone' || fieldKey === 'contact_phone') &&
    MALAYSIAN_INTL_MOBILE_REGEX.test(trimmed.replace(/[\s-]/g, '')) &&
    !MYKAD_STRICT_HYPHEN_REGEX.test(trimmed)
  ) {
    return false;
  }
  return MYKAD_REGEX.test(trimmed);
}

export function containsSensitiveIdData(payload: unknown): { blocked: boolean; reason?: string } {
  if (!payload || typeof payload !== 'object') {
    if (typeof payload === 'string' && valueContainsMyKad(payload)) {
      return {
        blocked: true,
        reason:
          'For your privacy, please do not enter a MyKad or identity card number. SaHARA never requires MyKad numbers or IC uploads.',
      };
    }
    return { blocked: false };
  }

  const stack: unknown[] = [payload];
  const seen = new Set<unknown>();

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);

    if (Array.isArray(current)) {
      for (const item of current) {
        if (typeof item === 'string' && valueContainsMyKad(item)) {
          return {
            blocked: true,
            reason:
              'For your privacy, please do not enter a MyKad or identity card number. SaHARA never requires MyKad numbers or IC uploads.',
          };
        }
        if (item && typeof item === 'object') stack.push(item);
      }
      continue;
    }

    for (const [key, value] of Object.entries(current as Record<string, unknown>)) {
      const lowerKey = key.toLowerCase();
      if (PROHIBITED_FIELD_KEYS.some((forbidden) => lowerKey.includes(forbidden))) {
        return {
          blocked: true,
          reason:
            'SaHARA does not collect MyKad numbers, identity card uploads, or home addresses to protect graduate privacy.',
        };
      }
      if (typeof value === 'string' && valueContainsMyKad(value, lowerKey)) {
        return {
          blocked: true,
          reason:
            'For your privacy, please remove any MyKad or 12-digit identity card number before saving.',
        };
      }
      if (value && typeof value === 'object') {
        stack.push(value);
      }
    }
  }

  return { blocked: false };
}

export function validatePortfolioUrl(url: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = (url || '').trim();
  if (!trimmed) return { valid: true, normalized: '' };

  // Explicitly block dangerous or non-web URI schemes before normalizing
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a standard web link starting with https:// or http://.',
    };
  }

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        valid: false,
        normalized: '',
        error: 'Please enter a standard web link starting with https:// or http://.',
      };
    }
    if (!parsed.hostname.includes('.')) {
      return {
        valid: false,
        normalized: '',
        error: 'Please enter a valid web address (for example, https://linkedin.com/in/your-name).',
      };
    }
    return { valid: true, normalized: parsed.toString() };
  } catch {
    return {
      valid: false,
      normalized: '',
      error: 'Please enter a valid portfolio or professional profile link.',
    };
  }
}

export function validateCompanyVerificationInput(input: {
  background_checked?: boolean;
  loi_reference?: string;
  reviewed_by?: string;
  safety_scope_notes?: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.background_checked) {
    errors.push('Please confirm that an institutional background review has been performed.');
  }
  const loi = (input.loi_reference || '').trim();
  if (loi.length < 4) {
    errors.push('Please record the genuine Letter of Intent (LOI) or institutional cooperation reference.');
  }
  if (/^(auto|tbd|n\/a|none|test|fake|placeholder)$/i.test(loi)) {
    errors.push('Please enter a genuine institutional reference code rather than a placeholder.');
  }
  if (!(input.reviewed_by || '').trim() || (input.reviewed_by || '').trim().length < 2) {
    errors.push('Please record the name of the reviewing career centre officer.');
  }
  if (!(input.safety_scope_notes || '').trim() || (input.safety_scope_notes || '').trim().length < 8) {
    errors.push('Please add brief safety or institutional scope notes for this review.');
  }
  return { valid: errors.length === 0, errors };
}

const PLACEHOLDER_LOI_REGEX = /^(auto|tbd|n\/a|none|test|fake|placeholder)$/i;

export function canReceiveReferral(company: Pick<Company, 'verification_status' | 'background_checked' | 'loi_reference'>): boolean {
  const loi = typeof company.loi_reference === 'string' ? company.loi_reference.trim() : '';
  return (
    company.verification_status === 'verified' &&
    Boolean(company.background_checked) &&
    loi.length >= 4 &&
    !PLACEHOLDER_LOI_REGEX.test(loi)
  );
}

const MASKED_CONTACT_FALLBACK = 'Hidden until career centre referral';

const VALID_QUALIFICATION_LEVEL_SET = new Set<string>(QUALIFICATION_LEVEL_OPTIONS);
const VALID_TRANSCRIPT_STATUS_SET = new Set<string>(TRANSCRIPT_STATUS_OPTIONS);
const VALID_EMPLOYMENT_STATUS_SET = new Set<string>(
  EMPLOYMENT_STATUS_OPTIONS.map((option) => option.value)
);

export function sanitizeQualificationLevelEnum(raw: unknown): QualificationLevel {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return VALID_QUALIFICATION_LEVEL_SET.has(trimmed) ? (trimmed as QualificationLevel) : '';
}

export function sanitizeTranscriptStatusEnum(raw: unknown): TranscriptStatus {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return VALID_TRANSCRIPT_STATUS_SET.has(trimmed) ? (trimmed as TranscriptStatus) : '';
}

export function sanitizeEmploymentStatusEnum(raw: unknown): EmploymentStatus {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return VALID_EMPLOYMENT_STATUS_SET.has(trimmed) ? (trimmed as EmploymentStatus) : '';
}

export function maskEmail(email: string): string {
  if (typeof email !== 'string') return MASKED_CONTACT_FALLBACK;
  const trimmed = email.trim();
  if (!trimmed || /\s/.test(trimmed)) return MASKED_CONTACT_FALLBACK;

  const parts = trimmed.split('@');
  if (parts.length !== 2) return MASKED_CONTACT_FALLBACK;

  const [local, domain] = parts;
  if (!local || !domain || !/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(domain)) {
    return MASKED_CONTACT_FALLBACK;
  }

  if (local.length <= 1) {
    return `***@${domain}`;
  }
  if (local.length === 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  if (typeof phone !== 'string') return MASKED_CONTACT_FALLBACK;
  const clean = phone.trim();
  if (!clean) return MASKED_CONTACT_FALLBACK;

  const digits = clean.replace(/\D/g, '');
  if (digits.length < 7) return MASKED_CONTACT_FALLBACK;

  const prefix = clean.startsWith('+') ? `+${digits.slice(0, 3)}` : digits.slice(0, 3);
  return `${prefix}-***-****`;
}

const MASKED_TEXT_MAILTO_RE = /\bmailto:\s*[^\s<>(),;]+/gi;
const MASKED_TEXT_TEL_RE = /\btel:\s*[+\d().\-\s]{5,}\d/gi;
const MASKED_TEXT_EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const MASKED_TEXT_HTTP_URL_RE = /\bhttps?:\/\/[^\s<>(),;]*[^\s<>(),;.!?]/gi;
const MASKED_TEXT_WWW_URL_RE = /\bwww\.[^\s<>(),;]*[^\s<>(),;.!?]/gi;
const MASKED_TEXT_SOCIAL_URL_RE =
  /\b(?:[A-Za-z0-9-]+\.)?(?:linkedin\.com|github\.com|gitlab\.com|bitbucket\.org|wa\.me|whatsapp\.com|t\.me|telegram\.me|instagram\.com|facebook\.com|fb\.com|x\.com|twitter\.com|tiktok\.com|youtube\.com|youtu\.be|behance\.net|dribbble\.com|linktr\.ee|bio\.link|medium\.com|notion\.site|vercel\.app|netlify\.app|github\.io)(?:\/[^\s<>(),;]*[^\s<>(),;.!?])?/gi;
const MASKED_TEXT_BARE_DOMAIN_RE =
  /\b(?:[A-Za-z0-9][A-Za-z0-9-]{1,61}\.)+(?:com|org|edu|gov|my|sg|uk|au|io|dev|co|me|app|site|info|biz|tech|xyz|online|invalid)(?:\/[^\s<>(),;]*[^\s<>(),;.!?])?(?=\b|[\s,;)!?\]]|$)/gi;
const MASKED_TEXT_INTL_PHONE_RE = /(?<!\d)(?:\+|00)\s?\d{1,3}(?:[\s().-]*\d){6,12}\b/g;
const MASKED_TEXT_PAREN_PHONE_RE = /\(\s*0?\d{2,4}\s*\)[\s.-]*\d(?:[\s.-]*\d){5,9}\b/g;
const MASKED_TEXT_MY_PHONE_RE = /(?<![A-Za-z0-9])(?:60[\s().-]*|0)(?:1[0-9]|[3-9]\d?)(?:[\s().-]*\d){6,8}\b/g;

function countAsciiDigits(value: string): number {
  return value.replace(/\D/g, '').length;
}

export function scrubContactInfoFromText(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(MASKED_TEXT_MAILTO_RE, '[redacted-email]')
    .replace(MASKED_TEXT_TEL_RE, '[redacted-phone]')
    .replace(MASKED_TEXT_EMAIL_RE, '[redacted-email]')
    .replace(MASKED_TEXT_HTTP_URL_RE, '[redacted-link]')
    .replace(MASKED_TEXT_WWW_URL_RE, '[redacted-link]')
    .replace(MASKED_TEXT_SOCIAL_URL_RE, '[redacted-link]')
    .replace(MASKED_TEXT_BARE_DOMAIN_RE, '[redacted-link]')
    .replace(MASKED_TEXT_INTL_PHONE_RE, (match) => {
      const digits = countAsciiDigits(match);
      return digits >= 8 && digits <= 15 ? '[redacted-phone]' : match;
    })
    .replace(MASKED_TEXT_PAREN_PHONE_RE, (match) => {
      const digits = countAsciiDigits(match);
      return digits >= 8 && digits <= 15 ? '[redacted-phone]' : match;
    })
    .replace(MASKED_TEXT_MY_PHONE_RE, (match) => {
      const digits = countAsciiDigits(match);
      return digits >= 9 && digits <= 12 ? '[redacted-phone]' : match;
    });
}

function sanitizeLegacyOptionOrText(
  raw: string | null | undefined,
  isStandardOption: (value: string | null | undefined) => boolean
): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return isStandardOption(trimmed) ? trimmed : scrubContactInfoFromText(trimmed);
}

export interface EmployerMaskedGraduatePreview {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  portfolio_url: '';
  institution: string;
  faculty: string;
  qualification_level: QualificationLevel;
  programme: string;
  graduation_year: number | null;
  transcript_status: TranscriptStatus;
  technical_skills: string[];
  practical_skills: string[];
  soft_skills: string[];
  fyp_title: string;
  certifications: string[];
  employment_status: EmploymentStatus;
  preferred_field: string;
  preferred_location: string;
  availability: string;
  experience_years: string;
  expected_salary_rm: number | null;
  languages: string[];
  employer_preview_consent: true;
  is_masked_preview: true;
}

const MASKED_TEXT_HANDLE_RE = /(?<![A-Za-z0-9._%+-])@[A-Za-z0-9_.-]{2,32}\b/g;

const IDENTITY_CONNECTOR_STOPWORDS = new Set([
  'bin',
  'binti',
  'bte',
  'anak',
  'dan',
  'the',
  'and',
  'for',
  'with',
  'from',
]);

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildIdentityTokens(
  profile: Pick<GraduateProfile, 'full_name' | 'email' | 'phone'>
): string[] {
  const tokens = new Set<string>();
  const fullName = String(profile.full_name || '').trim();
  if (fullName.length >= 3) {
    tokens.add(fullName);
    for (const part of fullName.split(/[\s,./()-]+/)) {
      const cleaned = part.trim();
      if (cleaned.length >= 3 && !IDENTITY_CONNECTOR_STOPWORDS.has(cleaned.toLowerCase())) {
        tokens.add(cleaned);
      }
    }
  }
  const email = String(profile.email || '').trim();
  const atIndex = email.indexOf('@');
  if (atIndex > 0) {
    const localPart = email.slice(0, atIndex);
    if (localPart.length >= 3) tokens.add(localPart);
    for (const part of localPart.split(/[._+-]+/)) {
      const cleaned = part.trim();
      if (cleaned.length >= 3 && !IDENTITY_CONNECTOR_STOPWORDS.has(cleaned.toLowerCase())) {
        tokens.add(cleaned);
      }
    }
  }
  const phoneDigits = String(profile.phone || '').replace(/\D/g, '');
  if (phoneDigits.length >= 7) {
    tokens.add(phoneDigits);
    tokens.add(phoneDigits.slice(-4));
  }
  // Sort longest first so full names match before single words
  return Array.from(tokens).sort((a, b) => b.length - a.length);
}

export function scrubCandidateIdentityFromText(
  raw: string | null | undefined,
  profile: Pick<GraduateProfile, 'full_name' | 'email' | 'phone'>
): string {
  let scrubbed = scrubContactInfoFromText(raw).replace(MASKED_TEXT_HANDLE_RE, '[redacted-handle]');
  if (!scrubbed) return '';

  const tokens = buildIdentityTokens(profile);
  for (const token of tokens) {
    const isDigitsOnly = /^\d+$/.test(token);
    const re = isDigitsOnly
      ? new RegExp(`(?<!\\d)${escapeRegexLiteral(token)}(?!\\d)`, 'g')
      : new RegExp(`(?<![A-Za-z0-9])${escapeRegexLiteral(token)}(?![A-Za-z0-9])`, 'gi');
    scrubbed = scrubbed.replace(re, '[redacted]');
  }
  return scrubbed;
}

function fnv1a32Hex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function buildOpaqueFallbackTokens(profile: Pick<GraduateProfile, 'id' | 'user_id'>): {
  alias: string;
  opaqueId: string;
} {
  const seedInput = `sahara:preview-fallback:v1:${String(profile.id || '')}:${String(profile.user_id || '')}`;
  const h1 = fnv1a32Hex(seedInput, 0x811c9dc5);
  const h2 = fnv1a32Hex(`b:${seedInput}`, 0x9e3779b9);
  const h3 = fnv1a32Hex(`c:${seedInput}`, 0x85ebca6b);
  return {
    alias: `Candidate #${h1.slice(0, 6).toUpperCase()}`,
    opaqueId: `preview-${h2}${h3}`,
  };
}

export interface EmployerMaskedPreviewOptions {
  alias?: string;
  opaqueId?: string;
}

/**
 * Constructs an employer masked discovery preview using an explicit allowlist ONLY.
 * - Fail-closed consent gate: requires BOTH `account_consent === true` AND
 *   `employer_preview_consent === true` (strict Booleans).
 * - Replaces candidate names and readable record IDs with opaque server-projected tokens.
 * - Blanks email, phone, and portfolio_url (no identifying contact fragments).
 * - Scrubs embedded contact details, handles, URLs, and self-identifying candidate tokens
 *   across ALL user-controlled free-text fields.
 * - Never mutates the input profile record.
 */
export function maskGraduateForEmployerPreview(
  profile: GraduateProfile,
  options?: EmployerMaskedPreviewOptions
): EmployerMaskedGraduatePreview | null {
  if (profile.account_consent !== true || profile.employer_preview_consent !== true) {
    return null;
  }

  const fallback = buildOpaqueFallbackTokens(profile);
  const scrub = (val: string | null | undefined) => scrubCandidateIdentityFromText(val, profile);

  return {
    id: options?.opaqueId || fallback.opaqueId,
    full_name: options?.alias || fallback.alias,
    email: '',
    phone: '',
    portfolio_url: '',
    institution: scrub(String(profile.institution || '')),
    faculty: scrub(String(profile.faculty || '')),
    qualification_level: sanitizeQualificationLevelEnum(profile.qualification_level),
    programme: scrub(String(profile.programme || '')),
    graduation_year:
      typeof profile.graduation_year === 'number' ? profile.graduation_year : null,
    transcript_status: sanitizeTranscriptStatusEnum(profile.transcript_status),
    technical_skills: normalizeDisplayStringList(profile.technical_skills).map(scrub),
    practical_skills: normalizeDisplayStringList(profile.practical_skills).map(scrub),
    soft_skills: normalizeDisplayStringList(profile.soft_skills).map(scrub),
    fyp_title: scrub(profile.fyp_title),
    certifications: normalizeDisplayStringList(profile.certifications).map(scrub),
    employment_status: sanitizeEmploymentStatusEnum(profile.employment_status),
    preferred_field: scrub(profile.preferred_field),
    preferred_location: scrub(profile.preferred_location),
    availability: sanitizeLegacyOptionOrText(profile.availability, isStandardAvailability)
      ? scrub(sanitizeLegacyOptionOrText(profile.availability, isStandardAvailability))
      : '',
    experience_years: sanitizeLegacyOptionOrText(
      profile.experience_years,
      isStandardExperienceYears
    )
      ? scrub(sanitizeLegacyOptionOrText(profile.experience_years, isStandardExperienceYears))
      : '',
    expected_salary_rm:
      typeof profile.expected_salary_rm === 'number' ? profile.expected_salary_rm : null,
    languages: normalizeDisplayStringList(profile.languages).map(scrub),
    employer_preview_consent: true,
    is_masked_preview: true,
  };
}

export function isProfileRequiringUpdate(profile: GraduateProfile, nowMs = Date.now()): boolean {
  if (profile.completion_score < 80) return true;
  if (!profile.employment_status) return true;
  const lastDate = profile.employment_status_updated_at || profile.updated_at;
  if (!lastDate) return true;
  const ageDays = (nowMs - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24);
  return ageDays > 180;
}

export function computeAnalytics(
  graduates: GraduateProfile[],
  companies: Company[],
  referrals: Referral[],
  demands: EmployerDemand[],
  nowMs = Date.now()
): AnalyticsSummary {
  let seeking = 0;
  let inField = 0;
  let outsideField = 0;
  let gig = 0;
  let studies = 0;
  let unconfirmed = 0;
  let requiringUpdates = 0;

  const cohortMap = new Map<string, { year: string; total: number; employed_or_gig: number; seeking: number }>();
  const qualMap = new Map<string, number>();

  for (const year of ['2024', '2025', '2026', '2027']) {
    cohortMap.set(year, { year, total: 0, employed_or_gig: 0, seeking: 0 });
  }

  for (const g of graduates) {
    if (isProfileRequiringUpdate(g, nowMs)) requiringUpdates += 1;

    switch (g.employment_status) {
      case 'Looking for STEM/TVET Job':
        seeking += 1;
        break;
      case 'Working in Field':
        inField += 1;
        break;
      case 'Working Outside Field':
        outsideField += 1;
        break;
      case 'Self-Employed / Freelance / Gig Work':
        gig += 1;
        break;
      case 'Continuing Studies':
        studies += 1;
        break;
      default:
        unconfirmed += 1;
        break;
    }

    const yrKey = g.graduation_year ? String(g.graduation_year) : 'Unspecified';
    if (!cohortMap.has(yrKey)) {
      cohortMap.set(yrKey, { year: yrKey, total: 0, employed_or_gig: 0, seeking: 0 });
    }
    const entry = cohortMap.get(yrKey)!;
    entry.total += 1;
    if (
      g.employment_status === 'Working in Field' ||
      g.employment_status === 'Working Outside Field' ||
      g.employment_status === 'Self-Employed / Freelance / Gig Work'
    ) {
      entry.employed_or_gig += 1;
    }
    if (g.employment_status === 'Looking for STEM/TVET Job') {
      entry.seeking += 1;
    }

    const qLevel = g.qualification_level || 'Unspecified';
    qualMap.set(qLevel, (qualMap.get(qLevel) || 0) + 1);
  }

  const activeReferrals = referrals.filter(
    (r) => r.status !== 'Placed' && r.status !== 'Declined'
  ).length;
  const placedReferrals = referrals.filter((r) => r.status === 'Placed').length;

  const verifiedCompanies = companies.filter((c) => c.verification_status === 'verified').length;
  const pendingCompanies = companies.filter((c) => c.verification_status === 'pending').length;
  const revokedCompanies = companies.filter((c) => c.verification_status === 'revoked').length;
  const openDemands = demands.filter((d) => d.status !== 'Fulfilled').length;

  return {
    total_graduates: graduates.length,
    seeking_employment: seeking,
    employed_in_field: inField,
    employed_outside_field: outsideField,
    self_employed_gig: gig,
    continuing_studies: studies,
    status_unconfirmed: unconfirmed,
    profiles_requiring_updates: requiringUpdates,
    active_referrals: activeReferrals,
    placed_referrals: placedReferrals,
    verified_companies: verifiedCompanies,
    pending_companies: pendingCompanies,
    revoked_companies: revokedCompanies,
    open_employer_requests: openDemands,
    cohort_breakdown: Array.from(cohortMap.values()).sort((a, b) => a.year.localeCompare(b.year)),
    qualification_breakdown: Array.from(qualMap.entries()).map(([level, count]) => ({ level, count })),
    status_breakdown: [
      { status: 'Looking for STEM/TVET Job', count: seeking },
      { status: 'Working in Field', count: inField },
      { status: 'Working Outside Field', count: outsideField },
      { status: 'Self-Employed / Freelance / Gig Work', count: gig },
      { status: 'Continuing Studies', count: studies },
      { status: 'Not Confirmed Yet', count: unconfirmed },
    ],
  };
}

/**
 * Prevents spreadsheet formula injection (CSV/Excel DDE) by neutralizing cells starting
 * with =, +, -, @, tab, carriage return, or leading whitespace preceding formula characters.
 * Preserves RFC 4180 CSV escaping for commas, quotes, and line breaks without mutating DB values.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const hasLeadingFormulaOrControl = /^[\t\r]|^\s*[=+\-@]/.test(str);
  const cleaned = str.replace(/\r\n|\r|\n/g, ' ').trim();
  const neutralized =
    hasLeadingFormulaOrControl || /^[=+\-@\t\r]/.test(cleaned)
      ? `'${cleaned}`
      : cleaned;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildDeduplicatedGraduatesCsv(graduates: GraduateProfile[]): string {
  const seenEmails = new Set<string>();
  const deduped: GraduateProfile[] = [];
  for (const g of graduates) {
    const key = (g.email || g.id).toLowerCase().trim();
    if (seenEmails.has(key)) continue;
    seenEmails.add(key);
    deduped.push(g);
  }

  const notice =
    '# SaHARA Institutional Graduate Records Export (Not an automatically verified MOHE/SKPG submission)';
  const headers = [
    'Graduate ID',
    'Full Name',
    'Email',
    'Institution',
    'Faculty',
    'Qualification Level',
    'Programme',
    'Graduation Cohort',
    'Transcript Status',
    'Technical Skills',
    'Employment Status',
    'Employment Status Updated',
    'Preferred Location',
    'Availability',
    'Profile Completion (%)',
    'Employer Preview Consent',
  ];

  const rows = deduped.map((g) =>
    [
      g.id,
      g.full_name,
      g.email,
      g.institution,
      g.faculty,
      g.qualification_level,
      g.programme,
      g.graduation_year ?? '',
      g.transcript_status,
      (g.technical_skills || []).join('; '),
      g.employment_status || 'Not Confirmed Yet',
      g.employment_status_updated_at ? g.employment_status_updated_at.slice(0, 10) : '',
      g.preferred_location,
      g.availability,
      g.completion_score,
      g.employer_preview_consent ? 'Yes' : 'No',
    ]
      .map(sanitizeCsvCell)
      .join(',')
  );

  return [notice, headers.map(sanitizeCsvCell).join(','), ...rows].join('\n');
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not recorded yet';
  return d.toLocaleDateString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const HONORIFIC_PREFIXES = new Set([
  'dr',
  'dr.',
  'prof',
  'prof.',
  'puan',
  'pn',
  'pn.',
  'encik',
  'en',
  'en.',
  'cik',
  'mr',
  'mr.',
  'ms',
  'ms.',
  'mrs',
  'mrs.',
  'ir',
  'ir.',
  'ts',
  'ts.',
  'datuk',
  'dato',
  "dato'",
]);

export function getFirstName(fullName: string | undefined | null): string {
  const trimmed = (fullName || '').trim();
  if (!trimmed) return 'there';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2 && HONORIFIC_PREFIXES.has(parts[0].toLowerCase())) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
}

export type PasswordPairValidationReason =
  | 'valid'
  | 'weak_password'
  | 'missing_confirmation'
  | 'mismatch';

export type ConfirmPasswordInlineStatus = 'idle' | 'missing' | 'mismatch' | 'match';

/**
 * Checks existing SaHARA password strength requirements without trimming or modifying input:
 * minimum 8 characters, at least one letter, and at least one number.
 */
export function isValidRegistrationPassword(password: string): boolean {
  return (
    typeof password === 'string' &&
    password.length >= 8 &&
    /[A-Za-z]/.test(password) &&
    /\d/.test(password)
  );
}

/**
 * Validates registration password strength and exact case-sensitive confirmation match
 * without trimming or altering either input.
 */
export function validateRegistrationPasswordPair(
  password: string,
  confirmPassword: string
): { valid: boolean; reason: PasswordPairValidationReason } {
  if (!isValidRegistrationPassword(password)) {
    return { valid: false, reason: 'weak_password' };
  }
  if (typeof confirmPassword !== 'string' || confirmPassword.length === 0) {
    return { valid: false, reason: 'missing_confirmation' };
  }
  if (password !== confirmPassword) {
    return { valid: false, reason: 'mismatch' };
  }
  return { valid: true, reason: 'valid' };
}

/**
 * Computes inline feedback state for the Confirm Password input without showing
 * premature errors before the user interacts with the confirmation field.
 */
export function getConfirmPasswordStatus(
  password: string,
  confirmPassword: string,
  interacted: boolean
): ConfirmPasswordInlineStatus {
  if (!interacted && confirmPassword.length === 0) {
    return 'idle';
  }
  if (confirmPassword.length === 0) {
    return 'missing';
  }
  if (password !== confirmPassword) {
    return 'mismatch';
  }
  return 'match';
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());
}

/**
 * Inspects top-level fields of a form payload using the existing PDPA MyKad guard
 * and identifies the first field containing prohibited identity-card data so errors
 * can be placed inline next to the offending control.
 */
export function findSensitiveIdField(
  payload: Record<string, unknown>
): { field: string; reason: string } | null {
  for (const [key, value] of Object.entries(payload)) {
    const check = containsSensitiveIdData({ [key]: value });
    if (check.blocked) {
      return {
        field: key,
        reason:
          check.reason ||
          'For your privacy, please remove any MyKad or 12-digit identity card number before saving.',
      };
    }
  }
  return null;
}

/**
 * Validates optional expected monthly salary matching the server rule:
 * blank/null is allowed; otherwise must be an integer between RM 0 and RM 1,000,000.
 */
export function validateExpectedSalary(raw: string | number | null | undefined): {
  valid: boolean;
  reason?: 'invalid_salary';
} {
  if (raw === null || raw === undefined) return { valid: true };
  const str = String(raw).trim();
  if (str === '') return { valid: true };
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    return { valid: false, reason: 'invalid_salary' };
  }
  const num = Number(str);
  if (!Number.isInteger(num) || num < 0 || num > 1_000_000) {
    return { valid: false, reason: 'invalid_salary' };
  }
  return { valid: true };
}

export type LoginFieldKey = 'email' | 'password';
export type LoginFieldErrors = Partial<Record<LoginFieldKey, 'invalid_email' | 'missing_password'>>;

export function validateLoginInput(email: string, password: string): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  if (!isValidEmailAddress(email)) {
    errors.email = 'invalid_email';
  }
  if (!password) {
    errors.password = 'missing_password';
  }
  return errors;
}

export type CompanyVerificationFieldKey =
  | 'background_checked'
  | 'loi_reference'
  | 'reviewed_by'
  | 'safety_scope_notes';

export type CompanyVerificationFieldErrors = Partial<Record<CompanyVerificationFieldKey, string>>;

/**
 * Field-level version of validateCompanyVerificationInput that maps every failed
 * verification check to its exact form field while preserving identical rules.
 */
export function validateCompanyVerificationFields(input: {
  background_checked?: boolean;
  loi_reference?: string;
  reviewed_by?: string;
  safety_scope_notes?: string;
}): { valid: boolean; fieldErrors: CompanyVerificationFieldErrors } {
  const fieldErrors: CompanyVerificationFieldErrors = {};
  if (!input.background_checked) {
    fieldErrors.background_checked =
      'Please confirm that an institutional background review has been performed.';
  }
  const loi = (input.loi_reference || '').trim();
  if (loi.length < 4) {
    fieldErrors.loi_reference =
      'Please record the genuine Letter of Intent (LOI) or institutional cooperation reference.';
  } else if (/^(auto|tbd|n\/a|none|test|fake|placeholder)$/i.test(loi)) {
    fieldErrors.loi_reference =
      'Please enter a genuine institutional reference code rather than a placeholder.';
  }
  if (!(input.reviewed_by || '').trim() || (input.reviewed_by || '').trim().length < 2) {
    fieldErrors.reviewed_by = 'Please record the name of the reviewing career centre officer.';
  }
  if (
    !(input.safety_scope_notes || '').trim() ||
    (input.safety_scope_notes || '').trim().length < 8
  ) {
    fieldErrors.safety_scope_notes =
      'Please add brief safety or institutional scope notes for this review.';
  }
  return { valid: Object.keys(fieldErrors).length === 0, fieldErrors };
}

export type NewCompanyFieldKey =
  | 'name'
  | 'industry_sector'
  | 'location'
  | 'contact_person'
  | 'contact_email'
  | 'contact_phone';

export type NewCompanyFieldErrorCode =
  | 'required_name'
  | 'required_sector'
  | 'required_location'
  | 'required_contact_person'
  | 'invalid_contact_email'
  | 'pdpa_mykad';

export function validateNewCompanyInput(input: {
  name: string;
  industry_sector: string;
  location: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string;
}): Partial<Record<NewCompanyFieldKey, NewCompanyFieldErrorCode>> {
  const errors: Partial<Record<NewCompanyFieldKey, NewCompanyFieldErrorCode>> = {};

  if (input.name.trim().length < 2) {
    errors.name = 'required_name';
  }
  if (input.industry_sector.trim().length < 2) {
    errors.industry_sector = 'required_sector';
  }
  if (input.location.trim().length < 2) {
    errors.location = 'required_location';
  }
  if (!input.contact_person.trim()) {
    errors.contact_person = 'required_contact_person';
  }
  if (!isValidEmailAddress(input.contact_email)) {
    errors.contact_email = 'invalid_contact_email';
  }

  for (const field of [
    'name',
    'industry_sector',
    'location',
    'contact_person',
    'contact_email',
    'contact_phone',
  ] as const) {
    if (!errors[field] && containsSensitiveIdData({ [field]: input[field] }).blocked) {
      errors[field] = 'pdpa_mykad';
    }
  }

  return errors;
}

export type EmployerDemandFieldKey =
  | 'job_title'
  | 'headcount'
  | 'required_qualification'
  | 'expected_intake_date'
  | 'salary_range'
  | 'language_requirements'
  | 'additional_notes'
  | 'technical_skills';

export type EmployerDemandFieldErrorCode =
  | 'invalid_job_title'
  | 'invalid_headcount'
  | 'required_qualification'
  | 'required_intake_date'
  | 'pdpa_mykad';

export function validateEmployerDemandInput(input: {
  job_title: string;
  headcount: string | number;
  required_qualification: string;
  expected_intake_date: string;
  salary_range?: string;
  language_requirements?: string;
  additional_notes?: string;
  technical_skills?: string[];
}): Partial<Record<EmployerDemandFieldKey, EmployerDemandFieldErrorCode>> {
  const errors: Partial<Record<EmployerDemandFieldKey, EmployerDemandFieldErrorCode>> = {};

  if (input.job_title.trim().length < 2) {
    errors.job_title = 'invalid_job_title';
  }

  const headcountStr = String(input.headcount ?? '').trim();
  const headcountNum = Number(headcountStr);
  if (
    !headcountStr ||
    !/^\d+$/.test(headcountStr) ||
    !Number.isInteger(headcountNum) ||
    headcountNum < 1 ||
    headcountNum > 200
  ) {
    errors.headcount = 'invalid_headcount';
  }

  if (!input.required_qualification.trim()) {
    errors.required_qualification = 'required_qualification';
  }

  if (!input.expected_intake_date.trim()) {
    errors.expected_intake_date = 'required_intake_date';
  }

  const pdpaFields: Array<[EmployerDemandFieldKey, unknown]> = [
    ['job_title', input.job_title],
    ['salary_range', input.salary_range || ''],
    ['language_requirements', input.language_requirements || ''],
    ['additional_notes', input.additional_notes || ''],
    ['technical_skills', input.technical_skills || []],
  ];
  for (const [field, val] of pdpaFields) {
    if (!errors[field] && containsSensitiveIdData({ [field]: val }).blocked) {
      errors[field] = 'pdpa_mykad';
    }
  }

  return errors;
}

export type WizardValidationFieldKey =
  | 'full_name'
  | 'email'
  | 'password'
  | 'confirm_password'
  | 'phone'
  | 'institution'
  | 'faculty'
  | 'qualification_level'
  | 'programme'
  | 'graduation_year'
  | 'fyp_title'
  | 'fyp_summary'
  | 'internship_org'
  | 'internship_role'
  | 'internship_summary'
  | 'career_summary'
  | 'preferred_field'
  | 'expected_salary_rm'
  | 'portfolio_url'
  | 'account_consent';

export type WizardFieldErrorCode =
  | 'required_name'
  | 'required_email'
  | 'invalid_email'
  | 'required_password'
  | 'weak_password'
  | 'required_confirm_password'
  | 'password_mismatch'
  | 'required_institution'
  | 'required_qualification'
  | 'required_programme'
  | 'required_grad_year'
  | 'invalid_grad_year'
  | 'invalid_salary'
  | 'invalid_portfolio'
  | 'max_length'
  | 'required_consent'
  | 'pdpa_mykad';

export interface WizardStepValidationInput {
  full_name: string;
  email: string;
  password: string;
  confirmPassword: string;
  phone: string;
  institution: string;
  faculty: string;
  qualification_level: string;
  programme: string;
  graduation_year: string;
  fyp_title: string;
  fyp_summary: string;
  internship_org: string;
  internship_role: string;
  internship_summary: string;
  career_summary?: string;
  preferred_field: string;
  expected_salary_rm: string;
  portfolio_url: string;
  account_consent: boolean;
}

export function validateGraduateWizardStep(
  step: 1 | 2 | 3 | 4 | 5,
  input: WizardStepValidationInput
): Partial<Record<WizardValidationFieldKey, WizardFieldErrorCode>> {
  const errors: Partial<Record<WizardValidationFieldKey, WizardFieldErrorCode>> = {};

  const checkLengthFields = (fields: ProfileLengthFieldKey[]) => {
    for (const field of fields) {
      if (errors[field]) continue;
      const val = input[field as keyof WizardStepValidationInput];
      if (typeof val === 'string' && val.trim().length > PROFILE_FIELD_MAX_LENGTHS[field]) {
        errors[field] = 'max_length';
      }
    }
  };

  const checkPdpaFields = (fields: WizardValidationFieldKey[]) => {
    for (const field of fields) {
      if (errors[field]) continue;
      const val =
        field === 'confirm_password'
          ? input.confirmPassword
          : input[field as keyof WizardStepValidationInput];
      if (typeof val === 'string' && containsSensitiveIdData({ [field]: val }).blocked) {
        errors[field] = 'pdpa_mykad';
      }
    }
  };

  if (step === 1) {
    if (input.full_name.trim().length < 2) {
      errors.full_name = 'required_name';
    }
    const trimmedEmail = input.email.trim();
    if (!trimmedEmail) {
      errors.email = 'required_email';
    } else if (!isValidEmailAddress(trimmedEmail)) {
      errors.email = 'invalid_email';
    }

    if (input.password.length === 0) {
      errors.password = 'required_password';
    } else if (!isValidRegistrationPassword(input.password)) {
      errors.password = 'weak_password';
    }

    if (input.confirmPassword.length === 0) {
      errors.confirm_password = 'required_confirm_password';
    } else if (input.password !== input.confirmPassword) {
      errors.confirm_password = 'password_mismatch';
    }

    checkLengthFields(['full_name', 'phone']);
    checkPdpaFields(['full_name', 'email', 'phone']);
  }

  if (step === 2) {
    if (!input.institution.trim()) {
      errors.institution = 'required_institution';
    }
    if (!input.qualification_level) {
      errors.qualification_level = 'required_qualification';
    }
    if (!input.programme.trim()) {
      errors.programme = 'required_programme';
    }
    if (!input.graduation_year) {
      errors.graduation_year = 'required_grad_year';
    } else if (!parseGraduationYear(input.graduation_year).valid) {
      errors.graduation_year = 'invalid_grad_year';
    }
    checkLengthFields(['institution', 'faculty', 'programme']);
    checkPdpaFields(['institution', 'faculty', 'programme']);
  }

  if (step === 3) {
    checkLengthFields([
      'fyp_title',
      'fyp_summary',
      'internship_org',
      'internship_role',
      'internship_summary',
    ]);
    checkPdpaFields([
      'fyp_title',
      'fyp_summary',
      'internship_org',
      'internship_role',
      'internship_summary',
    ]);
  }

  if (step === 4) {
    const salaryCheck = validateExpectedSalary(input.expected_salary_rm);
    if (!salaryCheck.valid) {
      errors.expected_salary_rm = 'invalid_salary';
    }
    if (input.portfolio_url.trim()) {
      const urlCheck = validatePortfolioUrl(input.portfolio_url);
      if (!urlCheck.valid) {
        errors.portfolio_url = 'invalid_portfolio';
      } else if (urlCheck.normalized.length > PROFILE_FIELD_MAX_LENGTHS.portfolio_url) {
        errors.portfolio_url = 'max_length';
      }
    }
    checkLengthFields(['career_summary', 'preferred_field', 'portfolio_url']);
    checkPdpaFields(['career_summary', 'preferred_field', 'portfolio_url']);
  }

  if (step === 5) {
    if (!input.account_consent) {
      errors.account_consent = 'required_consent';
    }
  }

  return errors;
}

const VALID_QUALIFICATION_SET = new Set<string>(['', ...QUALIFICATION_LEVEL_OPTIONS]);
const VALID_TRANSCRIPT_SET = new Set<string>(['', ...TRANSCRIPT_STATUS_OPTIONS]);
const VALID_AVAILABILITY_SET = new Set<string>(['', ...AVAILABILITY_OPTIONS]);
const VALID_EXPERIENCE_SET = new Set<string>(['', ...EXPERIENCE_YEARS_OPTIONS]);
const VALID_EMPLOYMENT_SET = new Set<string>([
  '',
  ...EMPLOYMENT_STATUS_OPTIONS.map((o) => o.value),
]);

const PROFILE_FIELD_LABELS_EN: Record<ProfileLengthFieldKey, string> = {
  full_name: 'Full name',
  phone: 'Phone number',
  institution: 'Institution',
  faculty: 'Faculty or department',
  programme: 'Programme or course',
  career_summary: 'Career summary',
  fyp_title: 'Final-year project title',
  fyp_summary: 'Final-year project summary',
  internship_org: 'Internship organisation',
  internship_role: 'Internship role',
  internship_summary: 'Internship summary',
  preferred_field: 'Preferred career field',
  portfolio_url: 'Portfolio or LinkedIn URL',
};

const PROFILE_ARRAY_LABELS_EN: Record<ProfileArrayFieldKey, string> = {
  technical_skills: 'Technical skills',
  practical_skills: 'Practical skills',
  soft_skills: 'Soft skills',
  certifications: 'Certifications',
  languages: 'Languages',
};

function arraysEqualStrings(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export interface ProfileArrayValidationResult {
  valid: boolean;
  items: string[];
  error?: string;
}

/**
 * Validates and normalizes a submitted profile string array field.
 * Preserves unchanged legacy arrays without silent truncation, rejects malformed
 * non-array/non-string values, enforces max 50 items and max 80 chars per item.
 */
export function validateProfileStringArray(
  field: ProfileArrayFieldKey,
  rawValue: unknown,
  existingArray?: readonly string[] | null
): ProfileArrayValidationResult {
  const label = PROFILE_ARRAY_LABELS_EN[field];
  if (rawValue === undefined) {
    return { valid: true, items: Array.isArray(existingArray) ? [...existingArray] : [] };
  }

  if (!Array.isArray(rawValue)) {
    return {
      valid: false,
      items: [],
      error: `${label} must be provided as a list of text entries.`,
    };
  }

  for (const item of rawValue) {
    if (typeof item !== 'string') {
      return {
        valid: false,
        items: [],
        error: `${label} must be provided as a list of text entries.`,
      };
    }
  }
  const rawStrings = rawValue as string[];

  // If the submitted array matches the exact existing legacy array, preserve it without silent data loss
  const trimmedNonEmpty: string[] = [];
  const seen = new Set<string>();
  for (const item of rawStrings) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      trimmedNonEmpty.push(trimmed);
    }
  }

  if (existingArray && arraysEqualStrings(trimmedNonEmpty, existingArray)) {
    return { valid: true, items: [...existingArray] };
  }

  if (trimmedNonEmpty.length > PROFILE_ARRAY_MAX_ITEMS) {
    return {
      valid: false,
      items: [],
      error: `${label} cannot exceed ${PROFILE_ARRAY_MAX_ITEMS} items.`,
    };
  }

  for (const item of trimmedNonEmpty) {
    if (item.length > PROFILE_ARRAY_MAX_ITEM_LENGTH) {
      return {
        valid: false,
        items: [],
        error: `Each entry in ${label.toLowerCase()} must be ${PROFILE_ARRAY_MAX_ITEM_LENGTH} characters or fewer.`,
      };
    }
  }

  return { valid: true, items: trimmedNonEmpty };
}

export interface GraduateProfilePayloadValidationResult {
  valid: boolean;
  error?: string;
  field?: string;
  normalizedArrays: Partial<Record<ProfileArrayFieldKey, string[]>>;
  normalizedPortfolioUrl?: string;
  parsedGraduationYear?: number | null;
}

/**
 * Shared runtime validator for graduate registration and profile updates (FIX-08).
 * Enforces string max lengths, array structure/count/item-length limits, runtime enum
 * allowlists, graduation year bounds (1980-2035), and portfolio URL safety while
 * preserving unchanged legacy values on partial/unrelated updates.
 */
export function validateGraduateProfilePayload(
  body: Record<string, unknown>,
  existing?: GraduateProfile | null
): GraduateProfilePayloadValidationResult {
  const normalizedArrays: Partial<Record<ProfileArrayFieldKey, string[]>> = {};

  // 1. String max-length checks (reject new/changed oversized values; never reject unchanged legacy values)
  for (const field of Object.keys(PROFILE_FIELD_MAX_LENGTHS) as ProfileLengthFieldKey[]) {
    if (body[field] === undefined) continue;
    const raw = body[field];
    if (raw !== null && typeof raw !== 'string') {
      return {
        valid: false,
        field,
        error: `${PROFILE_FIELD_LABELS_EN[field]} must be a valid text value.`,
        normalizedArrays,
      };
    }
    const trimmed = String(raw ?? '').trim();
    const existingVal = existing ? String(existing[field] ?? '').trim() : undefined;
    if (existing && trimmed === existingVal) {
      continue;
    }
    const maxLen = PROFILE_FIELD_MAX_LENGTHS[field];
    if (trimmed.length > maxLen) {
      return {
        valid: false,
        field,
        error: `${PROFILE_FIELD_LABELS_EN[field]} must be ${maxLen.toLocaleString('en-US')} characters or fewer.`,
        normalizedArrays,
      };
    }
  }

  // 2. Portfolio URL format & normalized length
  let normalizedPortfolioUrl: string | undefined;
  if (body.portfolio_url !== undefined) {
    const rawPortfolio = String(body.portfolio_url ?? '').trim();
    const existingPortfolio = existing ? String(existing.portfolio_url ?? '').trim() : undefined;
    const urlCheck = validatePortfolioUrl(rawPortfolio);
    if (!urlCheck.valid) {
      return {
        valid: false,
        field: 'portfolio_url',
        error: urlCheck.error,
        normalizedArrays,
      };
    }
    if (
      (!existing || rawPortfolio !== existingPortfolio) &&
      urlCheck.normalized.length > PROFILE_FIELD_MAX_LENGTHS.portfolio_url
    ) {
      return {
        valid: false,
        field: 'portfolio_url',
        error: `Portfolio or LinkedIn URL must be ${PROFILE_FIELD_MAX_LENGTHS.portfolio_url} characters or fewer.`,
        normalizedArrays,
      };
    }
    normalizedPortfolioUrl = urlCheck.normalized;
  }

  // 3. Array fields: reject malformed non-array/non-string, enforce 50 items & 80 chars/item
  for (const field of PROFILE_ARRAY_FIELDS) {
    if (body[field] === undefined) continue;
    const existingArr = existing && Array.isArray(existing[field]) ? existing[field] : null;
    const arrCheck = validateProfileStringArray(field, body[field], existingArr);
    if (!arrCheck.valid) {
      return {
        valid: false,
        field,
        error: arrCheck.error,
        normalizedArrays,
      };
    }
    normalizedArrays[field] = arrCheck.items;
  }

  // 4. Runtime enum allowlists (allow '' where optional; allow unchanged legacy values on update)
  const enumChecks: Array<{
    field: 'qualification_level' | 'transcript_status' | 'availability' | 'experience_years' | 'employment_status';
    allowlist: Set<string>;
    errorMessage: string;
  }> = [
    {
      field: 'qualification_level',
      allowlist: VALID_QUALIFICATION_SET,
      errorMessage: 'Please select a valid qualification level.',
    },
    {
      field: 'transcript_status',
      allowlist: VALID_TRANSCRIPT_SET,
      errorMessage: 'Please select a valid transcript status.',
    },
    {
      field: 'availability',
      allowlist: VALID_AVAILABILITY_SET,
      errorMessage: 'Please select a valid availability option.',
    },
    {
      field: 'experience_years',
      allowlist: VALID_EXPERIENCE_SET,
      errorMessage: 'Please select a valid experience level option.',
    },
    {
      field: 'employment_status',
      allowlist: VALID_EMPLOYMENT_SET,
      errorMessage: 'Please select a valid employment status.',
    },
  ];

  for (const check of enumChecks) {
    if (body[check.field] === undefined) continue;
    const raw = body[check.field];
    if (raw !== null && typeof raw !== 'string') {
      return {
        valid: false,
        field: check.field,
        error: check.errorMessage,
        normalizedArrays,
      };
    }
    const trimmed = String(raw ?? '').trim();
    const existingVal = existing ? String(existing[check.field] ?? '').trim() : undefined;
    if (existing && trimmed === existingVal) {
      continue;
    }
    if (!check.allowlist.has(trimmed)) {
      return {
        valid: false,
        field: check.field,
        error: check.errorMessage,
        normalizedArrays,
      };
    }
  }

  // 5. Graduation year range (1980-2035 inclusive, or unchanged legacy value)
  let parsedGraduationYear: number | null | undefined;
  if (body.graduation_year !== undefined) {
    const rawYear = body.graduation_year;
    if (
      existing &&
      existing.graduation_year !== null &&
      existing.graduation_year !== undefined &&
      rawYear !== null &&
      rawYear !== '' &&
      Number(rawYear) === existing.graduation_year
    ) {
      parsedGraduationYear = existing.graduation_year;
    } else {
      const yearCheck = parseGraduationYear(rawYear);
      if (!yearCheck.valid) {
        return {
          valid: false,
          field: 'graduation_year',
          error: `Please select a valid graduation year between ${GRADUATION_YEAR_MIN} and ${GRADUATION_YEAR_MAX}.`,
          normalizedArrays,
        };
      }
      parsedGraduationYear = yearCheck.value;
    }
  }

  return {
    valid: true,
    normalizedArrays,
    normalizedPortfolioUrl,
    parsedGraduationYear,
  };
}



