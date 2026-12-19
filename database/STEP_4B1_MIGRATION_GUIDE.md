# SaHARA Step 4B.1 — Database Migration Guide (Revised 4B.1B)

**Scope:** Database foundation for KiNaTECH Super Admin, Career Centre & Employer manual approval workflow, institution-level data isolation, institution-specific company LOI partnerships, append-only administrative audit logs, least-privilege hardening, verified index restoration, and `register_graduate_atomic` RPC restoration.

**Status:** Preparation Only — **NOT YET AUTHORISED FOR LIVE EXECUTION.** Do not execute against live production until the revised SQL scripts pass independent review, preflight checks pass, and the project owner provides explicit execution approval.

---

## 1. Files Included in Step 4B.1

| File | Purpose | Modifies DB? |
|---|---|---|
| `database/preflight_step_4b1.sql` | 18 read-only pre-migration checks (version, row counts, integrity, exact scrypt format, M-005 index audit, direct/effective table & column privileges, explicit column ACLs, transitive role memberships & `SET ROLE` paths, default privileges, functions, event triggers, naming conflicts). | **No (Read-only)** |
| `database/migration_4b1_admin_foundation.sql` | Single-transaction, all-or-nothing, fail-fast additive PostgreSQL migration with mandatory pre-`COMMIT` security & privilege assertions. | **Yes (Manual execution only after owner approval)** |
| `database/verify_step_4b1.sql` | 12 read-only post-migration verification queries (schema, row counts, validated constraints, valid indexes, direct & effective table/column privileges, explicit column ACLs, PG17 `MAINTAIN`, RPC metadata, event triggers). | **No (Read-only)** |
| `database/STEP_4B1_MIGRATION_GUIDE.md` | Execution procedure, transaction/locking details, evidence-tiered compatibility analysis, backend enforcement contract, audit log allowlist, backup/recovery procedure, and limitations. | **No (Documentation)** |

---

## 2. Pre-Migration Backup, Maintenance Window & Safety Checklist (M-012)

Do **not** assume paid Supabase backup features (such as automated Point-in-Time Recovery / Pro backups) are enabled on the project. Use a free-tier-compatible logical backup procedure:

### 2.1 Logical Backup Procedure (No Paid Services Required)
1. **Schedule a Planned Low-Traffic Maintenance Window:**
   - Choose an off-peak period (e.g., late evening MYT) when external user testing and campaign sign-ups are inactive.
   - Coordinate with the team to pause or temporarily avoid concurrent production writes (new registrations, company reviews, referrals, hiring demands) during the brief migration window so no concurrent write traffic collides with DDL locks or diverges from the backup point.
2. **Create a Logical Backup Offline:**
   - From a trusted, encrypted operator workstation (never in a public runner or repository), obtain the direct PostgreSQL connection string from the Supabase Dashboard (`Settings -> Database`) and run a custom-format logical dump of the `public` schema:
     ```bash
     pg_dump --format=custom --no-owner --no-privileges --schema=public \
       --file="sahara_public_backup_$(date +%Y%m%d_%H%M%S).dump" \
       "<DIRECT_POSTGRES_CONNECTION_URI>"
     ```
   - Also export a plain-SQL schema + privileges snapshot (`--schema-only --schema=public`, including grants) for side-by-side audit reference.
   - **Strict Secret Hygiene:** Never commit `.dump` files, `.sql` data exports, database passwords, or connection URIs to GitHub or shared cloud folders. Store the backup in an access-controlled offline/encrypted location.
