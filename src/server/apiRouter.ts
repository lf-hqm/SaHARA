import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  ALL_REFERRAL_STATUSES,
  buildDeduplicatedGraduatesCsv,
  calculateProfileCompletion,
  canReceiveReferral,
  computeAnalytics,
  containsSensitiveIdData,
  EMPLOYMENT_STATUS_OPTIONS,
  maskGraduateForEmployerPreview,
  validateCompanyVerificationInput,
  validatePortfolioUrl,
} from '../shared/logic.ts';
import type {
  Company,
  DemandStatus,
  EmployerDemand,
  EmploymentStatus,
  GraduateProfile,
  PublicUser,
  QualificationLevel,
  Referral,
  ReferralStatus,
  TranscriptStatus,
  UserRole,
} from '../shared/types.ts';
import {
  checkDatabaseHealth,
  createDemoWorkspace,
  DatabaseUnavailableError,
  db,
  deleteDemoWorkspace,
  DemoSessionExpiredError,
  DuplicateRecordError,
  hasDemoWorkspace,
  isDemoMode,
  resetDemoWorkspace,
  runOutsideDemoWorkspace,
  runWithDemoWorkspace,
} from './db.ts';
import {
  checkRateLimit,
  clearRateLimit,
  clearSessionCookie,
  DEMO_TOKEN_TTL_SECONDS,
  extractTokenFromRequest,
  getRateLimitClientIp,
  hashPassword,
  isValidEmail,
  setSessionCookie,
  signSessionToken,
  validatePasswordStrength,
  verifyCsrfProtection,
  verifyPassword,
  verifySessionToken,
  type SessionTokenPayload,
} from './security.ts';

interface AuthedRequest extends Request {
  session?: SessionTokenPayload;
}

const VALID_EMPLOYMENT_STATUSES = new Set<string>([
  '',
  ...EMPLOYMENT_STATUS_OPTIONS.map((o) => o.value),
]);

const VALID_DEMAND_STATUSES = new Set<DemandStatus>([
  'Submitted',
  'Under Review',
  'Matching In Progress',
  'Fulfilled',
]);

function toStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .map((item) => String(item || '').trim())
          .filter((item) => item.length > 0 && item.length <= 80)
      )
    );
  }
  if (typeof value === 'string') {
    return Array.from(
      new Set(
        value
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 80)
      )
    );
  }
  return [];
}

function toPublicUser(u: {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  company_id?: string | null;
  pdpa_consent?: boolean;
  pdpa_consent_at?: string | null;
  is_demo?: boolean;
}): PublicUser {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    company_id: u.company_id || null,
    pdpa_consent: Boolean(u.pdpa_consent),
    pdpa_consent_at: u.pdpa_consent_at || null,
    is_demo: Boolean(u.is_demo),
  };
}

const DEMO_EMAIL_BY_ROLE: Record<UserRole, string> = {
  graduate: 'aisyah.stem@gmail.com',
  cedec_admin: 'admin.cedec@ums.edu.my',
  employer: 'hr@kibingsolar.my',
};

function attachOptionalSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const { token } = extractTokenFromRequest(req);
  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      if (verified.is_demo) {
        // Isolated per-visitor demo workspace: strictly binds this request to ONLY that visitor's fictional in-memory store
        if (verified.demo_workspace_id) {
          if (hasDemoWorkspace(verified.demo_workspace_id)) {
            req.session = verified;
            runWithDemoWorkspace(verified.demo_workspace_id, () => next());
            return;
          }
          // Workspace expired or exited — ignore stale demo session
          next();
          return;
        }
        // Unscoped demo tokens are accepted ONLY in local demo_memory mode (zero Supabase env vars)
        if (isDemoMode()) {
          req.session = verified;
        }
      } else if (!isDemoMode()) {
        // Real authenticated Supabase account
        req.session = verified;
      }
    }
  }
  next();
}

function requireAuth(allowedRoles?: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.session) {
      res.status(401).json({
        error: 'Please sign in to continue.',
      });
      return;
    }
    if (allowedRoles && !allowedRoles.includes(req.session.role)) {
      res.status(403).json({
        error: 'You do not have permission to access this page or action.',
      });
      return;
    }
    next();
  };
}

async function enrichReferrals(
  referrals: Referral[],
  includeGraduateContact: boolean
): Promise<Referral[]> {
  const [graduates, companies] = await Promise.all([db.listGraduates(), db.listCompanies()]);
  const gradMap = new Map(graduates.map((g) => [g.id, g]));
  const compMap = new Map(companies.map((c) => [c.id, c]));

  return referrals.map((r) => {
    const grad = gradMap.get(r.graduate_id);
    const comp = compMap.get(r.company_id);
    return {
      ...r,
      graduate_name: grad?.full_name || 'Graduate Record',
      graduate_programme: grad?.programme || '',
      graduate_qualification: grad?.qualification_level || '',
      graduate_graduation_year: grad?.graduation_year ?? null,
      graduate_skills: grad?.technical_skills || [],
      graduate_email: includeGraduateContact ? grad?.email || '' : undefined,
      graduate_phone: includeGraduateContact ? grad?.phone || '' : undefined,
      graduate_fyp_title: grad?.fyp_title || '',
      graduate_internship_org: grad?.internship_org || '',
      company_name: comp?.name || 'Partner Company',
      company_sector: comp?.industry_sector || '',
      company_location: comp?.location || '',
      company_verification_status: comp?.verification_status || 'pending',
      company_loi_reference: comp?.loi_reference || '',
    };
  });
}

