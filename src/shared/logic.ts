import type {
  AnalyticsSummary,
  Company,
  EmployerDemand,
  EmploymentStatus,
  GraduateProfile,
  Referral,
  ReferralStatus,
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
      profile.graduation_year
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
  if (profile.graduation_year && profile.graduation_year >= 2015 && profile.graduation_year <= 2035) {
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

export function canReceiveReferral(company: Pick<Company, 'verification_status' | 'background_checked' | 'loi_reference'>): boolean {
  return (
    company.verification_status === 'verified' &&
    Boolean(company.background_checked) &&
    typeof company.loi_reference === 'string' &&
    company.loi_reference.trim().length >= 4
  );
}

export function maskEmail(email: string): string {
  const [local, domain] = (email || '').split('@');
  if (!local || !domain) return 'Hidden until career centre referral';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const clean = (phone || '').trim();
  if (!clean) return 'Hidden until career centre referral';
  return `${clean.slice(0, 4)}-***-****`;
}

export function maskGraduateForEmployerPreview(profile: GraduateProfile): GraduateProfile | null {
  if (!profile.employer_preview_consent) return null;
  return {
    ...profile,
    email: maskEmail(profile.email),
    phone: maskPhone(profile.phone),
    portfolio_url: '',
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
 * with =, +, -, @, tab, or carriage return.
 */
export function sanitizeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw);
  const cleaned = str.replace(/\r?\n/g, ' ').trim();
  const neutralized = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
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
  | 'invalid_salary'
  | 'invalid_portfolio'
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
    }
    checkPdpaFields(['institution', 'faculty', 'programme']);
  }

  if (step === 3) {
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
      }
    }
    checkPdpaFields(['preferred_field', 'portfolio_url']);
  }

  if (step === 5) {
    if (!input.account_consent) {
      errors.account_consent = 'required_consent';
    }
  }

  return errors;
}