3. **Verify Backup Integrity & Restore-Readiness BEFORE Migrating:**
   - Confirm the dump file is non-empty and record its SHA-256 checksum (`sha256sum sahara_public_backup_*.dump`).
   - Verify archive readability and complete table-of-contents inspection:
     ```bash
     pg_restore --list sahara_public_backup_*.dump
     ```
     Confirm all 5 existing tables (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`) and their `TABLE DATA` entries appear cleanly in the TOC without archive errors.
   - Where a disposable local or temporary staging PostgreSQL database is available, perform a dry-run restore (`pg_restore --dbname="<DISPOSABLE_TEST_DB>" sahara_public_backup_*.dump`) to verify restore readiness without touching production.

### 2.2 Run Read-Only Preflight Checks
Execute `database/preflight_step_4b1.sql` in the Supabase SQL Editor and confirm:
- **PostgreSQL version** (`Query 0`): note `server_version_num` (checks whether PG16+ `SET` role option and PG17+ `MAINTAIN` privilege apply).
- **Mandatory zero-count blockers (`Query 5`):**
  - `invalid_users_company_id = 0`
  - `duplicate_normalized_user_emails = 0`
  - `users_with_unexpected_role = 0`
  - `existing_super_admin_users = 0`
- **Index verification (`Queries 8b & 8c` — M-005):**
  - `Query 8b` returns `0` invalid/unready indexes.
  - `Query 8c` shows every one of the 7 restored repository indexes as either `READY: missing and safe to restore` or `OK: exact compatible index already exists` — **zero** `BLOCKER` rows for incompatible same-named indexes or redundant differently-named equivalent indexes.
- **Privilege verification (`Queries 10–16` — M-006 & M-009):**
  - `Query 12` (explicit column-level ACLs from `pg_attribute.attacl`) returns `0` rows.
  - `Query 13` (effective column privileges for `public`/`anon`/`authenticated`) returns `0` rows.
  - `Query 14` (direct & transitive inherited role memberships and `SET ROLE` paths) confirms no unexpected role membership grants `anon` or `authenticated` access to `service_role` or privileged roles. *(If unexpected inherited privileges exist, treat them as a blocker and investigate before migrating; do NOT modify Supabase-managed role memberships automatically.)*
- **Naming conflicts (`Query 18`):** returns `0` rows (including `0` existing `register_graduate_atomic` overloads).
- Record baseline counts from `Queries 2, 3, and 4` for post-migration comparison.

---

## 3. Revised Transaction Strategy & Locking Implications (M-003)

`database/migration_4b1_admin_foundation.sql` executes as a **single all-or-nothing transaction (`BEGIN; ... COMMIT;`)** with `SET LOCAL lock_timeout = '5s'` and `SET LOCAL statement_timeout = '30s'`.

- **Why Single-Transaction Execution Is Appropriate Here:**
  - SaHARA is an early-stage university MVP database with small table row counts. Validating `fk_users_company_id` directly inside the transaction scans only the existing `users` rows (milliseconds), avoiding any split-transaction partial-completion state where DDL commits but post-`COMMIT` validation could fail or be skipped.
  - All 10 precondition checks (Section 0), all DDL and index creations (Sections 1–11), and all 10 mandatory post-DDL security/privilege/RLS/constraint assertions (Section 12) execute **before `COMMIT`**. Any violation rolls back the entire migration automatically with zero partial changes.
- **Accurate Locking Implications:**
  - `ALTER TABLE public.users ... ADD CONSTRAINT fk_users_company_id FOREIGN KEY ...` (validated directly) acquires `ACCESS EXCLUSIVE` briefly for `ADD COLUMN`/`DROP CONSTRAINT` and **`SHARE ROW EXCLUSIVE`** on both `public.users` and `public.companies` until `COMMIT`. Concurrent writes (`INSERT`, `UPDATE`, `DELETE`) on affected tables are blocked until the transaction commits; concurrent `SELECT` queries may wait briefly behind `ACCESS EXCLUSIVE` on altered tables.
  - `CREATE INDEX` acquires `SHARE` lock on the target table (blocks writes until index creation finishes; milliseconds on MVP tables).
  - Running during the planned low-traffic maintenance window with `lock_timeout = '5s'` ensures that if an unexpected long-running query holds a conflicting lock, the migration aborts cleanly instead of queueing production traffic.

---

## 4. Post-Migration Verification Steps

Immediately after `database/migration_4b1_admin_foundation.sql` commits cleanly:
1. Run `database/verify_step_4b1.sql` (read-only) in the Supabase SQL Editor and confirm:
   - `Query 1`: All 9 tables exist with expected column counts (`users: 19`, `companies: 17`, `graduate_profiles: 36`, `referrals: 12`, `employer_demands: 14`, `institutions: 10`, `account_requests: 25`, `institution_company_partnerships: 15`, `admin_audit_logs: 8`) and `rls_enabled = true`.
   - `Query 2`: Existing row counts match preflight identically; `users_super_admin_count = 0`, `users_with_institution_id = 0`, and all 4 new tables have `0` rows.
   - `Query 3`: `0` unvalidated constraints across all 9 tables.
   - `Query 4`: All 7 restored + 17 new indexes exist and `0` invalid/unready indexes exist.
   - `Query 5`: `0` RLS policies exist on the 9 application tables.
   - `Queries 6–9`: `0` explicit column ACLs (`Query 8`) and `0` privilege anomalies (`Query 9` — confirming `public`/`anon`/`authenticated` have zero table or column access, `service_role` has zero `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN`, and `admin_audit_logs` grants `service_role` strictly `SELECT, INSERT`).
   - `Query 10`: `register_graduate_atomic(p_user jsonb, p_profile jsonb)` is `SECURITY INVOKER`, pinned to `search_path=pg_catalog`, and executable only by `service_role` (and authorised DB admins).
   - `Query 11`: All Supabase event triggers (`ensure_rls`, `pgrst_ddl_watch`, `pgrst_drop_watch`, etc.) remain enabled and unchanged.
2. Verify `GET /api/health` on the running application returns `ok: true`, `database_status: "supabase_connected"`, `schema_ready: true`.

---

## 5. Compatibility Analysis & Verification Status (M-001, M-008, M-010, M-011)

Compatibility statements below are strictly separated by what has actually been verified versus what has **not** yet been executed:

### 5.1 What Has Been Verified (Static Code & SQL Review + Existing Mock Tests)
- **Static Inspection of `src/server/db.ts` (`registerGraduateAtomically`, lines 969–1048) & `src/server/apiRouter.ts`:**
  - `db.registerGraduateAtomically()` sends `{ p_user: dbUser, p_profile: dbProfile }` to `/rest/v1/rpc/register_graduate_atomic` and merges `{ ...user, ...(rpcResult?.user || {}) }`. Omitting `password_hash` from the RPC JSONB response (`to_jsonb(v_user) - 'password_hash'`) is compatible with this merge behavior and prevents echoing password hashes back over the network.
  - `toPublicUser()` (`src/server/apiRouter.ts`, lines 99–119) explicitly picks only the existing 8 `PublicUser` fields (`id, email, full_name, role, company_id, pdpa_consent, pdpa_consent_at, is_demo`), ignoring additive columns (`account_status`, `session_version`, etc.) until Step 4B.2 consumes them.
  - All 36 `graduate_profiles` columns, types, and defaults in `register_graduate_atomic` match `database/schema.sql` and `profileDraft` in `src/server/apiRouter.ts`. The compensating rollback fallback in `src/server/db.ts` remains untouched.
- **Static Inspection of `src/server/security.ts` (`hashPassword` & `verifyPassword`, lines 44–65 — M-008):**
  - `hashPassword()` generates `salt = crypto.randomBytes(16).toString('hex')` (16 random bytes = **32 lowercase hex chars**) and `derived = crypto.scryptSync(password, salt, 64).toString('hex')` (64-byte scrypt key = **128 lowercase hex chars**), formatted as `scrypt:<32-hex-salt>:<128-hex-derived>` (168 characters total).
  - Both `account_requests.chk_account_requests_password_lifecycle` and `register_graduate_atomic` now enforce this exact format (`^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$`). Existing `users.password_hash` values are never altered.
- **Static Inspection of Additive Defaults for Existing Writes:**
  - `users` new columns default safely (`account_status = 'active'`, `session_version = 1`, `institution_id = NULL`, etc.).
  - `companies` new columns default to `''`.
  - `referrals.institution_id`, `referrals.referred_by_user_id`, and `employer_demands.institution_id` default to `NULL`; composite FKs (`MATCH SIMPLE`) allow `institution_id IS NULL` so pre-4B.2 writes continue without requiring partnership rows yet.
  - `account_requests` enforces `pdpa_consent = TRUE AND pdpa_consent_at IS NOT NULL` (M-010); future Step 4C/4D backend routes MUST generate `pdpa_consent_at` server-side upon applicant consent. Existing `users` rows do not receive fabricated consent timestamps.
- **Existing Automated Tests (`npm test`):** 48/48 existing tests pass against in-memory and local mock PostgREST servers (these do **not** execute PostgreSQL DDL).

### 5.2 What Has NOT Been Tested Yet
- **Actual Migration Execution Against PostgreSQL:** **NOT TESTED.** No isolated local PostgreSQL instance (`psql`/`postgres`) is available in this build container, and the live Supabase database must not be used as a test environment.
- **Post-Migration End-to-End Integration Tests Against Real PostgreSQL:** **NOT TESTED** (registration via live RPC, login, profile updates, referrals, demands, and constraint enforcement must be verified against a real staging/target PostgreSQL instance after owner approval).

---

## 6. Institution-Level Isolation & Mandatory Future Backend Enforcement (M-002)

- **`users.institution_id`** is the single canonical verified institutional association for officers (`cedec_admin`) and graduates (`graduate`). `graduate_profiles.institution` remains preserved as free-text display data only.
- **Critical Limitation of Database Foreign Keys:** The composite `MATCH SIMPLE` foreign keys `fk_referrals_partnership` and `fk_employer_demands_partnership` guarantee **only** that a row exists in `public.institution_company_partnerships(institution_id, company_id)` when `institution_id IS NOT NULL`. They do **not** guarantee that the partnership is currently `verified`, that the institution is `active`, or that the graduate/officer belongs to that institution.
- **Mandatory Step 4B.2+ Backend Enforcement Rules (Deferred — Not Implemented Yet):**
  1. Target `institution` must have `status = 'active'`.
  2. Acting Career Centre Officer (`cedec_admin`) must belong to the relevant `institution_id` (`users.institution_id` verified non-null).
  3. Referred graduate must have a verified `users.institution_id` matching the officer's `institution_id`.
  4. Relevant `institution_company_partnerships` row must have `verification_status = 'verified'`.
  5. Partnership must have `background_checked = TRUE` and a valid `loi_reference` (`LENGTH(BTRIM(loi_reference)) >= 4`).
  6. `revoked` (or `pending`) partnerships must strictly block creation of new referrals and new employer hiring demands.
  7. `institution_id` must always be derived from the authenticated session / verified server-side records (never blindly trusted from client request bodies).
  8. Legacy unassigned records (`institution_id IS NULL`) must **never** become globally accessible through any fallback query; they remain preserved for explicit owner-approved reconciliation.
  9. Cross-institution access must **fail closed** (return empty set or HTTP 403).

---

## 7. Administrative Audit Logs & Backend Metadata Allowlist (M-004)

- `service_role` has strictly `SELECT, INSERT` on `public.admin_audit_logs` (no `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, or `MAINTAIN`).
- **Database CHECK Limitation:** The `safe_metadata` JSONB `CHECK` constraint (`NOT (safe_metadata ?| ARRAY[...])`) inspects **top-level keys only**. It is defense-in-depth and does **not** by itself guarantee that nested objects or arbitrary strings are free of secrets or personal data.
- **Mandatory Step 4B.2+ Backend Allowlist Specification:**
  - All writes to `admin_audit_logs.safe_metadata` MUST pass through a centralized server-side sanitizer that accepts **only** a strict flat allowlist of non-sensitive operational keys:
    - `requested_role`, `previous_status`, `new_status`, `previous_session_version`, `new_session_version`, `institution_id`, `company_id`, `institution_created` (boolean), `company_created` (boolean), `request_id`, `target_role`.
  - **Strictly Prohibited in Audit Logs:** arbitrary request bodies, nested objects containing user input, passwords, password hashes, session tokens, JWTs, API keys, secret keys, private graduate resumes, portfolio URLs, transcripts, phone numbers, or unnecessary personal data.

