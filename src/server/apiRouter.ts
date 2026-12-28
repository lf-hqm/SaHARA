import { recruitmentRequest, RecruitmentError } from './recruitmentApi.ts';
import { directoryStages, verifyRecruitmentSchema, recruitmentEnabled } from './recruitmentStore.ts';
import { opportunities } from '../shared/recruitment.ts';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  ALL_REFERRAL_STATUSES,
  buildDeduplicatedGraduatesCsv,
  calculateProfileCompletion,
  canReceiveReferral,
  computeAnalytics,
  containsSensitiveIdData,
  type EmployerMaskedGraduatePreview,
  validateCompanyVerificationInput,
  validateGraduateProfilePayload,
} from '../shared/logic.ts';
import type {
  Company,
  DemandStatus,
  EmploymentStatus,
  GraduateProfile,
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
  MAX_EXTENDED_PROFILE_PAYLOAD_BYTES,
  MAX_PRIVATE_PROFILE_PAYLOAD_BYTES,
  type ExtendedGraduateProfileFields,
  type ResumeLanguage,
} from '../shared/profileContracts.ts';
import {
  measureJsonByteLength,
  validateExtendedProfileFieldsPayload,
  validateProfessionalReferences,
  validateResumePreferencesForWrite,
} from '../shared/profileFoundation.ts';
import {
  parseProfileUpdateConsents,
  parseRegistrationConsents,
  reconcileRefereeConsentAttestations,
  sanitizeServerLogMessage,
  sanitizeTrustedValidationError,
  serializeCedecAnalytics,
  serializeCedecGraduateProfile,
  serializeCedecReferralSummary,
  serializeCompanyForRole,
  serializeDemand,
  serializeEmployerAnalyticsSummary,
  serializeEmployerMaskedPreview,
  serializeEmployerReferralSummary,
  serializeEmployerReferredGraduate,
  serializeGraduateExtendedForOwner,
  serializeGraduateForCsvExport,
  serializeGraduateOwnProfile,
  serializeGraduateReferralSummary,
  serializePrivateReferencesForOwner,
  serializePublicUser,
  serializeResumePreferencesForOwner,
  validateExtendedPatchBodyKeys,
  validateGraduateUpdateBodyKeys,
  validatePrivateReferencesPatchBodyKeys,
  validateRegistrationBodyKeys,
  validateResumePreferencesPatchBodyKeys,
} from './privacySerializers.ts';
import type { StoredUser } from './seedData.ts';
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

/**
 * Resolves the authoritative user record from the active store (Supabase or isolated demo
 * workspace) instead of trusting client-supplied or potentially stale JWT claims such as
 * `company_id` or role.
 */
async function resolveAuthoritativeUser(
  req: AuthedRequest,
  res: Response
): Promise<Omit<StoredUser, 'password_hash'> | null> {
  const session = req.session;
  if (!session) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return null;
  }
  const user = await db.findUserById(session.sub);
  if (!user || user.role !== session.role) {
    res.status(401).json({
      error: 'Your session is no longer valid. Please sign in again.',
    });
    return null;
  }
  return user;
}

