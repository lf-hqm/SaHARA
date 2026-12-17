import crypto from 'node:crypto';
import type { Company, CompanyVerificationStatus, UserRole } from '../shared/types.ts';
import { containsSensitiveIdData } from '../shared/logic.ts';
import { db, getSupabaseConfigState } from './db.ts';
import { hashPassword, isValidEmail, validatePasswordStrength } from './security.ts';

export class ProvisioningError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProvisioningError';
  }
}

export interface ProvisionAdminInput {
  email: string;
  password: string;
  full_name: string;
  allowAdditionalAdmin?: boolean;
}

export interface ProvisionAdminResult {
  id: string;
  email: string;
  full_name: string;
  role: 'cedec_admin';
  created_at: string;
}

export interface NewCompanyProvisionInput {
  name: string;
  industry_sector: string;
  location: string;
  contact_person: string;
  contact_email: string;
  contact_phone?: string;
}

export interface ProvisionEmployerInput {
  email: string;
  password: string;
  full_name: string;
  company_id?: string;
  new_company?: NewCompanyProvisionInput;
}

export interface ProvisionEmployerResult {
  user: {
    id: string;
    email: string;
    full_name: string;
    role: 'employer';
    company_id: string;
    created_at: string;
  };
  company: {
    id: string;
    name: string;
    verification_status: CompanyVerificationStatus;
    created_new: boolean;
  };
}

function assertSupabaseReadyForProvisioning(): void {
  const cfg = getSupabaseConfigState();
  if (cfg.state === 'demo_memory') {
    throw new ProvisioningError(
      'Provisioning requires persistent Supabase storage. Configure SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) before running account provisioning.'
    );
  }
  if (cfg.state === 'configuration_error') {
    throw new ProvisioningError(`Cannot provision accounts: ${cfg.reason}`);
  }
}

function validateCommonAccountFields(input: {
  email: string;
  password: string;
  full_name: string;
}): { normalizedEmail: string; trimmedName: string } {
  const normalizedEmail = String(input.email || '').trim().toLowerCase();
  const trimmedName = String(input.full_name || '').trim();

  if (trimmedName.length < 2) {
    throw new ProvisioningError('Full name must be at least 2 characters long.');
  }
  if (!isValidEmail(normalizedEmail)) {
    throw new ProvisioningError('A valid email address is required.');
  }

  const pwCheck = validatePasswordStrength(input.password);
  if (!pwCheck.valid) {
    throw new ProvisioningError(pwCheck.error || 'Password does not meet security requirements.');
  }

  const idCheck = containsSensitiveIdData({ email: normalizedEmail, full_name: trimmedName });
  if (idCheck.blocked) {
    throw new ProvisioningError(
      idCheck.reason || 'MyKad / NRIC personal identification numbers are not permitted in SaHARA.'
    );
  }

  return { normalizedEmail, trimmedName };
}

/**
 * Secure server-side Career Centre administrator provisioning.
 * - Never exposes a public endpoint.
 * - Uses the exact same scrypt hashPassword() helper as runtime authentication.
 * - Never promotes or overwrites existing accounts (including graduate accounts).
 * - Enforces one-time initial bootstrap unless allowAdditionalAdmin is explicitly enabled.
 */
export async function provisionInitialAdmin(
  input: ProvisionAdminInput
): Promise<ProvisionAdminResult> {
  assertSupabaseReadyForProvisioning();
  const { normalizedEmail, trimmedName } = validateCommonAccountFields(input);

  const existingUser = await db.findUserByEmail(normalizedEmail);
  if (existingUser) {
    throw new ProvisioningError(
      'An account with this email already exists. Existing accounts (including graduate accounts) are never promoted or overwritten.'
    );
  }

  if (!input.allowAdditionalAdmin) {
    const existingAdminCount = await db.countUsersByRole('cedec_admin');
    if (existingAdminCount > 0) {
      throw new ProvisioningError(
        'An initial Career Centre administrator already exists. Initial bootstrap is one-time only; explicitly pass --allow-additional-admin if provisioning another authorised officer.'
      );
    }
  }

  const now = new Date().toISOString();
  const role: UserRole = 'cedec_admin';
  const created = await db.createUser({
    id: crypto.randomUUID(),
    email: normalizedEmail,
    password_hash: hashPassword(input.password),
    full_name: trimmedName,
    role,
    company_id: null,
    pdpa_consent: true,
    pdpa_consent_at: now,
    created_at: now,
  });

  return {
    id: created.id,
    email: created.email,
    full_name: created.full_name,
    role: 'cedec_admin',
    created_at: created.created_at,
  };
}