---

## 8. Deferred Design: Atomic Account Request Approval Transaction (For Step 4B.2 Review)

Final approval RPC creation is deferred until Step 4B.2 backend contract review. Required single-transaction sequence:
1. Verify acting user is an active `super_admin` (`role = 'super_admin' AND account_status = 'active'`).
2. Lock request row (`SELECT ... FROM public.account_requests WHERE id = $1 FOR UPDATE`) and abort if `status <> 'pending'`.
3. Verify zero existing `public.users` rows match `LOWER(BTRIM(email)) = v_request.normalized_email`.
4. Resolve/create verified `institution` (for `cedec_admin`) or verified/new pending `company` (for `employer`).
5. Insert into `public.users` copying `v_request.password_hash`, setting `account_status = 'active'`, `session_version = 1`, `approved_at = NOW()`, `approved_by = p_admin_id`.
6. Update `public.account_requests` setting `status = 'approved'`, **`password_hash = NULL`** (enforced by DB constraint), `reviewed_at`, `reviewed_by`, `decision_reason`, `approved_user_id`.
7. Insert allowlisted audit record into `public.admin_audit_logs`.

---

## 9. Optional Separate Proposal: Initial UMS Institution Record (NOT Executed in 4B.1)

No institutions are seeded by `database/migration_4b1_admin_foundation.sql`. If approved separately later by the owner:
- `institution_code`: `'UMS'`, `official_name`: `'Universiti Malaysia Sabah'`, `abbreviation`: `'UMS'`, `institution_type`: `'public_university'`, `official_website`: `'https://www.ums.edu.my'`, `location`: `'Kota Kinabalu, Sabah'`, `status`: `'active'`.
- Existing officers, graduates, companies, referrals, and demands would still require explicit owner-verified reconciliation.

