# SaHARA Step 4B.1 — Database Migration Guide

**Scope:** Database foundation for KiNaTECH Super Admin, Career Centre & Employer manual approval workflow, institution-level data isolation, institution-specific company LOI partnerships, append-only administrative audit logs, least-privilege hardening, missing index restoration, and `register_graduate_atomic` RPC restoration.

**Status:** Preparation Only — **DO NOT execute against live production until independently reviewed and explicitly approved by the project owner.**

---

## 1. Files Included in Step 4B.1

| File | Purpose | Modifies DB? |
|---|---|---|
| `database/preflight_step_4b1.sql` | Read-only pre-migration checks (row counts, integrity, privileges, inherited roles, default privileges, functions, event triggers, naming conflicts). | **No (Read-only)** |
| `database/migration_4b1_admin_foundation.sql` | Targeted, additive, fail-fast PostgreSQL migration script. | **Yes (Manual execution only after review)** |
| `database/verify_step_4b1.sql` | Read-only post-migration verification queries. | **No (Read-only)** |
| `database/STEP_4B1_MIGRATION_GUIDE.md` | Execution procedure, compatibility analysis, isolation strategy, atomic approval design, backup/recovery plan, and limitations. | **No (Documentation)** |

---

## 2. Pre-Migration Backup & Safety Checklist

Before running `database/migration_4b1_admin_foundation.sql` in the Supabase SQL Editor:

1. **Take a Database Backup:**
   - On Supabase Free / Pro tiers, export a full logical backup of the `public` schema and data before running any DDL (e.g., via `pg_dump --schema=public --format=custom` using a trusted operator machine with the direct PostgreSQL connection string, or via Supabase Dashboard scheduled/manual backups if available on the project tier).
   - Store the backup securely offline (never commit database dumps or credentials to GitHub).