/**
 * Secure server-side employer account provisioning.
 * - Preserves strict company ownership via users.company_id.
 * - When creating a new company, ALWAYS sets verification_status = 'pending' and
 *   background_checked = false so Career Centre institutional review cannot be bypassed.
 * - Rolls back newly created company rows if user creation fails.
 */
export async function provisionEmployerAccount(
  input: ProvisionEmployerInput
): Promise<ProvisionEmployerResult> {
  assertSupabaseReadyForProvisioning();
  const { normalizedEmail, trimmedName } = validateCommonAccountFields(input);

  const existingUser = await db.findUserByEmail(normalizedEmail);
  if (existingUser) {
    throw new ProvisioningError(
      'An account with this email already exists. Existing accounts are never promoted or overwritten.'
    );
  }

  const existingCompanyId = String(input.company_id || '').trim();
  if (!existingCompanyId && !input.new_company) {
    throw new ProvisioningError(
      'Provide either an existing company_id or new_company details when provisioning an employer account.'
    );
  }
  if (existingCompanyId && input.new_company) {
    throw new ProvisioningError(
      'Provide either company_id OR new_company, not both.'
    );
  }

  let resolvedCompany: Company | null = null;
  let createdNewCompany = false;
  const now = new Date().toISOString();

  if (existingCompanyId) {
    resolvedCompany = await db.findCompanyById(existingCompanyId);
    if (!resolvedCompany) {
      throw new ProvisioningError(`Company with ID "${existingCompanyId}" was not found.`);
    }
  } else if (input.new_company) {
    const nc = input.new_company;
    const name = String(nc.name || '').trim();
    const industrySector = String(nc.industry_sector || '').trim();
    const location = String(nc.location || '').trim();
    const contactPerson = String(nc.contact_person || '').trim();
    const contactEmail = String(nc.contact_email || '').trim().toLowerCase();
    const contactPhone = String(nc.contact_phone || '').trim();

    if (!name || !industrySector || !location || !contactPerson || !isValidEmail(contactEmail)) {
      throw new ProvisioningError(
        'New company provisioning requires name, industry_sector, location, contact_person, and a valid contact_email.'
      );
    }

    const companyIdCheck = containsSensitiveIdData({
      name,
      industrySector,
      location,
      contactPerson,
      contactEmail,
      contact_phone: contactPhone,
    });
    if (companyIdCheck.blocked) {
      throw new ProvisioningError(
        companyIdCheck.reason ||
          'MyKad / NRIC personal identification numbers are not permitted in company records.'
      );
    }

    resolvedCompany = await db.createCompany({
      id: crypto.randomUUID(),
      name,
      industry_sector: industrySector,
      location,
      contact_person: contactPerson,
      contact_email: contactEmail,
      contact_phone: contactPhone,
      verification_status: 'pending',
      loi_reference: '',
      background_checked: false,
      safety_scope_notes: '',
      reviewed_by: '',
      reviewed_at: null,
      revocation_reason: '',
      created_at: now,
    });
    createdNewCompany = true;
  }

  if (!resolvedCompany) {
    throw new ProvisioningError('Unable to resolve employer company record.');
  }

  try {
    const createdUser = await db.createUser({
      id: crypto.randomUUID(),
      email: normalizedEmail,
      password_hash: hashPassword(input.password),
      full_name: trimmedName,
      role: 'employer',
      company_id: resolvedCompany.id,
      pdpa_consent: true,
      pdpa_consent_at: now,
      created_at: now,
    });

    return {
      user: {
        id: createdUser.id,
        email: createdUser.email,
        full_name: createdUser.full_name,
        role: 'employer',
        company_id: resolvedCompany.id,
        created_at: createdUser.created_at,
      },
      company: {
        id: resolvedCompany.id,
        name: resolvedCompany.name,
        verification_status: resolvedCompany.verification_status,
        created_new: createdNewCompany,
      },
    };
  } catch (err) {
    if (createdNewCompany) {
      try {
        await db.deleteCompanyById(resolvedCompany.id);
      } catch (rollbackErr) {
        console.error(
          '[SaHARA Provisioning Rollback Failed]',
          rollbackErr instanceof Error ? rollbackErr.message : 'Rollback error'
        );
      }
    }
    throw err;
  }
}