async function enrichReferralsForRole(
  referrals: Referral[],
  role: UserRole,
  employerCompanyEligible = false
): Promise<Referral[]> {
  const [graduates, companies] = await Promise.all([db.listGraduates(), db.listCompanies()]);
  const gradMap = new Map(graduates.map((g) => [g.id, g]));
  const compMap = new Map(companies.map((c) => [c.id, c]));

  return referrals.map((r) => {
    const grad = gradMap.get(r.graduate_id);
    const comp = compMap.get(r.company_id);
    if (role === 'graduate') {
      return serializeGraduateReferralSummary(r, grad, comp);
    }
    if (role === 'employer') {
      return serializeEmployerReferralSummary(r, grad, comp, employerCompanyEligible);
    }
    return serializeCedecReferralSummary(r, grad, comp);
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
  console.error('[SaHARA API Error]', sanitizeServerLogMessage(err));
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

  router.use('/recruitment', requireAuth(['graduate','employer','cedec_admin']), async (req:AuthedRequest,res) => {
    try {
      const actor=await resolveAuthoritativeUser(req,res);
      if(actor) res.json(await recruitmentRequest(req,actor));
    } catch(error) {
      if(error instanceof RecruitmentError || error instanceof DuplicateRecordError){
        const conflict=error instanceof DuplicateRecordError;
        res.status(conflict ? 409 : error.status).json({error:'This recruitment action could not be completed.',code:conflict?'changed':error.message});
        return;
      }
      handleRouteError(res,error);
    }
  });

  // ---- HEALTH (GENUINE CONNECTIVITY & SCHEMA CHECK) ----
  router.get('/health', async (_req, res) => {
    try {
      const health = await checkDatabaseHealth();
      if (health.ok && !health.is_demo_mode && recruitmentEnabled()) await verifyRecruitmentSchema();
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

      // Reject protected fields, inactive Step 5B.2 extended fields, private fields, and unknown keys
      const registrationKeyCheck = validateRegistrationBodyKeys(body);
      if (!registrationKeyCheck.valid) {
        const payload: { error: string; field?: string } = {
          error: registrationKeyCheck.error || 'Invalid registration payload.',
        };
        if (registrationKeyCheck.field) {
          payload.field = registrationKeyCheck.field;
        }
        res.status(400).json(payload);
        return;
      }

      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      // Strict explicit Boolean consent validation (SEC-5C-003) before any DB lookup or write
      const consentCheck = parseRegistrationConsents(body);
      if (!consentCheck.valid) {
        res.status(400).json({
          error: consentCheck.error,
          field: consentCheck.field,
        });
        return;
      }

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

      const existing = await runOutsideDemoWorkspace(() => db.findUserByEmail(email));
      if (existing) {
        res.status(409).json({
          error: 'An account with this email already exists. Please sign in instead.',
        });
        return;
      }

      const payloadCheck = validateGraduateProfilePayload(body);
      if (!payloadCheck.valid) {
        res.status(400).json({ error: payloadCheck.error, field: payloadCheck.field });
        return;
      }

      const rawStatus = String(body.employment_status || '').trim();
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

      const gradYearNum = payloadCheck.parsedGraduationYear ?? null;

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
        technical_skills: payloadCheck.normalizedArrays.technical_skills ?? [],
        practical_skills: payloadCheck.normalizedArrays.practical_skills ?? [],
        soft_skills: payloadCheck.normalizedArrays.soft_skills ?? [],
        fyp_title: String(body.fyp_title || '').trim(),
        fyp_summary: String(body.fyp_summary || '').trim(),
        fyp_not_applicable: Boolean(body.fyp_not_applicable),
        internship_org: String(body.internship_org || '').trim(),
        internship_role: String(body.internship_role || '').trim(),
        internship_summary: String(body.internship_summary || '').trim(),
        internship_not_applicable: Boolean(body.internship_not_applicable),
        certifications: payloadCheck.normalizedArrays.certifications ?? [],
        employment_status: rawStatus as EmploymentStatus,
        employment_status_updated_at: rawStatus ? now : null,
        preferred_field: String(body.preferred_field || '').trim(),
        preferred_location: String(body.preferred_location || '').trim(),
        availability: String(body.availability || '').trim(),
        experience_years: String(body.experience_years || '').trim(),
        expected_salary_rm: expectedSalaryNum,
        languages: payloadCheck.normalizedArrays.languages ?? [],
        portfolio_url: payloadCheck.normalizedPortfolioUrl ?? '',
        career_summary: String(body.career_summary || '').trim(),
        account_consent: consentCheck.accountConsent,
        // Never opt into employer preview by default unless explicitly supplied as boolean true
        employer_preview_consent: consentCheck.employerPreviewConsent,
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
        user: serializePublicUser(newUser, demoMode),
        profile: serializeGraduateOwnProfile(savedProfile),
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
        user: serializePublicUser(user, isDemoMode()),
        profile: profile ? serializeGraduateOwnProfile(profile) : null,
        company: company ? serializeCompanyForRole(company, user.role) : null,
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
        user: serializePublicUser(loaded.user, true),
        profile: loaded.profile ? serializeGraduateOwnProfile(loaded.profile) : null,
        company: loaded.company ? serializeCompanyForRole(loaded.company, loaded.user.role) : null,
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
        user: serializePublicUser(loaded.user, true),
        profile: loaded.profile ? serializeGraduateOwnProfile(loaded.profile) : null,
        company: loaded.company ? serializeCompanyForRole(loaded.company, loaded.user.role) : null,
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
      if (!user || user.role !== req.session.role) {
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
        user: serializePublicUser(user, Boolean(req.session.is_demo)),
        profile: profile ? serializeGraduateOwnProfile(profile) : null,
        company: company ? serializeCompanyForRole(company, user.role) : null,
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // ---- GRADUATES: LIST (STRICT RBAC + EXPLICIT ROLE SERIALIZERS + EMPLOYER MASKING) ----
  router.get(
    '/graduates',
    requireAuth(['graduate', 'cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role === 'graduate') {
          const own = await db.findGraduateByUserId(authUser.id);
          res.json({ graduates: own ? [serializeGraduateOwnProfile(own)] : [] });
          return;
        }

        const rawGraduates = await db.listGraduates();
        let projected: Array<GraduateProfile | EmployerMaskedGraduatePreview>;

        if (authUser.role === 'employer') {
          // Only verified partner companies with valid LOI & background check may browse opted-in masked Phase 2 previews
          const employerCompany = authUser.company_id
            ? await db.findCompanyById(authUser.company_id)
            : null;
          if (!employerCompany || !canReceiveReferral(employerCompany)) {
            res.json({ graduates: [] });
            return;
          }
          // Phase 2 Preview only: explicit allowlist DTO with contact masking & free-text scrubbing
          projected = rawGraduates
            .map((g) => serializeEmployerMaskedPreview(g))
            .filter((g): g is EmployerMaskedGraduatePreview => g !== null);
        } else {
          projected = rawGraduates.map((g) => serializeCedecGraduateProfile(g));
        }

        // Apply optional query filters strictly against the projected DTO fields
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

        const filtered = projected.filter((g) => {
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

  // ---- GRADUATES: SINGLE PROFILE DETAIL (DIRECT-ID BYPASS PROTECTION) ----
  router.get(
    '/graduates/:id',
    requireAuth(['graduate', 'cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        const target = await db.findGraduateById(req.params.id);

        if (authUser.role === 'graduate') {
          if (!target) {
            res.status(404).json({ error: 'Graduate profile could not be found.' });
            return;
          }
          if (target.user_id !== authUser.id) {
            res.status(403).json({
              error: 'You do not have permission to view another user’s profile.',
            });
            return;
          }
          res.json({ profile: serializeGraduateOwnProfile(target) });
          return;
        }

        if (authUser.role === 'cedec_admin') {
          if (!target) {
            res.status(404).json({ error: 'Graduate profile could not be found.' });
            return;
          }
          res.json({ profile: serializeCedecGraduateProfile(target) });
          return;
        }

        // Employer role: verify authoritative DB company ownership, active verification,
        // matching referral + graduate account_consent (or opted-in masked preview only)
        const employerCompany = authUser.company_id
          ? await db.findCompanyById(authUser.company_id)
          : null;
        if (!employerCompany || !canReceiveReferral(employerCompany)) {
          res.status(403).json({
            error:
              'Your company must complete institutional background review and LOI verification before viewing graduate profiles.',
          });
          return;
        }

        if (!target) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }

        const referrals = await db.listReferrals();
        const hasAuthorisedReferral = referrals.some(
          (r) => r.graduate_id === target.id && r.company_id === employerCompany.id
        );

        if (hasAuthorisedReferral) {
          if (target.account_consent !== true) {
            res.status(403).json({
              error:
                'Referred candidate details are unavailable because the graduate has withdrawn sharing consent.',
            });
            return;
          }
          res.json({ profile: serializeEmployerReferredGraduate(target) });
          return;
        }

        // Fail-closed consent rule (SEC-5C-004): masked preview requires BOTH account_consent === true
        // AND employer_preview_consent === true.
        if (target.account_consent === true && target.employer_preview_consent === true) {
          const masked = serializeEmployerMaskedPreview(target);
          if (masked) {
            res.json({ profile: masked });
            return;
          }
        }

        res.status(403).json({
          error: 'You do not have permission to view this graduate profile.',
        });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- GRADUATES: UPDATE FULL PROFILE (PUT) OR STATUS / CONSENT (PATCH) ----
  // Owner-only access control: only the authenticated graduate/student owner may edit their own profile.
  async function handleGraduateUpdate(req: AuthedRequest, res: Response): Promise<void> {
    try {
      const authUser = await resolveAuthoritativeUser(req, res);
      if (!authUser) return;

      if (authUser.role !== 'graduate') {
        res
          .status(403)
          .json({ error: 'Only the profile owner can edit personal graduate/student profiles.' });
        return;
      }

      const gradId = req.params.id;
      const existing = await db.findGraduateById(gradId);

      if (!existing) {
        res.status(404).json({ error: 'Graduate profile could not be found.' });
        return;
      }

      if (existing.user_id !== authUser.id) {
        res.status(403).json({ error: 'You do not have permission to edit another user’s profile.' });
        return;
      }

      const body = req.body || {};
      const pdpaCheck = containsSensitiveIdData(body);
      if (pdpaCheck.blocked) {
        res.status(400).json({ error: pdpaCheck.reason });
        return;
      }

      // Reject protected fields, inactive Step 5B.2 extended fields, private fields, and unknown keys
      // BEFORE any persistence so rejected requests cause zero database mutation.
      const keyCheck = validateGraduateUpdateBodyKeys(
        body,
        existing,
        req.method === 'PUT' ? 'PUT' : 'PATCH'
      );
      if (!keyCheck.valid) {
        const payload: { error: string; field?: string } = {
          error: keyCheck.error || 'Invalid profile update payload.',
        };
        if (keyCheck.field) {
          payload.field = keyCheck.field;
        }
        res.status(400).json(payload);
        return;
      }

      // Strict explicit Boolean consent validation (SEC-5C-003) before any DB write
      const consentCheck = parseProfileUpdateConsents(body, existing);
      if (!consentCheck.valid) {
        res.status(400).json({
          error: consentCheck.error,
          field: consentCheck.field,
        });
        return;
      }

      const payloadCheck = validateGraduateProfilePayload(body, existing);
      if (!payloadCheck.valid) {
        res.status(400).json({ error: payloadCheck.error, field: payloadCheck.field });
        return;
      }

      const now = new Date().toISOString();
      const statusChanged =
        body.employment_status !== undefined &&
        String(body.employment_status || '').trim() !== '';

      const gradYearVal =
        body.graduation_year !== undefined
          ? payloadCheck.parsedGraduationYear ?? null
          : existing.graduation_year;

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

      const nextFullName =
        body.full_name !== undefined
          ? String(body.full_name).trim() || existing.full_name
          : existing.full_name;
      const nextPhone = body.phone !== undefined ? String(body.phone).trim() : existing.phone;
      const nextInstitution =
        body.institution !== undefined ? String(body.institution).trim() : existing.institution;
      const nextFaculty =
        body.faculty !== undefined ? String(body.faculty).trim() : existing.faculty;
      const nextQualification =
        body.qualification_level !== undefined
          ? (String(body.qualification_level).trim() as QualificationLevel)
          : existing.qualification_level;
      const nextProgramme =
        body.programme !== undefined ? String(body.programme).trim() : existing.programme;
      const nextGradYear =
        gradYearVal !== null && !Number.isNaN(gradYearVal) ? gradYearVal : null;
      const nextTranscriptStatus =
        body.transcript_status !== undefined
          ? (String(body.transcript_status).trim() as TranscriptStatus)
          : existing.transcript_status;
      const nextTechnicalSkills =
        body.technical_skills !== undefined
          ? payloadCheck.normalizedArrays.technical_skills ?? existing.technical_skills
          : existing.technical_skills;
      const nextPracticalSkills =
        body.practical_skills !== undefined
          ? payloadCheck.normalizedArrays.practical_skills ?? existing.practical_skills
          : existing.practical_skills;
      const nextSoftSkills =
        body.soft_skills !== undefined
          ? payloadCheck.normalizedArrays.soft_skills ?? existing.soft_skills
          : existing.soft_skills;
      const nextFypTitle =
        body.fyp_title !== undefined ? String(body.fyp_title).trim() : existing.fyp_title;
      const nextFypSummary =
        body.fyp_summary !== undefined ? String(body.fyp_summary).trim() : existing.fyp_summary;
      const nextFypNotApplicable =
        body.fyp_not_applicable !== undefined
          ? Boolean(body.fyp_not_applicable)
          : existing.fyp_not_applicable;
      const nextInternshipOrg =
        body.internship_org !== undefined
          ? String(body.internship_org).trim()
          : existing.internship_org;
      const nextInternshipRole =
        body.internship_role !== undefined
          ? String(body.internship_role).trim()
          : existing.internship_role;
      const nextInternshipSummary =
        body.internship_summary !== undefined
          ? String(body.internship_summary).trim()
          : existing.internship_summary;
      const nextInternshipNotApplicable =
        body.internship_not_applicable !== undefined
          ? Boolean(body.internship_not_applicable)
          : existing.internship_not_applicable;
      const nextCertifications =
        body.certifications !== undefined
          ? payloadCheck.normalizedArrays.certifications ?? existing.certifications
          : existing.certifications;
      const nextEmploymentStatus =
        body.employment_status !== undefined
          ? (String(body.employment_status).trim() as EmploymentStatus)
          : existing.employment_status;
      const nextEmploymentStatusUpdatedAt = statusChanged
        ? now
        : existing.employment_status_updated_at;
      const nextPreferredField =
        body.preferred_field !== undefined
          ? String(body.preferred_field).trim()
          : existing.preferred_field;
      const nextPreferredLocation =
        body.preferred_location !== undefined
          ? String(body.preferred_location).trim()
          : existing.preferred_location;
      const nextAvailability =
        body.availability !== undefined
          ? String(body.availability).trim()
          : existing.availability;
      const nextExperienceYears =
        body.experience_years !== undefined
          ? String(body.experience_years).trim()
          : existing.experience_years;
      const nextExpectedSalary =
        salaryVal !== null && !Number.isNaN(salaryVal) && salaryVal >= 0 ? salaryVal : null;
      const nextLanguages =
        body.languages !== undefined
          ? payloadCheck.normalizedArrays.languages ?? existing.languages
          : existing.languages;
      const nextPortfolioUrl =
        body.portfolio_url !== undefined
          ? payloadCheck.normalizedPortfolioUrl ?? ''
          : existing.portfolio_url;
      const nextCareerSummary =
        body.career_summary !== undefined
          ? String(body.career_summary).trim()
          : existing.career_summary;
      const nextAccountConsent = consentCheck.accountConsent;
      const nextEmployerPreviewConsent = consentCheck.employerPreviewConsent;

      const completionCandidate: GraduateProfile = {
        id: existing.id,
        user_id: existing.user_id,
        email: existing.email,
        full_name: nextFullName,
        phone: nextPhone,
        institution: nextInstitution,
        faculty: nextFaculty,
        qualification_level: nextQualification,
        programme: nextProgramme,
        graduation_year: nextGradYear,
        transcript_status: nextTranscriptStatus,
        technical_skills: nextTechnicalSkills,
        practical_skills: nextPracticalSkills,
        soft_skills: nextSoftSkills,
        fyp_title: nextFypTitle,
        fyp_summary: nextFypSummary,
        fyp_not_applicable: nextFypNotApplicable,
        internship_org: nextInternshipOrg,
        internship_role: nextInternshipRole,
        internship_summary: nextInternshipSummary,
        internship_not_applicable: nextInternshipNotApplicable,
        certifications: nextCertifications,
        employment_status: nextEmploymentStatus,
        employment_status_updated_at: nextEmploymentStatusUpdatedAt,
        preferred_field: nextPreferredField,
        preferred_location: nextPreferredLocation,
        availability: nextAvailability,
        experience_years: nextExperienceYears,
        expected_salary_rm: nextExpectedSalary,
        languages: nextLanguages,
        portfolio_url: nextPortfolioUrl,
        career_summary: nextCareerSummary,
        account_consent: nextAccountConsent,
        employer_preview_consent: nextEmployerPreviewConsent,
        completion_score: 0,
        updated_at: now,
      };
      const nextCompletionScore = calculateProfileCompletion(completionCandidate);

      // Persist ONLY explicit editable legacy fields via owner-scoped PATCH so untouched
      // extended columns in PostgreSQL are never overwritten or cleared.
      const legacyPatch: Omit<GraduateProfile, 'id' | 'user_id' | 'email' | 'is_masked_preview'> = {
        full_name: nextFullName,
        phone: nextPhone,
        institution: nextInstitution,
        faculty: nextFaculty,
        qualification_level: nextQualification,
        programme: nextProgramme,
        graduation_year: nextGradYear,
        transcript_status: nextTranscriptStatus,
        technical_skills: nextTechnicalSkills,
        practical_skills: nextPracticalSkills,
        soft_skills: nextSoftSkills,
        fyp_title: nextFypTitle,
        fyp_summary: nextFypSummary,
        fyp_not_applicable: nextFypNotApplicable,
        internship_org: nextInternshipOrg,
        internship_role: nextInternshipRole,
        internship_summary: nextInternshipSummary,
        internship_not_applicable: nextInternshipNotApplicable,
        certifications: nextCertifications,
        employment_status: nextEmploymentStatus,
        employment_status_updated_at: nextEmploymentStatusUpdatedAt,
        preferred_field: nextPreferredField,
        preferred_location: nextPreferredLocation,
        availability: nextAvailability,
        experience_years: nextExperienceYears,
        expected_salary_rm: nextExpectedSalary,
        languages: nextLanguages,
        portfolio_url: nextPortfolioUrl,
        career_summary: nextCareerSummary,
        account_consent: nextAccountConsent,
        employer_preview_consent: nextEmployerPreviewConsent,
        completion_score: nextCompletionScore,
        updated_at: now,
      };

      const saved = await db.updateGraduateProfile(existing.id, authUser.id, legacyPatch);
      if (!saved) {
        res.status(404).json({ error: 'Graduate profile could not be updated.' });
        return;
      }

      res.json({ profile: serializeGraduateOwnProfile(saved) });
    } catch (err) {
      handleRouteError(res, err);
    }
  }

  router.put('/graduates/:id', requireAuth(['graduate']), handleGraduateUpdate);
  router.patch('/graduates/:id', requireAuth(['graduate']), handleGraduateUpdate);

  // ---- GRADUATES: OWNER-ONLY EXTENDED PROFILE (15 EXTENDED FIELDS) ----
  router.get(
    '/graduates/:id/extended',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can view extended personal profile fields.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to view another user’s profile.',
          });
          return;
        }

        const extended = await db.findGraduateExtendedByOwner(existing.id, authUser.id);
        if (!extended) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }

        res.json({ extended: serializeGraduateExtendedForOwner(extended) });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/graduates/:id/extended',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can edit personal graduate/student profiles.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to edit another user’s profile.',
          });
          return;
        }

        const body = req.body;
        if (measureJsonByteLength(body) > MAX_EXTENDED_PROFILE_PAYLOAD_BYTES) {
          res.status(400).json({
            error: `Extended profile data exceeds the maximum allowed payload size (${Math.round(
              MAX_EXTENDED_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        const keyCheck = validateExtendedPatchBodyKeys(body);
        if (!keyCheck.valid) {
          res.status(400).json({
            error: keyCheck.error || 'Invalid extended profile update payload.',
          });
          return;
        }

        const pdpaCheck = containsSensitiveIdData(body);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const currentExtended = await db.findGraduateExtendedByOwner(existing.id, authUser.id);
        if (!currentExtended) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }

        const rawRecord = body as Record<string, unknown>;
        const validationInput: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawRecord)) {
          if (v !== undefined) {
            validationInput[k] = v;
          }
        }

        // Preserve unchanged CGPA pair member during partial PATCH so updating only one
        // member validates the complete resulting pair without erasing the other.
        const hasCgpa = Object.prototype.hasOwnProperty.call(validationInput, 'cgpa');
        const hasScale = Object.prototype.hasOwnProperty.call(validationInput, 'cgpa_scale');
        if (hasCgpa && !hasScale) {
          validationInput.cgpa_scale = currentExtended.cgpa_scale;
        } else if (!hasCgpa && hasScale) {
          validationInput.cgpa = currentExtended.cgpa;
        }

        const validated = validateExtendedProfileFieldsPayload(validationInput, {
          strictJsonNumbers: true,
        });
        if (!validated.valid || !validated.value) {
          res.status(400).json(
            sanitizeTrustedValidationError(validated.error, validated.field, 'extended')
          );
          return;
        }

        // Build targeted PATCH containing only fields actually submitted by the caller
        const dbPatch: Partial<ExtendedGraduateProfileFields> = {};
        for (const key of Object.keys(rawRecord)) {
          if (rawRecord[key] === undefined) continue;
          const typedKey = key as keyof ExtendedGraduateProfileFields;
          if (validated.value[typedKey] !== undefined) {
            (dbPatch as Record<string, unknown>)[typedKey] = validated.value[typedKey];
          }
        }

        if (Object.keys(dbPatch).length === 0) {
          res.json({ extended: serializeGraduateExtendedForOwner(currentExtended) });
          return;
        }

        // Enforce 160 KB aggregate limit on the resulting saved extended state (not just delta)
        const currentSerialized = serializeGraduateExtendedForOwner(currentExtended);
        const { updated_at: _ignoredUpdatedAt, ...currentFieldsOnly } = currentSerialized;
        const resultingExtended: Required<ExtendedGraduateProfileFields> = {
          ...currentFieldsOnly,
          ...dbPatch,
        };
        if (measureJsonByteLength(resultingExtended) > MAX_EXTENDED_PROFILE_PAYLOAD_BYTES) {
          res.status(400).json({
            error: `Extended profile data exceeds the maximum allowed saved size (${Math.round(
              MAX_EXTENDED_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        const now = new Date().toISOString();
        const saved = await db.updateGraduateExtendedByOwner(existing.id, authUser.id, {
          ...dbPatch,
          updated_at: now,
        });
        if (!saved) {
          res.status(404).json({ error: 'Graduate profile could not be updated.' });
          return;
        }

        res.json({ extended: serializeGraduateExtendedForOwner(saved) });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- GRADUATES: OWNER-ONLY PRIVATE PROFESSIONAL REFERENCES ----
  router.get(
    '/graduates/:id/references',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can access private professional references.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to view another user’s private references.',
          });
          return;
        }

        // Never auto-create a private profile row on read
        const privateRecord = await db.findPrivateProfileByOwner(existing.id, authUser.id);
        res.json(serializePrivateReferencesForOwner(privateRecord));
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/graduates/:id/references',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can update private professional references.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to edit another user’s private references.',
          });
          return;
        }

        const body = req.body;
        if (measureJsonByteLength(body) > MAX_PRIVATE_PROFILE_PAYLOAD_BYTES) {
          res.status(400).json({
            error: `Professional references payload exceeds the maximum allowed size (${Math.round(
              MAX_PRIVATE_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        const keyCheck = validatePrivateReferencesPatchBodyKeys(body);
        if (!keyCheck.valid) {
          const payload: { error: string; field?: string } = {
            error: keyCheck.error || 'Invalid professional references payload.',
          };
          if (keyCheck.field) payload.field = keyCheck.field;
          res.status(400).json(payload);
          return;
        }

        const pdpaCheck = containsSensitiveIdData(body);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const validated = validateProfessionalReferences(
          (body as Record<string, unknown>).professional_references
        );
        if (!validated.valid || !validated.value) {
          res.status(400).json(
            sanitizeTrustedValidationError(validated.error, validated.field, 'references')
          );
          return;
        }

        const existingPrivate = await db.findPrivateProfileByOwner(existing.id, authUser.id);
        const now = new Date().toISOString();
        const reconciled = reconcileRefereeConsentAttestations(
          validated.value,
          existingPrivate?.professional_references || [],
          now
        );
        if (!reconciled.valid || !reconciled.references) {
          res.status(400).json(
            sanitizeTrustedValidationError(reconciled.error, reconciled.field, 'references')
          );
          return;
        }

        if (
          measureJsonByteLength({ professional_references: reconciled.references }) >
          MAX_PRIVATE_PROFILE_PAYLOAD_BYTES
        ) {
          res.status(400).json({
            error: `Professional references exceed the maximum allowed size (${Math.round(
              MAX_PRIVATE_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        // Do not create an empty private record when none exists and the user submits an empty list
        if (reconciled.references.length === 0 && !existingPrivate) {
          res.json({ references: [], updated_at: null });
          return;
        }

        const savedPrivate = await db.savePrivateReferencesByOwner(
          existing.id,
          authUser.id,
          reconciled.references,
          now
        );
        if (!savedPrivate) {
          res.status(404).json({ error: 'Private references could not be updated.' });
          return;
        }

        res.json(serializePrivateReferencesForOwner(savedPrivate));
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- GRADUATES: OWNER-ONLY PERSISTENT RESUME DESIGN PREFERENCES (STEP 5E) ----
  router.get(
    '/graduates/:id/resume-preferences',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can view saved resume design preferences.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to view another user’s resume preferences.',
          });
          return;
        }

        const fallbackLang: ResumeLanguage = req.query.lang === 'bm' ? 'bm' : 'en';
        // Never auto-create or mutate a private profile row on read; select preference columns only
        const privateRecord = await db.findResumePreferencesByOwner(existing.id, authUser.id);
        res.json(serializeResumePreferencesForOwner(privateRecord, fallbackLang));
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/graduates/:id/resume-preferences',
    requireAuth(['graduate']),
    async (req: AuthedRequest, res) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role !== 'graduate') {
          res.status(403).json({
            error: 'Only the profile owner can update resume design preferences.',
          });
          return;
        }

        const existing = await db.findGraduateById(req.params.id);
        if (!existing) {
          res.status(404).json({ error: 'Graduate profile could not be found.' });
          return;
        }
        if (existing.user_id !== authUser.id) {
          res.status(403).json({
            error: 'You do not have permission to edit another user’s resume preferences.',
          });
          return;
        }

        const body = req.body;
        if (measureJsonByteLength(body) > MAX_PRIVATE_PROFILE_PAYLOAD_BYTES) {
          res.status(413).json({
            error: `Resume preferences payload exceeds the maximum allowed size (${Math.round(
              MAX_PRIVATE_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        const keyCheck = validateResumePreferencesPatchBodyKeys(body);
        if (!keyCheck.valid) {
          const payload: { error: string; field?: string } = {
            error: keyCheck.error || 'Invalid resume preferences payload.',
          };
          if (keyCheck.field) payload.field = keyCheck.field;
          res.status(400).json(payload);
          return;
        }

        const bodyRecord = body as Record<string, unknown>;
        const validated = validateResumePreferencesForWrite(bodyRecord.preferences);
        if (!validated.valid || !validated.value) {
          res.status(400).json(
            sanitizeTrustedValidationError(validated.error, validated.field, 'preferences')
          );
          return;
        }

        if (
          measureJsonByteLength({ preferences: validated.value }) >
          MAX_PRIVATE_PROFILE_PAYLOAD_BYTES
        ) {
          res.status(400).json({
            error: `Resume preferences exceed the maximum allowed size (${Math.round(
              MAX_PRIVATE_PROFILE_PAYLOAD_BYTES / 1024
            )} KB).`,
          });
          return;
        }

        // QA-5H-005: validateResumePreferencesPatchBodyKeys enforces that expected_updated_at
        // is explicitly present (either null for first write or a valid ISO timestamp string).
        const expectedUpdatedAt =
          typeof bodyRecord.expected_updated_at === 'string'
            ? bodyRecord.expected_updated_at.trim()
            : null;

        const now = new Date().toISOString();
        const saveResult = await db.saveResumePreferencesByOwner(
          existing.id,
          authUser.id,
          validated.value,
          now,
          {
            hasExpectedUpdatedAt: true,
            expectedUpdatedAt,
          }
        );

        if (saveResult.outcome === 'conflict_future_version') {
          res.status(409).json({
            code: 'future_version',
            error:
              'Your saved resume preferences were created by a newer version of SaHARA and cannot be overwritten from this version.',
            field: 'resume_preferences.schema_version',
          });
          return;
        }

        if (saveResult.outcome === 'conflict_concurrent') {
          res.status(409).json({
            code: 'concurrent_update',
            error:
              'Your saved resume preferences were updated elsewhere since you loaded them. Reload the latest saved preferences before saving again.',
          });
          return;
        }

        if (saveResult.outcome === 'not_found') {
          res.status(404).json({ error: 'Resume design preferences could not be updated.' });
          return;
        }

        res.json(serializeResumePreferencesForOwner(saveResult.record, validated.value.language));
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- COMPANIES: LIST / CREATE / VERIFY OR REVOKE ----
  router.get(
    '/companies',
    requireAuth(['cedec_admin', 'employer', 'graduate']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        const companies = await db.listCompanies();

        if (authUser.role === 'employer') {
          const own = companies
            .filter((c) => c.id === authUser.company_id)
            .map((c) => serializeCompanyForRole(c, 'employer'));
          res.json({ companies: own });
          return;
        }
        if (authUser.role === 'graduate') {
          // Return verified partner summary only (explicit allowlist omitting private HR contact details & officer notes)
          const verified = companies
            .filter((c) => c.verification_status === 'verified')
            .map((c) => serializeCompanyForRole(c, 'graduate'));
          res.json({ companies: verified });
          return;
        }
        res.json({
          companies: companies.map((c) => serializeCompanyForRole(c, 'cedec_admin')),
        });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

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
        res.status(201).json({ company: serializeCompanyForRole(saved, 'cedec_admin') });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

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
            reviewed_by: String(req.body?.reviewed_by || authUser.full_name || ''),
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
            reviewed_by: String(req.body.reviewed_by || authUser.full_name).trim(),
            reviewed_at: now,
            revocation_reason: '',
          });
          res.json({
            company: updated ? serializeCompanyForRole(updated, 'cedec_admin') : null,
          });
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
            reviewed_by: String(req.body?.reviewed_by || authUser.full_name).trim(),
            reviewed_at: now,
            revocation_reason: reason,
          });
          res.json({
            company: updated ? serializeCompanyForRole(updated, 'cedec_admin') : null,
          });
          return;
        }

        if (action === 'reopen_pending') {
          const updated = await db.updateCompany(companyId, {
            verification_status: 'pending',
            background_checked: false,
            revocation_reason: '',
          });
          res.json({
            company: updated ? serializeCompanyForRole(updated, 'cedec_admin') : null,
          });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        let all = await db.listReferrals();

        if (authUser.role === 'graduate') {
          const ownProfile = await db.findGraduateByUserId(authUser.id);
          if (!ownProfile) {
            res.json({ referrals: [] });
            return;
          }
          all = all.filter((r) => r.graduate_id === ownProfile.id);
          const enriched = await enrichReferralsForRole(all, 'graduate', false);
          res.json({ referrals: enriched });
          return;
        }

        if (authUser.role === 'employer') {
          if (!authUser.company_id) {
            res.json({ referrals: [] });
            return;
          }
          const employerCompany = await db.findCompanyById(authUser.company_id);
          const isCurrentlyVerified = Boolean(employerCompany && canReceiveReferral(employerCompany));
          all = all.filter((r) => r.company_id === authUser.company_id);
          // Only currently verified companies AND consented graduates receive graduate contact details
          const enriched = await enrichReferralsForRole(all, 'employer', isCurrentlyVerified);
          res.json({ referrals: enriched });
          return;
        }

        const enriched = await enrichReferralsForRole(all, 'cedec_admin', true);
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        const referralContent = { ...req.body };
        for (const key of ['graduate_id', 'company_id', 'demand_id']) {
          if (/^[a-z]+-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(referralContent[key])) {
            delete referralContent[key];
          }
        }
        const pdpaCheck = containsSensitiveIdData(referralContent);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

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

        const demandId = req.body?.demand_id;
        if (demandId !== undefined) {
          const demand = recruitmentEnabled() && typeof demandId === 'string'
            ? (await db.listDemands()).find(d => d.id === demandId) : null;
          if (!demand || demand.company_id !== company.id || demand.status === 'Fulfilled' ||
              demand.job_title.trim() !== position) {
            res.status(400).json({ error: 'Choose a current hiring request for this company.' });
            return;
          }
        }
        if (!graduate.account_consent) {
          res.status(403).json({error:'The candidate has not granted account consent.',code:'consent'});
          return;
        }
        if ((await db.listReferrals()).some(r=>r.company_id===companyId && r.graduate_id===graduateId &&
          r.recommended_position.trim().toLowerCase()===position.toLowerCase())) {
          res.status(409).json({error:'This candidate was already referred for this position.',code:'duplicate'});
          return;
        }
        const now = new Date().toISOString();
        const created = await db.createReferral({
          ...(demandId ? { demand_id: demandId } : {}),
          id: `ref-${crypto.randomUUID()}`,
          graduate_id: graduate.id,
          company_id: company.id,
          recommended_position: position,
          status: 'Referred',
          cedec_notes: cedecNotes,
          employer_notes: '',
          referred_by: authUser.full_name,
          referred_at: now,
          updated_at: now,
        });

        const [enriched] = await enrichReferralsForRole([created], 'cedec_admin', true);
        res.status(201).json({ referral: enriched });
      } catch (err) {
        if (err instanceof DuplicateRecordError) {
          res.status(409).json({error:'This candidate was already referred for this position.',code:'duplicate'});
          return;
        }
        handleRouteError(res, err);
      }
    }
  );

  router.patch(
    '/referrals/:id',
    requireAuth(['cedec_admin', 'employer']),
    async (req: AuthedRequest, res) => {
      try {
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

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

        // Enforce authoritative DB employer company ownership and active verification
        if (authUser.role === 'employer') {
          if (!authUser.company_id || existing.company_id !== authUser.company_id) {
            res.status(403).json({
              error: 'You do not have permission to update referrals belonging to another company.',
            });
            return;
          }
          const employerCompany = await db.findCompanyById(authUser.company_id);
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

        if (req.body?.employer_notes !== undefined && authUser.role === 'employer') {
          patch.employer_notes = String(req.body.employer_notes).trim();
        }
        if (req.body?.cedec_notes !== undefined && authUser.role === 'cedec_admin') {
          patch.cedec_notes = String(req.body.cedec_notes).trim();
        }

        const updated = await db.updateReferral(refId, patch);
        if (!updated) {
          res.status(404).json({ error: 'Referral record could not be updated.' });
          return;
        }

        const [enriched] = await enrichReferralsForRole([updated], authUser.role, true);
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        let demands = await db.listDemands();
        if (authUser.role === 'employer') {
          demands = demands.filter((d) => d.company_id === authUser.company_id);
        }
        res.json({ demands: demands.map(serializeDemand) });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        const body = req.body || {};

        const pdpaCheck = containsSensitiveIdData(body);
        if (pdpaCheck.blocked) {
          res.status(400).json({ error: pdpaCheck.reason });
          return;
        }

        const companyId =
          authUser.role === 'employer'
            ? authUser.company_id || ''
            : String(body.company_id || '').trim();

        const company = companyId ? await db.findCompanyById(companyId) : null;
        if (!company) {
          res.status(400).json({ error: 'Unable to link this request to a registered company.' });
          return;
        }
        if (authUser.role === 'employer' && company.verification_status === 'revoked') {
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

        const existingDemands = await db.listDemands();
        const isDuplicateDemand = existingDemands.some(
          (d) =>
            d.company_id === company.id &&
            d.status !== 'Fulfilled' &&
            d.job_title.trim().toLowerCase() === jobTitle.toLowerCase() &&
            d.expected_intake_date.trim() === intakeDate
        );
        if (isDuplicateDemand) {
          res.status(409).json({
            error:
              'An active hiring request with the same job title and intake date already exists for your company.',
            code: 'duplicate',
          });
          return;
        }

        const extra = recruitmentEnabled() && (body.opportunity_type || body.workplace_location);
        if (extra && (!opportunities.includes(body.opportunity_type) || typeof body.workplace_location!=='string' ||
          body.workplace_location.length>140)) {
          res.status(400).json({error:'Choose an opportunity type and enter a workplace location.'});
          return;
        }
        const created = await db.createDemand({
          ...(extra ? {opportunity_type:body.opportunity_type, workplace_location:body.workplace_location.trim()} : {}),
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

        res.status(201).json({ demand: serializeDemand(created) });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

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
        res.json({ demand: serializeDemand(updated) });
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
        const authUser = await resolveAuthoritativeUser(req, res);
        if (!authUser) return;

        if (authUser.role === 'employer') {
          const [companies, referrals, demands] = await Promise.all([
            db.listCompanies(),
            db.listReferrals(),
            db.listDemands(),
          ]);
          const ownRefs = referrals.filter((r) => r.company_id === authUser.company_id);
          const ownDemands = demands.filter((d) => d.company_id === authUser.company_id);
          const ownCompany = companies.find((c) => c.id === authUser.company_id) || null;
          res.json({
            employer_summary: serializeEmployerAnalyticsSummary({
              incoming_referrals: ownRefs.length,
              under_review: ownRefs.filter(
                (r) => r.status === 'Referred' || r.status === 'Shortlisted'
              ).length,
              scheduled_interviews: ownRefs.filter((r) => r.status === 'Interview Scheduled')
                .length,
              active_hiring_requests: ownDemands.filter((d) => d.status !== 'Fulfilled').length,
              verification_status: ownCompany?.verification_status || 'pending',
              loi_reference: ownCompany?.loi_reference || '',
            }),
          });
          return;
        }

        const [graduates, companies, referrals, demands] = await Promise.all([
          db.listGraduates(),
          db.listCompanies(),
          db.listReferrals(),
          db.listDemands(),
        ]);
        const analytics = serializeCedecAnalytics(
          computeAnalytics(graduates, companies, referrals, demands)
        );
        res.json({ analytics });
      } catch (err) {
        handleRouteError(res, err);
      }
    }
  );

  // ---- DEDUPLICATED FORMULA-SAFE CSV EXPORT (CEDeC ONLY) ----
  router.get('/export/csv', requireAuth(['cedec_admin']), async (req: AuthedRequest, res) => {
    try {
      const authUser = await resolveAuthoritativeUser(req, res);
      if (!authUser) return;

      const graduates = await db.listGraduates();
      const year = String(req.query.year || '').trim();
      const programme = String(req.query.programme || '').trim().toLowerCase();
      const qualification = String(req.query.qualification || '').trim().toLowerCase();
      const status = String(req.query.status || '').trim();

      const stage = String(req.query.stage || '');
      const preference = String(req.query.preference || '');
      const stages = stage || preference ? new Map((await directoryStages()).map(s => [s.id,s])) : null;
      const filtered = graduates
        .filter((g) => {
          if (stage && stages?.get(g.id)?.academic_stage !== stage) return false;
          if (preference && stages?.get(g.id)?.opportunity_preference !== preference) return false;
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
        })
        .map(serializeGraduateForCsvExport);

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