2. **Run Read-Only Preflight Checks:**
   - Execute `database/preflight_step_4b1.sql` in the Supabase SQL Editor.
   - Verify these **mandatory blocker checks** return `0`:
     - `invalid_users_company_id = 0`
     - `duplicate_normalized_user_emails = 0`
     - `users_with_unexpected_role = 0`
     - Query 17 (`conflicting_table`, `conflicting_column`, `conflicting_constraint`, `conflicting_index` excluding any already-installed repository indexes if any) = `0` unexpected conflicts.
   - Record baseline row counts from Query 2 (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`), role distribution (Query 3), and company verification distribution (Query 4) for post-migration comparison.
   - Inspect Queries 11, 12, 13, and 14 (`has_table_privilege`, column privileges, role memberships, `pg_default_acl`) to confirm no unexpected inherited privilege paths exist.
3. **Confirm Supabase Schema Exposure & Key Mode:**
   - Keep `SUPABASE_SECRET_KEY` (`sb_secret_...`) configured server-side only.
   - Do **not** alter Supabase event triggers (`ensure_rls`, `pgrst_ddl_watch`, `pgrst_drop_watch`, etc.) or unrelated Supabase system schemas (`auth`, `storage`, `realtime`, `extensions`).

---

## 3. Execution Order & Locking Expectations

1. Run `database/preflight_step_4b1.sql` (read-only) and verify all checks pass.
2. Run `database/migration_4b1_admin_foundation.sql` as `postgres` in the Supabase SQL Editor.
   - The main DDL runs inside a single `BEGIN ... COMMIT` transaction with `SET LOCAL lock_timeout = '5s'` and `SET LOCAL statement_timeout = '30s'`.
   - If any precondition fails (missing core table, pre-existing conflicting table/column, orphaned `company_id`, duplicate normalized email, unexpected `users.role` constraint), the entire transaction rolls back cleanly with zero partial changes.
   - **Locking behaviour:**
     - `ALTER TABLE ... ADD COLUMN ... DEFAULT <constant>` in PostgreSQL 11+ is a fast metadata-only operation (no table rewrite) holding `ACCESS EXCLUSIVE` for milliseconds.
     - `ALTER TABLE public.users ADD CONSTRAINT fk_users_company_id ... NOT VALID` takes a brief `SHARE ROW EXCLUSIVE` lock without scanning rows.
     - After `COMMIT`, `ALTER TABLE public.users VALIDATE CONSTRAINT fk_users_company_id` acquires only `SHARE UPDATE EXCLUSIVE` on `public.users` and `ROW SHARE` on `public.companies`, allowing concurrent application reads and writes during validation.
     - `CREATE INDEX` statements acquire `SHARE` lock briefly (milliseconds on MVP-sized tables).
3. Run `database/verify_step_4b1.sql` (read-only) and confirm:
   - All 9 tables exist with expected column counts and `rls_enabled = true`.
   - Row counts match preflight counts identically (`super_admin = 0`, `institutions = 0`, `account_requests = 0`, `institution_company_partnerships = 0`, `admin_audit_logs = 0`).
   - Query 3 unvalidated-constraints check returns `0 rows`.
   - Query 5 RLS policies check returns `0 rows` (no permissive public policies).
   - Query 7 privilege-anomaly check returns `0 rows` (confirming `TRUNCATE` is removed from `anon`, `authenticated`, `PUBLIC`, and `service_role`, and `admin_audit_logs` grants only `SELECT, INSERT` to `service_role`).
   - Query 8 confirms `register_graduate_atomic(p_user jsonb, p_profile jsonb)` is `SECURITY INVOKER`, pinned to `search_path=pg_catalog`, and executable only by `service_role` (and owner).
   - Query 9 confirms all Supabase event triggers (`ensure_rls`, etc.) remain enabled and unchanged.
4. Refresh PostgREST schema cache (Supabase's `pgrst_ddl_watch` event trigger normally triggers schema cache reload automatically after DDL; verify via `GET /api/health`).

---

## 4. Compatibility Analysis with the Currently Published Application

Every change in `database/migration_4b1_admin_foundation.sql` has been verified against `src/server/db.ts`, `src/server/apiRouter.ts`, `src/server/provision.ts`, `scripts/provision-account.ts`, and `src/shared/types.ts`:

- **Graduate Registration (`POST /api/auth/register` -> `db.registerGraduateAtomically`):**
  - Previously fell back to `db.createUser()` + `db.upsertGraduate()` because `register_graduate_atomic` was missing from live Supabase.
  - After migration, `db.registerGraduateAtomically()` will automatically succeed on its primary single-transaction RPC path (`POST /rest/v1/rpc/register_graduate_atomic`).
  - The restored RPC preserves the exact parameter names `(p_user JSONB, p_profile JSONB)` and JSON return structure `{ user, profile }` (with `password_hash` stripped). `toPublicUser()` in `src/server/apiRouter.ts` explicitly picks only the existing `PublicUser` fields, so extra columns on `v_user` (`account_status`, `session_version`, etc.) are safely ignored until Step 4B.2 consumes them.
  - The compensating rollback fallback in `src/server/db.ts` remains untouched during Step 4B.1.
- **User Login (`POST /api/auth/login` -> `db.findUserByEmail`) & Session Check (`GET /api/auth/me`):**
  - Uses `select=*` on `public.users`. Existing users automatically receive `account_status = 'active'` and `session_version = 1`. Existing `password_hash` values are untouched.
- **Graduate Profile Updates (`PATCH /api/graduates/:id` -> `db.upsertGraduate`):**
  - `public.graduate_profiles` retains all 36 existing columns and data types unchanged (`institution` free text preserved).
- **Companies (`POST /api/companies`, `PATCH /api/companies/:id`):**
  - New `registration_number` and `website` columns default to `''`, so existing inserts and updates without these fields succeed cleanly. Existing `verification_status`, `loi_reference`, and `background_checked` values remain untouched.
- **Referrals (`POST /api/referrals`, `PATCH /api/referrals/:id`) & Employer Demands (`POST /api/demands`):**
  - New `institution_id` (and `referrals.referred_by_user_id`) columns default to `NULL`.
  - Composite foreign keys `fk_referrals_partnership` and `fk_employer_demands_partnership` use PostgreSQL's default `MATCH SIMPLE` semantics: rows with `institution_id IS NULL` (both legacy rows and inserts from the current pre-4B.2 backend) remain 100% valid without requiring a partnership row yet. Once Step 4B.2 populates `institution_id`, PostgreSQL enforces partnership existence automatically.
- **Demo Mode (`POST /api/auth/demo`):**
  - Runs strictly in isolated per-visitor in-memory workspaces (`AsyncLocalStorage`) and never touches live Supabase tables.
- **Coordinated Changes Explicitly Deferred to Step 4B.2+:**
  - Enforcing live `account_status = 'active'` and `session_version` verification in `attachOptionalSession`/`requireAuth`.
  - Filtering graduate/referral/demand queries by `users.institution_id` and `institution_company_partnerships`.
  - Restricting `POST /api/demands` to employers with a verified institution-specific LOI partnership.
  - Creating the atomic account-request approval RPC after reviewing the Step 4B.2 backend API contract.

---

## 5. Institution-Level Data Isolation & Legacy Record Handling

### Single Source of Truth (No Conflicting Institution IDs)
- **`users.institution_id`** is the **sole canonical verified institution column** for both `cedec_admin` officers and `graduate` accounts.
- **`graduate_profiles`** does **not** add a duplicate `institution_id` column because `graduate_profiles.user_id` already has a `UNIQUE NOT NULL` 1-to-1 foreign key to `users.id`. This guarantees zero possibility of conflicting institution assignments between `users` and `graduate_profiles`.
- **`graduate_profiles.institution`** remains strictly a preserved free-text display/self-reported column and is **never** treated as a verified institutional association.
- **`companies`** remain platform-wide shared entities. Institution-specific LOI/background verification is stored in **`institution_company_partnerships(institution_id, company_id)`**. A verified partnership with one institution never grants access to another institution.
- **`referrals.institution_id`** and **`employer_demands.institution_id`** record which institution owns each referral or hiring request, backed by `MATCH SIMPLE` composite foreign keys to `institution_company_partnerships(institution_id, company_id)`.

### How Unassigned Legacy Records Will Be Handled in Step 4B.2+
- This migration **does not** auto-assign any existing users, graduates, referrals, or demands to UMS, and **does not** auto-copy `companies.verification_status` into `institution_company_partnerships`.
- When backend institution scoping is enabled in Step 4B.2+:
  1. **Fail-Closed Default:** A `cedec_admin` officer assigned to institution `X` queries **only** records where `institution_id = X`. Records with `institution_id IS NULL` are **never** returned to any external or assigned officer (preventing cross-institution PDPA leakage).
  2. **Unassigned Officers Blocked Safely:** Any legacy `cedec_admin` with `users.institution_id IS NULL` is blocked from viewing institutional datasets until KiNaTECH Super Admin explicitly assigns their verified `institution_id`.
  3. **Controlled Manual Reconciliation:** Existing legacy UMS records remain completely preserved in PostgreSQL and can be mapped explicitly after the project owner approves the initial UMS institution record and verifies which legacy rows belong to UMS.

---

## 6. Deferred Design: Atomic Account Request Approval Transaction (For Step 4B.2 Review)

Per Step 4B.1A requirements, the final approval RPC is intentionally deferred until the Step 4B.2 backend contract is reviewed. When implemented, the database transaction (`approve_account_request_atomic`) MUST execute these steps atomically in a single PostgreSQL transaction:

1. **Actor Validation:** Verify the acting administrator exists in `public.users` with `role = 'super_admin'` and `account_status = 'active'`.
2. **Row-Level Lock (Anti-Race Condition):** `SELECT * FROM public.account_requests WHERE id = p_request_id FOR UPDATE;` and abort (`409` / `P0001`) if `status <> 'pending'`.
3. **Duplicate Account Check:** Check `public.users` for `LOWER(BTRIM(email)) = v_request.normalized_email`; abort if an account already exists (never promote or overwrite existing accounts).
4. **Organisation Resolution:**
   - For `cedec_admin`: verify target `institution_id` exists and is `active` (or create a verified `public.institutions` row when explicitly approved by Super Admin).
   - For `employer`: either link to an explicitly verified existing `company_id` chosen by Super Admin, or create a new `public.companies` row forced to `verification_status = 'pending'`, `background_checked = FALSE`.
5. **Provision User Account:** Insert into `public.users` copying `v_request.password_hash`, setting `role = v_request.requested_role`, `account_status = 'active'`, `session_version = 1`, `approved_at = NOW()`, `approved_by = p_admin_id`, and the resolved `institution_id` or `company_id`.
6. **Finalize Request & Scrub Hash:** Update `public.account_requests` setting `status = 'approved'`, `password_hash = NULL`, `reviewed_at = NOW()`, `reviewed_by = p_admin_id`, `decision_reason = p_reason`, `approved_user_id = v_new_user_id`, `updated_at = NOW()`. (The `chk_account_requests_password_lifecycle` constraint guarantees `password_hash` cannot remain non-null.)
7. **Write Audit Log:** Insert a sanitized record into `public.admin_audit_logs` (actor, `'account_request_approved'`, target IDs, sanitized reason, non-sensitive metadata).

---

## 7. Optional Separate Proposal: Initial UMS Institution Record (NOT Executed in 4B.1)

No institutions are inserted by `database/migration_4b1_admin_foundation.sql`. If the project owner approves creating an initial UMS record in a subsequent manual step, an example verified record shape is:

- `id`: `'inst-ums'` (or UUID)
- `institution_code`: `'UMS'`
- `official_name`: `'Universiti Malaysia Sabah'`
- `abbreviation`: `'UMS'`
- `institution_type`: `'public_university'`
- `official_website`: `'https://www.ums.edu.my'`
- `location`: `'Kota Kinabalu, Sabah'`
- `status`: `'active'`

Existing officers, graduates, companies, referrals, and demands would still require explicit owner-approved reconciliation before linking to `'inst-ums'`.

---

## 8. Non-Destructive Recovery & Rollback Plan

**Never run a destructive rollback (`DROP TABLE`) after new production records have been created.**

- **Case A — Precondition Fails During Execution:** Because the migration runs inside `BEGIN ... COMMIT`, PostgreSQL automatically rolls back all changes cleanly; the database remains 100% untouched.
- **Case B — Issue Discovered Immediately After Execution (Zero New Rows in New Tables):**
  1. Restore from the pre-migration `pg_dump` / Supabase backup snapshot taken in Section 2 (preferred, cleanest recovery), **or**
  2. Keep the additive schema in place while continuing to run the existing backend (all Step 4B.1 additions are backward-compatible with the currently deployed application).
- **Case C — Issue Discovered After Production Writes Occur:**
  - Do **not** drop tables or columns. Fix forward with a targeted non-destructive patch or restore only via point-in-time recovery (PITR) with full stakeholder coordination.

---

## 9. Known Security & Operational Limitations

1. **Privileged Database Owners & `service_role` Scope:**
   - `public.admin_audit_logs` revokes `UPDATE`, `DELETE`, and `TRUNCATE` from `service_role` at the PostgreSQL privilege layer, providing strong application-level append-only enforcement.
   - However, database superuser/owner roles (`postgres`, `supabase_admin`) inherently retain full table ownership privileges in PostgreSQL and could still alter audit logs directly via SQL Editor. Operational access to the Supabase Dashboard and `postgres` credentials must therefore remain tightly restricted to authorized KiNaTECH administrators.
   - Similarly, `service_role` bypasses Row Level Security by design in Supabase; backend Express authorization middleware remains mandatory for all role, status, and institution-isolation checks.
2. **Default Privileges (`pg_default_acl`):**
   - This migration intentionally does **not** alter global `ALTER DEFAULT PRIVILEGES` for Supabase system roles so unrelated Supabase schemas/extensions remain untouched. Every future table or function added in later migrations must explicitly enable RLS, revoke `PUBLIC`/`anon`/`authenticated` privileges, and grant minimal privileges to `service_role`.
3. **Unverified Live SQL Execution in Local Workspace:**
   - No local PostgreSQL server (`psql`/`postgres`) is installed in this build container, and live database writes are strictly prohibited in Step 4B.1A. Therefore, live execution testing of the SQL scripts must be performed manually by the owner (ideally on a staging/branch Supabase project first, or after backup on the target database).