---

## 10. Recovery Procedures (M-012)

1. **Failed Precondition Check (Section 0 of Migration):**
   - PostgreSQL rolls back the entire `BEGIN ... COMMIT` transaction automatically. Zero schema or data changes occurred. Diagnose the reported precondition error using `database/preflight_step_4b1.sql` and resolve safely before retrying.
2. **Failed DDL or Post-DDL Security Assertion (Sections 1–12 of Migration):**
   - Because the entire migration (including `fk_users_company_id` validation and Section 12 privilege/RLS assertions) executes inside one `BEGIN ... COMMIT` block, any failure rolls back **all** changes cleanly. Zero partial state remains.
3. **Unexpected Issue Discovered AFTER `COMMIT`:**
   - **CRITICAL WARNING:** Restoring an older logical backup (`pg_dump`) **overwrites or permanently loses any new production records created after the backup timestamp** (e.g., new graduate registrations, profile updates, referrals, or demands).
   - **Do NOT perform automatic destructive rollback (`DROP TABLE` or blind backup overwrite).**
   - **Preferred Recovery Path (when post-migration writes may exist):** Keep the database online or enter maintenance, analyze the exact issue, and apply a reviewed, non-destructive **forward-correction SQL patch**.
   - **Backup Restoration Only When Strictly Verified Safe:** Only consider restoring the pre-migration `pg_dump` snapshot if you have independently confirmed zero new production writes occurred after the backup (maintenance window still closed) and explicitly approved the restore.

---

## 11. Known Security & Operational Limitations

1. **Privileged Database Owners & `service_role` Scope:** Database owner roles (`postgres`, `supabase_admin`) inherently retain full table ownership over `admin_audit_logs` and can bypass `service_role` privilege restrictions; `service_role` also bypasses RLS by design in Supabase. Strict Supabase Dashboard access control and server-side Express authorization remain mandatory.
2. **Default Privileges & Supabase-Managed Roles:** This migration intentionally does not alter Supabase-managed role memberships or global `ALTER DEFAULT PRIVILEGES` for system roles. If unexpected inherited privileges are flagged by `preflight_step_4b1.sql` Query 14 or Section 12 assertions, treat them as a blocker and resolve with manual DBA review.
3. **Unverified Live SQL Execution:** No isolated local PostgreSQL engine is available in this container; SQL execution against a real PostgreSQL 15–17 engine remains **NOT TESTED** until run on an isolated staging database or manually reviewed and approved by the owner.