function handleRouteError(res: Response, err: unknown): void {
  if (err instanceof DemoSessionExpiredError) {
    res.status(401).json({ error: err.message });
    return;
  }
  if (err instanceof DuplicateRecordError) {
    res.status(409).json({
      error: 'An account with this email already exists. Please sign in instead.',
    });
    return;
  }
  if (err instanceof DatabaseUnavailableError) {
    res.status(503).json({ error: err.message });
    return;
  }
  const message =
    err instanceof Error && err.message.includes('JWT_SECRET')
      ? 'Server sign-in settings are incomplete. Please contact the system administrator.'
      : 'Something went wrong while saving or loading your information. Please try again.';
  console.error('[SaHARA API Error]', err instanceof Error ? err.message : 'Unexpected server error');
  res.status(500).json({ error: message });
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.use(express.json({ limit: '512kb' }));

  // Prevent browser caching of API responses
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    next();
  });

  // CSRF check on mutating routes
  router.use((req, res, next) => {
    if (!verifyCsrfProtection(req)) {
      res.status(403).json({
        error: 'This request could not be verified. Please refresh the page and try again.',
      });
      return;
    }
    next();
  });

  router.use(attachOptionalSession);

  // ---- HEALTH (GENUINE CONNECTIVITY & SCHEMA CHECK) ----
  router.get('/health', async (_req, res) => {
    try {
      const health = await checkDatabaseHealth();
      res.status(health.ok ? 200 : 503).json(health);
    } catch {
      res.status(503).json({
        ok: false,
        database_status: 'supabase_unavailable',
        storage_mode: 'supabase',
        storage_label: 'Persistent database temporarily unavailable',
        is_demo_mode: false,
        schema_ready: false,
        error: 'Unable to verify database connectivity right now.',
        version: '2.0.0',
      });
    }
  });

  // ---- AUTH: REGISTER (GRADUATES ONLY) ----
  router.post('/auth/register', async (req: AuthedRequest, res) => {
    try {
      const clientIp = getRateLimitClientIp(req);
      const regLimit = checkRateLimit(`register:ip:${clientIp}`, 15, 15 * 60 * 1000);
      if (!regLimit.allowed) {
        if (regLimit.retryAfterSeconds) {
          res.setHeader('Retry-After', String(regLimit.retryAfterSeconds));
        }
        res.status(429).json({
          error: 'Too many registration attempts. Please wait a few minutes and try again.',
        });
        return;
      }

      const body = req.body || {};

      // Active PDPA guard: reject MyKad / IC numbers or uploads
      const pdpaCheck = containsSensitiveIdData(body);
      if (pdpaCheck.blocked) {
        res.status(400).json({ error: pdpaCheck.reason });
        return;
      }

      // Explicitly block privileged role creation via public registration
      if (body.role && body.role !== 'graduate') {
        res.status(403).json({
          error:
            'Only graduates can create accounts directly. Career centre and employer accounts are provisioned by your institution.',
        });
        return;
      }

      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const accountConsent = Boolean(body.account_consent ?? body.pdpa_consent);

      if (fullName.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      const pwCheck = validatePasswordStrength(password);
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.error });
        return;
      }
      if (!accountConsent) {
        res.status(400).json({
          error: 'Please review and agree to how your information will be used before creating an account.',
        });
        return;
      }

      const existing = await runOutsideDemoWorkspace(() => db.findUserByEmail(email));
      if (existing) {
        res.status(409).json({
          error: 'An account with this email already exists. Please sign in instead.',
        });
        return;
      }

      const portfolioCheck = validatePortfolioUrl(String(body.portfolio_url || ''));
      if (!portfolioCheck.valid) {
        res.status(400).json({ error: portfolioCheck.error });
        return;
      }

      const rawStatus = String(body.employment_status || '').trim();
      if (rawStatus && !VALID_EMPLOYMENT_STATUSES.has(rawStatus)) {
        res.status(400).json({ error: 'Please select a valid employment status option.' });
        return;
      }

      const now = new Date().toISOString();
      const userId = `user-${crypto.randomUUID()}`;
      const gradId = `grad-${crypto.randomUUID()}`;
      const demoMode = isDemoMode();

      const userDraft = {
        id: userId,
        email,
        password_hash: hashPassword(password),
        full_name: fullName,
        role: 'graduate' as const,
        company_id: null,
        pdpa_consent: true,
        pdpa_consent_at: now,
        created_at: now,
        is_demo: demoMode,
      };

      const hasGradYear =
        body.graduation_year !== undefined &&
        body.graduation_year !== null &&
        String(body.graduation_year).trim() !== '';
      const gradYearNum = hasGradYear ? Number(body.graduation_year) : null;
      if (
        gradYearNum !== null &&
        (!Number.isInteger(gradYearNum) || gradYearNum < 1980 || gradYearNum > 2035)
      ) {
        res.status(400).json({ error: 'Please select a valid graduation year between 1980 and 2035.' });
        return;
      }

      const hasExpectedSalary =
        body.expected_salary_rm !== undefined &&
        body.expected_salary_rm !== null &&
        String(body.expected_salary_rm).trim() !== '';
      const expectedSalaryNum = hasExpectedSalary ? Number(body.expected_salary_rm) : null;
      if (
        expectedSalaryNum !== null &&
        (!Number.isInteger(expectedSalaryNum) || expectedSalaryNum < 0 || expectedSalaryNum > 1000000)
      ) {
        res.status(400).json({
          error: 'Please enter a valid whole-number expected monthly salary (RM 0 to RM 1,000,000).',
        });
        return;
      }

      const profileDraft: GraduateProfile = {
        id: gradId,
        user_id: userId,
        full_name: fullName,
        email,
        phone: String(body.phone || '').trim(),
        institution: String(body.institution || '').trim(),
        faculty: String(body.faculty || '').trim(),
        qualification_level: String(body.qualification_level || '').trim() as QualificationLevel,
        programme: String(body.programme || '').trim(),
        graduation_year: gradYearNum,
        transcript_status: String(body.transcript_status || '').trim() as TranscriptStatus,
        technical_skills: toStringArray(body.technical_skills),
        practical_skills: toStringArray(body.practical_skills),
        soft_skills: toStringArray(body.soft_skills),
        fyp_title: String(body.fyp_title || '').trim(),
        fyp_summary: String(body.fyp_summary || '').trim(),
        fyp_not_applicable: Boolean(body.fyp_not_applicable),
        internship_org: String(body.internship_org || '').trim(),
        internship_role: String(body.internship_role || '').trim(),
        internship_summary: String(body.internship_summary || '').trim(),
        internship_not_applicable: Boolean(body.internship_not_applicable),
        certifications: toStringArray(body.certifications),
        employment_status: rawStatus as EmploymentStatus,
        employment_status_updated_at: rawStatus ? now : null,
        preferred_field: String(body.preferred_field || '').trim(),
        preferred_location: String(body.preferred_location || '').trim(),
        availability: String(body.availability || '').trim(),
        experience_years: String(body.experience_years || '').trim(),
        expected_salary_rm: expectedSalaryNum,
        languages: toStringArray(body.languages),
        portfolio_url: portfolioCheck.normalized,
        career_summary: String(body.career_summary || '').trim(),
        account_consent: true,
        // Never opt into employer preview by default unless explicitly checked
        employer_preview_consent: Boolean(body.employer_preview_consent === true),
        completion_score: 0,
        updated_at: now,
      };
      profileDraft.completion_score = calculateProfileCompletion(profileDraft);

      // Atomic creation (strictly outside any demo workspace so real registrations always target persistent storage)
      const { user: newUser, profile: savedProfile } = await runOutsideDemoWorkspace(() =>
        db.registerGraduateAtomically(userDraft, profileDraft)
      );

      // Immediately release any previous temporary demo workspace held by this browser
      if (req.session?.is_demo && req.session.demo_workspace_id) {
        deleteDemoWorkspace(req.session.demo_workspace_id);
      }

      const token = signSessionToken({
        sub: newUser.id,
        email: newUser.email,
        role: newUser.role,
        full_name: newUser.full_name,
        company_id: null,
        is_demo: demoMode,
      });
      setSessionCookie(req, res, token);

      res.status(201).json({
        token,
        user: toPublicUser(newUser),
        profile: savedProfile,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- AUTH: LOGIN ----
  router.post('/auth/login', async (req: AuthedRequest, res) => {
    try {
      const email = String(req.body?.email || '').trim().toLowerCase();
      const password = String(req.body?.password || '');

      if (!isValidEmail(email) || !password) {
        res.status(400).json({ error: 'Please enter both your email address and password.' });
        return;
      }

      const clientIp = getRateLimitClientIp(req);
      const loginIpEmailKey = `login:ip-email:${clientIp}:${email}`;
      const loginAccountKey = `login:account:${email}`;
      const loginIpKey = `login:ip:${clientIp}`;

      // Multi-key defense: client-controlled forwarding headers or IP rotation cannot bypass per-account limits
      const ipEmailLimit = checkRateLimit(loginIpEmailKey, 20, 15 * 60 * 1000);
      const accountLimit = checkRateLimit(loginAccountKey, 20, 15 * 60 * 1000);
      const ipLimit = checkRateLimit(loginIpKey, 40, 15 * 60 * 1000);

      if (!ipEmailLimit.allowed || !accountLimit.allowed || !ipLimit.allowed) {
        const retryAfter = Math.max(
          ipEmailLimit.retryAfterSeconds || 0,
          accountLimit.retryAfterSeconds || 0,
          ipLimit.retryAfterSeconds || 0
        );
        if (retryAfter > 0) {
          res.setHeader('Retry-After', String(retryAfter));
        }
        res.status(429).json({
          error: 'Too many sign-in attempts. Please wait a few minutes before trying again.',
        });
        return;
      }

      // Always authenticate real accounts outside any demo workspace context
      const authResult = await runOutsideDemoWorkspace(async () => {
        const user = await db.findUserByEmail(email);
        if (!user || !verifyPassword(password, user.password_hash)) {
          return null;
        }
        const profile =
          user.role === 'graduate' ? await db.findGraduateByUserId(user.id) : null;
        const company =
          user.role === 'employer' && user.company_id
            ? await db.findCompanyById(user.company_id)
            : null;
        return { user, profile, company };
      });

      if (!authResult) {
        res.status(401).json({
          error:
            'The email or password you entered does not match our records. Please check your details and try again.',
        });
        return;
      }
      clearRateLimit(loginIpEmailKey);
      clearRateLimit(loginAccountKey);

      // Immediately release any previous temporary demo workspace held by this browser
      if (req.session?.is_demo && req.session.demo_workspace_id) {
        deleteDemoWorkspace(req.session.demo_workspace_id);
      }

      const { user, profile, company } = authResult;
      const token = signSessionToken({
        sub: user.id,
        email: user.email,
        role: user.role,
        full_name: user.full_name,
        company_id: user.company_id || null,
        is_demo: isDemoMode(),
      });
      setSessionCookie(req, res, token);

      res.json({
        token,
        user: toPublicUser({ ...user, is_demo: isDemoMode() }),
        profile,
        company,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- AUTH: ISOLATED PER-VISITOR DEMO ACCESS ----
  // Launches or switches roles inside a private, in-memory fictional demo workspace
  // without ever touching live Supabase records or other visitors' workspaces.
  router.post('/auth/demo', async (req: AuthedRequest, res) => {
    try {
      const clientIp = getRateLimitClientIp(req);
      const demoLimit = checkRateLimit(`demo:ip:${clientIp}`, 60, 15 * 60 * 1000);
      if (!demoLimit.allowed) {
        if (demoLimit.retryAfterSeconds) {
          res.setHeader('Retry-After', String(demoLimit.retryAfterSeconds));
        }
        res.status(429).json({
          error: 'Too many demo session requests. Please wait a few minutes and try again.',
        });
        return;
      }

      const role = String(req.body?.role || '') as UserRole;
      const targetEmail = DEMO_EMAIL_BY_ROLE[role];
      if (!targetEmail) {
        res.status(400).json({ error: 'Please select a valid demo role to explore.' });
        return;
      }

      // Reuse the caller's existing authenticated demo workspace when switching roles
      // (never trusts unauthenticated workspace IDs from request bodies)
      const wantsFresh = req.body?.fresh === true;
      if (wantsFresh && req.session?.is_demo && req.session.demo_workspace_id) {
        deleteDemoWorkspace(req.session.demo_workspace_id);
      }
      const existingWorkspaceId =
        !wantsFresh && req.session?.is_demo && req.session.demo_workspace_id
          ? req.session.demo_workspace_id
          : null;

      const workspaceId =
        existingWorkspaceId && hasDemoWorkspace(existingWorkspaceId)
          ? existingWorkspaceId
          : createDemoWorkspace();

      const loaded = await runWithDemoWorkspace(workspaceId, async () => {
        const user = await db.findUserByEmail(targetEmail);
        if (!user) return null;
        const profile =
          user.role === 'graduate' ? await db.findGraduateByUserId(user.id) : null;
        const company =
          user.role === 'employer' && user.company_id
            ? await db.findCompanyById(user.company_id)
            : null;
        return { user, profile, company };
      });

      if (!loaded) {
        res.status(404).json({ error: 'Demo sample account could not be loaded.' });
        return;
      }

      const token = signSessionToken(
        {
          sub: loaded.user.id,
          email: loaded.user.email,
          role: loaded.user.role,
          full_name: loaded.user.full_name,
          company_id: loaded.user.company_id || null,
          is_demo: true,
          demo_workspace_id: workspaceId,
        },
        DEMO_TOKEN_TTL_SECONDS
      );
      setSessionCookie(req, res, token, DEMO_TOKEN_TTL_SECONDS);

      res.json({
        token,
        user: toPublicUser({ ...loaded.user, is_demo: true }),
        profile: loaded.profile,
        company: loaded.company,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- AUTH: RESET CURRENT VISITOR'S ISOLATED DEMO WORKSPACE ----
  router.post('/auth/demo/reset', async (req: AuthedRequest, res) => {
    try {
      if (!req.session?.is_demo || !req.session.demo_workspace_id) {
        res.status(403).json({
          error: 'Demo reset is only available during an active demo session.',
        });
        return;
      }

      const workspaceId = req.session.demo_workspace_id;
      const resetOk = resetDemoWorkspace(workspaceId);
      if (!resetOk) {
        res.status(401).json({
          error: 'Your demo session has expired. Please launch a fresh demo session.',
        });
        return;
      }

      const targetEmail = DEMO_EMAIL_BY_ROLE[req.session.role];
      const loaded = await runWithDemoWorkspace(workspaceId, async () => {
        const user =
          (await db.findUserById(req.session!.sub)) ||
          (targetEmail ? await db.findUserByEmail(targetEmail) : null);
        if (!user) return null;
        const profile =
          user.role === 'graduate' ? await db.findGraduateByUserId(user.id) : null;
        const company =
          user.role === 'employer' && user.company_id
            ? await db.findCompanyById(user.company_id)
            : null;
        return { user, profile, company };
      });

      if (!loaded) {
        res.status(404).json({ error: 'Demo sample account could not be reloaded.' });
        return;
      }

      res.json({
        ok: true,
        user: toPublicUser({ ...loaded.user, is_demo: true }),
        profile: loaded.profile,
        company: loaded.company,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- AUTH: LOGOUT ----
  router.post('/auth/logout', (req: AuthedRequest, res) => {
    if (req.session?.is_demo && req.session.demo_workspace_id) {
      deleteDemoWorkspace(req.session.demo_workspace_id);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // ---- AUTH: ME ----
  router.get('/auth/me', async (req: AuthedRequest, res) => {
    try {
      if (!req.session) {
        res.json({ user: null, profile: null, company: null });
        return;
      }
      const user = await db.findUserById(req.session.sub);
      if (!user) {
        res.json({ user: null, profile: null, company: null });
        return;
      }
      const profile =
        user.role === 'graduate' ? await db.findGraduateByUserId(user.id) : null;
      const company =
        user.role === 'employer' && user.company_id
          ? await db.findCompanyById(user.company_id)
          : null;

      res.json({
        user: toPublicUser({ ...user, is_demo: Boolean(req.session.is_demo) }),
        profile,
        company,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- GRADUATES: LIST (STRICT RBAC + EMPLOYER MASKING) ----
  router.get(
    '/graduates',
    requireAuth(['graduate', 'cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;

        if (session.role === 'graduate') {
          const own = await db.findGraduateByUserId(session.sub);
          res.json({ graduates: own ? [own] : [] });
          return;
        }

        let graduates = await db.listGraduates();

        if (session.role === 'employer') {
          // Only verified partner companies may browse opted-in masked Phase 2 previews
          const employerCompany = session.company_id
            ? await db.findCompanyById(session.company_id)
            : null;
          if (!employerCompany || !canReceiveReferral(employerCompany)) {
            res.json({ graduates: [] });
            return;
          }
          // Phase 2 Preview only: strictly consented profiles with contact info masked
          graduates = graduates
            .map((g) => maskGraduateForEmployerPreview(g))
            .filter((g): g is GraduateProfile => g !== null);
        }

        // Apply optional query filters
        const q = String(req.query.q || '').trim().toLowerCase();
        const institution = String(req.query.institution || '').trim().toLowerCase();
        const programme = String(req.query.programme || '').trim().toLowerCase();
        const qualification = String(req.query.qualification || '').trim().toLowerCase();
        const skill = String(req.query.skill || '').trim().toLowerCase();
        const year = String(req.query.year || '').trim();
        const status = String(req.query.status || '').trim();
        const location = String(req.query.location || '').trim().toLowerCase();
        const availability = String(req.query.availability || '').trim().toLowerCase();
        const maxSalary = req.query.max_salary ? Number(req.query.max_salary) : null;
        const language = String(req.query.language || '').trim().toLowerCase();

        const filtered = graduates.filter((g) => {
          if (q) {
            const haystack = [
              g.full_name,
              g.programme,
              g.institution,
              g.faculty,
              ...(g.technical_skills || []),
              ...(g.practical_skills || []),
              g.fyp_title,
            ]
              .join(' ')
              .toLowerCase();
            if (!haystack.includes(q)) return false;
          }
          if (institution && !g.institution.toLowerCase().includes(institution)) return false;
          if (programme && !g.programme.toLowerCase().includes(programme)) return false;
          if (qualification && g.qualification_level.toLowerCase() !== qualification) return false;
          if (
            skill &&
            ![...(g.technical_skills || []), ...(g.practical_skills || [])].some((s) =>
              s.toLowerCase().includes(skill)
            )
          ) {
            return false;
          }
          if (year && String(g.graduation_year || '') !== year) return false;
          if (status) {
            if (status === 'Not Confirmed Yet') {
              if (g.employment_status) return false;
            } else if (g.employment_status !== status) {
              return false;
            }
          }
          if (location && !g.preferred_location.toLowerCase().includes(location)) return false;
          if (availability && !g.availability.toLowerCase().includes(availability)) return false;
          if (
            maxSalary !== null &&
            !Number.isNaN(maxSalary) &&
            g.expected_salary_rm !== null &&
            g.expected_salary_rm > maxSalary
          ) {
            return false;
          }
          if (
            language &&
            !(g.languages || []).some((l) => l.toLowerCase().includes(language))
          ) {
            return false;
          }
          return true;
        });

        res.json({ graduates: filtered });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- GRADUATES: UPDATE FULL PROFILE (PUT) OR STATUS / CONSENT (PATCH) ----
  async function handleGraduateUpdate(req: AuthedRequest, res: Response): Promise<void> {
    try {
      const session = req.session!;
      const gradId = req.params.id;
      const existing = await db.findGraduateById(gradId);

      if (!existing) {
        res.status(404).json({ error: 'Graduate profile could not be found.' });
        return;
      }

      if (session.role === 'graduate' && existing.user_id !== session.sub) {
        res.status(403).json({ error: 'You do not have permission to edit another graduate’s profile.' });
        return;
      }
      if (session.role === 'employer') {
        res.status(403).json({ error: 'You do not have permission to edit graduate profiles.' });
        return;
      }

      const body = req.body || {};
      const pdpaCheck = containsSensitiveIdData(body);
      if (pdpaCheck.blocked) {
        res.status(400).json({ error: pdpaCheck.reason });
        return;
      }

      if (body.portfolio_url !== undefined) {
        const urlCheck = validatePortfolioUrl(String(body.portfolio_url || ''));
        if (!urlCheck.valid) {
          res.status(400).json({ error: urlCheck.error });
          return;
        }
        body.portfolio_url = urlCheck.normalized;
      }

      if (body.employment_status !== undefined) {
        const statusStr = String(body.employment_status || '').trim();
        if (!VALID_EMPLOYMENT_STATUSES.has(statusStr)) {
          res.status(400).json({ error: 'Please select a valid employment status.' });
          return;
        }
      }

      const now = new Date().toISOString();
      const statusChanged =
        body.employment_status !== undefined &&
        String(body.employment_status || '').trim() !== '';

      const gradYearVal =
        body.graduation_year !== undefined
          ? body.graduation_year === '' || body.graduation_year === null
            ? null
            : Number(body.graduation_year)
          : existing.graduation_year;
      if (
        body.graduation_year !== undefined &&
        gradYearVal !== null &&
        (!Number.isInteger(gradYearVal) || gradYearVal < 1980 || gradYearVal > 2035)
      ) {
        res.status(400).json({ error: 'Please select a valid graduation year between 1980 and 2035.' });
        return;
      }

      const salaryVal =
        body.expected_salary_rm !== undefined
          ? body.expected_salary_rm === '' || body.expected_salary_rm === null
            ? null
            : Number(body.expected_salary_rm)
          : existing.expected_salary_rm;
      if (
        body.expected_salary_rm !== undefined &&
        salaryVal !== null &&
        (!Number.isInteger(salaryVal) || salaryVal < 0 || salaryVal > 1000000)
      ) {
        res.status(400).json({
          error: 'Please enter a valid whole-number expected monthly salary (RM 0 to RM 1,000,000).',
        });
        return;
      }

      const updated: GraduateProfile = {
        ...existing,
        full_name:
          body.full_name !== undefined
            ? String(body.full_name).trim() || existing.full_name
            : existing.full_name,
        phone: body.phone !== undefined ? String(body.phone).trim() : existing.phone,
        institution:
          body.institution !== undefined ? String(body.institution).trim() : existing.institution,
        faculty: body.faculty !== undefined ? String(body.faculty).trim() : existing.faculty,
        qualification_level:
          body.qualification_level !== undefined
            ? (String(body.qualification_level).trim() as QualificationLevel)
            : existing.qualification_level,
        programme:
          body.programme !== undefined ? String(body.programme).trim() : existing.programme,
        graduation_year:
          gradYearVal !== null && !Number.isNaN(gradYearVal) ? gradYearVal : null,
        transcript_status:
          body.transcript_status !== undefined
            ? (String(body.transcript_status).trim() as TranscriptStatus)
            : existing.transcript_status,
        technical_skills:
          body.technical_skills !== undefined
            ? toStringArray(body.technical_skills)
            : existing.technical_skills,
        practical_skills:
          body.practical_skills !== undefined
            ? toStringArray(body.practical_skills)
            : existing.practical_skills,
        soft_skills:
          body.soft_skills !== undefined ? toStringArray(body.soft_skills) : existing.soft_skills,
        fyp_title:
          body.fyp_title !== undefined ? String(body.fyp_title).trim() : existing.fyp_title,
        fyp_summary:
          body.fyp_summary !== undefined ? String(body.fyp_summary).trim() : existing.fyp_summary,
        fyp_not_applicable:
          body.fyp_not_applicable !== undefined
            ? Boolean(body.fyp_not_applicable)
            : existing.fyp_not_applicable,
        internship_org:
          body.internship_org !== undefined
            ? String(body.internship_org).trim()
            : existing.internship_org,
        internship_role:
          body.internship_role !== undefined
            ? String(body.internship_role).trim()
            : existing.internship_role,
        internship_summary:
          body.internship_summary !== undefined
            ? String(body.internship_summary).trim()
            : existing.internship_summary,
        internship_not_applicable:
          body.internship_not_applicable !== undefined
            ? Boolean(body.internship_not_applicable)
            : existing.internship_not_applicable,
        certifications:
          body.certifications !== undefined
            ? toStringArray(body.certifications)
            : existing.certifications,
        employment_status:
          body.employment_status !== undefined
            ? (String(body.employment_status).trim() as EmploymentStatus)
            : existing.employment_status,
        employment_status_updated_at: statusChanged
          ? now
          : existing.employment_status_updated_at,
        preferred_field:
          body.preferred_field !== undefined
            ? String(body.preferred_field).trim()
            : existing.preferred_field,
        preferred_location:
          body.preferred_location !== undefined
            ? String(body.preferred_location).trim()
            : existing.preferred_location,
        availability:
          body.availability !== undefined
            ? String(body.availability).trim()
            : existing.availability,
        experience_years:
          body.experience_years !== undefined
            ? String(body.experience_years).trim()
            : existing.experience_years,
        expected_salary_rm:
          salaryVal !== null && !Number.isNaN(salaryVal) && salaryVal >= 0 ? salaryVal : null,
        languages:
          body.languages !== undefined ? toStringArray(body.languages) : existing.languages,
        portfolio_url:
          body.portfolio_url !== undefined
            ? String(body.portfolio_url).trim()
            : existing.portfolio_url,
        career_summary:
          body.career_summary !== undefined
            ? String(body.career_summary).trim()
            : existing.career_summary,
        // PDPA explicit consent: only the graduate themselves may grant or withdraw sharing consents
        account_consent:
          session.role === 'graduate' && body.account_consent !== undefined
            ? Boolean(body.account_consent === true)
            : existing.account_consent,
        employer_preview_consent:
          session.role === 'graduate' && body.employer_preview_consent !== undefined
            ? Boolean(body.employer_preview_consent === true)
            : existing.employer_preview_consent,
        updated_at: now,
      };
      updated.completion_score = calculateProfileCompletion(updated);

      const saved = await db.upsertGraduate(updated);
      res.json({ profile: saved });
    } catch (err) {
      handleRouteError(res, err);
    }
  }

  router.put('/graduates/:id', requireAuth(['graduate', 'cedec_admin']), handleGraduateUpdate);
  router.patch('/graduates/:id', requireAuth(['graduate', 'cedec_admin']), handleGraduateUpdate);

  // ---- COMPANIES: LIST / CREATE / VERIFY OR REVOKE ----
  router.get(
    '/companies',
    requireAuth(['cedec_admin', 'employer', 'graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        const companies = await db.listCompanies();

        if (session.role === 'employer') {
          const own = companies.filter((c) => c.id === session.company_id);
          res.json({ companies: own });
          return;
        }
        if (session.role === 'graduate') {
          // Return verified partner summary only (omit private HR contact details & internal officer notes)
          const verified = companies
            .filter((c) => c.verification_status === 'verified')
            .map((c) => ({
              ...c,
              contact_person: '',
              contact_email: '',
              contact_phone: '',
              safety_scope_notes: '',
              revocation_reason: '',
            }));
          res.json({ companies: verified });
          return;
        }
        res.json({ companies });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.post(
    '/companies',
    requireAuth(['cedec_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const body = req.body || {};
        const pdpaCheck = containsSensitiveIdData(body);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }
        const name = String(body.name || '').trim();
        const sector = String(body.industry_sector || '').trim();
        const location = String(body.location || '').trim();
        const contactPerson = String(body.contact_person || '').trim();
        const contactEmail = String(body.contact_email || '').trim().toLowerCase();

        if (name.length < 2 || sector.length < 2 || location.length < 2) {
          res.status(400).json({
            error: 'Please enter the company name, industry sector, and location.',
          });
          return;
        }
        if (!contactPerson || !isValidEmail(contactEmail)) {
          res.status(400).json({
            error: 'Please provide a valid company contact person and email address.',
          });
          return;
        }

        // Prevent duplicate company records by normalized name
        const all = await db.listCompanies();
        if (all.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          res.status(409).json({
            error: 'A company record with this name already exists in the registry.',
          });
          return;
        }

        // New companies always start as pending review — never auto-verified
        const newCompany: Company = {
          id: `comp-${crypto.randomUUID()}`,
          name,
          industry_sector: sector,
          location,
          contact_person: contactPerson,
          contact_email: contactEmail,
          contact_phone: String(body.contact_phone || '').trim(),
          verification_status: 'pending',
          loi_reference: '',
          background_checked: false,
          safety_scope_notes: '',
          reviewed_by: '',
          reviewed_at: null,
          revocation_reason: '',
          created_at: new Date().toISOString(),
        };

        const saved = await db.createCompany(newCompany);
        res.status(201).json({ company: saved });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/companies/:id',
    requireAuth(['cedec_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        const companyId = req.params.id;
        const existing = await db.findCompanyById(companyId);
        if (!existing) {
          res.status(404).json({ error: 'Company record could not be found.' });
          return;
        }

        const pdpaCheck = containsSensitiveIdData(req.body || {});
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const action = String(req.body?.action || '').trim();
        const now = new Date().toISOString();

        if (action === 'approve') {
          const check = validateCompanyVerificationInput({
            background_checked: Boolean(req.body?.background_checked),
            loi_reference: String(req.body?.loi_reference || ''),
            reviewed_by: String(req.body?.reviewed_by || session.full_name || ''),
            safety_scope_notes: String(req.body?.safety_scope_notes || ''),
          });
          if (!check.valid) {
            res.status(400).json({ error: check.errors[0], errors: check.errors });
            return;
          }

          const updated = await db.updateCompany(companyId, {
            verification_status: 'verified',
            background_checked: true,
            loi_reference: String(req.body.loi_reference).trim(),
            safety_scope_notes: String(req.body.safety_scope_notes).trim(),
            reviewed_by: String(req.body.reviewed_by || session.full_name).trim(),
            reviewed_at: now,
            revocation_reason: '',
          });
          res.json({ company: updated });
          return;
        }

        if (action === 'revoke') {
          const reason = String(req.body?.revocation_reason || '').trim();
          if (reason.length < 6) {
            res.status(400).json({
              error: 'Please provide a brief reason for revoking or rejecting this company’s verification.',
            });
            return;
          }

          const updated = await db.updateCompany(companyId, {
            verification_status: 'revoked',
            reviewed_by: String(req.body?.reviewed_by || session.full_name).trim(),
            reviewed_at: now,
            revocation_reason: reason,
          });
          res.json({ company: updated });
          return;
        }

        if (action === 'reopen_pending') {
          const updated = await db.updateCompany(companyId, {
            verification_status: 'pending',
            background_checked: false,
            revocation_reason: '',
          });
          res.json({ company: updated });
          return;
        }

        res.status(400).json({ error: 'Please specify a valid verification action.' });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- REFERRALS: LIST / CREATE (STRICTLY VERIFIED COMPANIES ONLY) / UPDATE STATUS ----
  router.get(
    '/referrals',
    requireAuth(['graduate', 'cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        let all = await db.listReferrals();

        if (session.role === 'graduate') {
          const ownProfile = await db.findGraduateByUserId(session.sub);
          if (!ownProfile) {
            res.json({ referrals: [] });
            return;
          }
          all = all.filter((r) => r.graduate_id === ownProfile.id);
          const enriched = await enrichReferrals(all, false);
          res.json({ referrals: enriched });
          return;
        }

        if (session.role === 'employer') {
          if (!session.company_id) {
            res.json({ referrals: [] });
            return;
          }
          const employerCompany = await db.findCompanyById(session.company_id);
          const isCurrentlyVerified = Boolean(employerCompany && canReceiveReferral(employerCompany));
          all = all.filter((r) => r.company_id === session.company_id);
          // Only currently verified companies receive graduate contact details
          const enriched = await enrichReferrals(all, isCurrentlyVerified);
          res.json({ referrals: enriched });
          return;
        }

        const enriched = await enrichReferrals(all, true);
        res.json({ referrals: enriched });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.post(
    '/referrals',
    requireAuth(['cedec_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const pdpaCheck = containsSensitiveIdData(req.body || {});
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const session = req.session!;
        const graduateId = String(req.body?.graduate_id || '').trim();
        const companyId = String(req.body?.company_id || '').trim();
        const position = String(req.body?.recommended_position || '').trim();
        const cedecNotes = String(req.body?.cedec_notes || '').trim();

        if (!graduateId || !companyId || position.length < 2) {
          res.status(400).json({
            error: 'Please select a graduate, a verified company, and enter the recommended position.',
          });
          return;
        }

        const [graduate, company] = await Promise.all([
          db.findGraduateById(graduateId),
          db.findCompanyById(companyId),
        ]);

        if (!graduate) {
          res.status(404).json({ error: 'The selected graduate profile could not be found.' });
          return;
        }
        if (!company) {
          res.status(404).json({ error: 'The selected company record could not be found.' });
          return;
        }

        // Independent backend enforcement: strictly block referrals to unverified/revoked companies
        if (!canReceiveReferral(company)) {
          res.status(400).json({
            error:
              'Referrals are blocked for companies that have not completed institutional background review and Letter of Intent (LOI) verification.',
          });
          return;
        }

        const now = new Date().toISOString();
        const created = await db.createReferral({
          id: `ref-${crypto.randomUUID()}`,
          graduate_id: graduate.id,
          company_id: company.id,
          recommended_position: position,
          status: 'Referred',
          cedec_notes: cedecNotes,
          employer_notes: '',
          referred_by: session.full_name,
          referred_at: now,
          updated_at: now,
        });

        const [enriched] = await enrichReferrals([created], true);
        res.status(201).json({ referral: enriched });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/referrals/:id',
    requireAuth(['cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        const refId = req.params.id;
        const existing = await db.findReferralById(refId);

        if (!existing) {
          res.status(404).json({ error: 'Referral record could not be found.' });
          return;
        }

        const pdpaCheck = containsSensitiveIdData(req.body || {});
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        // Enforce employer company ownership and active verification
        if (session.role === 'employer') {
          if (existing.company_id !== session.company_id) {
            res.status(403).json({
              error: 'You do not have permission to update referrals belonging to another company.',
            });
            return;
          }
          const employerCompany = session.company_id
            ? await db.findCompanyById(session.company_id)
            : null;
          if (!employerCompany || !canReceiveReferral(employerCompany)) {
            res.status(403).json({
              error:
                'Your company verification is not active. Please contact the career centre before updating referrals.',
            });
            return;
          }
        }

        const nextStatus = String(req.body?.status || existing.status) as ReferralStatus;
        if (!ALL_REFERRAL_STATUSES.includes(nextStatus)) {
          res.status(400).json({ error: 'Please choose a valid recruitment progress status.' });
          return;
        }

        const patch: Partial<Referral> = {
          status: nextStatus,
          updated_at: new Date().toISOString(),
        };

        if (req.body?.employer_notes !== undefined && session.role === 'employer') {
          patch.employer_notes = String(req.body.employer_notes).trim();
        }
        if (req.body?.cedec_notes !== undefined && session.role === 'cedec_admin') {
          patch.cedec_notes = String(req.body.cedec_notes).trim();
        }

        const updated = await db.updateReferral(refId, patch);
        if (!updated) {
          res.status(404).json({ error: 'Referral record could not be updated.' });
          return;
        }

        const [enriched] = await enrichReferrals([updated], true);
        res.json({ referral: enriched });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- EMPLOYER HIRING REQUESTS (DEMANDS) ----
  router.get(
    '/demands',
    requireAuth(['cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        let demands = await db.listDemands();
        if (session.role === 'employer') {
          demands = demands.filter((d) => d.company_id === session.company_id);
        }
        res.json({ demands });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.post(
    '/demands',
    requireAuth(['employer', 'cedec_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        const body = req.body || {};

        const pdpaCheck = containsSensitiveIdData(body);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const companyId =
          session.role === 'employer'
            ? session.company_id || ''
            : String(body.company_id || '').trim();

        const company = companyId ? await db.findCompanyById(companyId) : null;
        if (!company) {
          res.status(400).json({ error: 'Unable to link this request to a registered company.' });
          return;
        }
        if (session.role === 'employer' && company.verification_status === 'revoked') {
          res.status(403).json({
            error:
              'Your company account is currently suspended or revoked. Please contact the career centre.',
          });
          return;
        }

        const jobTitle = String(body.job_title || '').trim();
        const headcount =
          body.headcount === undefined || body.headcount === null || body.headcount === ''
            ? 1
            : Number(body.headcount);
        const requiredQual = String(body.required_qualification || '').trim();
        const intakeDate = String(body.expected_intake_date || '').trim();

        if (jobTitle.length < 2) {
          res.status(400).json({ error: 'Please enter the job title for this request.' });
          return;
        }
        if (!Number.isInteger(headcount) || headcount < 1 || headcount > 500) {
          res.status(400).json({ error: 'Please enter a valid number of candidates needed.' });
          return;
        }
        if (!requiredQual) {
          res.status(400).json({ error: 'Please select the required qualification.' });
          return;
        }
        if (!intakeDate) {
          res.status(400).json({ error: 'Please specify the expected intake date.' });
          return;
        }

        const created = await db.createDemand({
          id: `dem-${crypto.randomUUID()}`,
          company_id: company.id,
          company_name: company.name,
          job_title: jobTitle,
          headcount,
          required_qualification: requiredQual,
          technical_skills: toStringArray(body.technical_skills),
          expected_intake_date: intakeDate,
          salary_range: String(body.salary_range || '').trim(),
          language_requirements: String(body.language_requirements || '').trim(),
          additional_notes: String(body.additional_notes || '').trim(),
          status: 'Submitted',
          created_at: new Date().toISOString(),
        });

        res.status(201).json({ demand: created });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/demands/:id',
    requireAuth(['cedec_admin']),
    async (req: AuthedRequest, res) => {
      try {
        const status = String(req.body?.status || '') as DemandStatus;
        if (!VALID_DEMAND_STATUSES.has(status)) {
          res.status(400).json({ error: 'Please select a valid request status.' });
          return;
        }
        const updated = await db.updateDemand(req.params.id, { status });
        if (!updated) {
          res.status(404).json({ error: 'Hiring request could not be found.' });
          return;
        }
        res.json({ demand: updated });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- ANALYTICS ----
  router.get(
    '/analytics',
    requireAuth(['cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const session = req.session!;
        const [graduates, companies, referrals, demands] = await Promise.all([
          db.listGraduates(),
          db.listCompanies(),
          db.listReferrals(),
          db.listDemands(),
        ]);

        if (session.role === 'employer') {
          const ownRefs = referrals.filter((r) => r.company_id === session.company_id);
          const ownDemands = demands.filter((d) => d.company_id === session.company_id);
          const ownCompany = companies.find((c) => c.id === session.company_id) || null;
          res.json({
            employer_summary: {
              incoming_referrals: ownRefs.length,
              under_review: ownRefs.filter(
                (r) => r.status === 'Referred' || r.status === 'Shortlisted'
              ).length,
              scheduled_interviews: ownRefs.filter((r) => r.status === 'Interview Scheduled')
                .length,
              active_hiring_requests: ownDemands.filter((d) => d.status !== 'Fulfilled').length,
              verification_status: ownCompany?.verification_status || 'pending',
              loi_reference: ownCompany?.loi_reference || '',
            },
          });
          return;
        }

        const analytics = computeAnalytics(graduates, companies, referrals, demands);
        res.json({ analytics });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- DEDUPLICATED FORMULA-SAFE CSV EXPORT (CEDeC ONLY) ----
  router.get('/export/csv', requireAuth(['cedec_admin']), async (req, res) => {
    try {
      const graduates = await db.listGraduates();
      const year = String(req.query.year || '').trim();
      const programme = String(req.query.programme || '').trim().toLowerCase();
      const qualification = String(req.query.qualification || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();

      const filtered = graduates.filter((g) => {
        if (year && String(g.graduation_year || '') !== year) return false;
        if (programme && !g.programme.toLowerCase().includes(programme)) return false;
        if (qualification && g.qualification_level.toLowerCase() !== qualification) return false;
        if (status) {
          if (status === 'Not Confirmed Yet') {
            if (g.employment_status) return false;
          } else if (g.employment_status !== status) {
            return false;
          }
        }
        return true;
      });

      const csv = buildDeduplicatedGraduatesCsv(filtered);
      const dateStamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="sahara-institutional-graduates-${dateStamp}.csv"`
      );
      res.send(csv);
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  router.use((_req, res) => {
    res.status(404).json({ error: 'The requested service endpoint was not found.' });
  });

  return router;
}
