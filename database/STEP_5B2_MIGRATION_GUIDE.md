# SaHARA — Step 5B.2 Database Migration & Recovery Guide

> **STATUS: PREPARATION ONLY — DO NOT EXECUTE AGAINST LIVE SUPABASE WITHOUT EXPLICIT PROJECT OWNER APPROVAL (STEP 5B.3)**

---

## 1. Exact Files & Execution Order

| Order | File Path | Mode | Mandatory / Optional | Purpose |
| --- | --- | --- | --- | --- |
| 1 | `database/preflight_step_5b2.sql` | **Read-Only** | **Mandatory** | Inspects PostgreSQL version, baseline tables/columns/constraints/indexes, RLS, effective privileges (`anon`/`authenticated`/`service_role`), `pg_default_acl`, `register_graduate_atomic` RPC, naming conflicts, FK integrity, baseline row counts, and DB size vs 500 MB limit. |
| 2 | *(External manual backup)* `pg_dump` | **Read-Only Export** | **Mandatory** | Creates and verifies a local encrypted/protected logical backup of the `public` schema before any DDL. |
| 3 | `database/migration_5b2_profile_foundation.sql` | **Transactional DDL** | **Mandatory (Step 5B.3)** | Adds 15 optional/defaulted columns to `public.graduate_profiles`, composite uniqueness `(id, user_id)`, 2 justified partial indexes, and creates `public.graduate_private_profiles` with RLS and least-privilege `service_role` CRUD grants. |
| 4 | `database/verify_step_5b2.sql` | **Read-Only** | **Mandatory (Step 5B.3)** | Verifies all new columns, types, nullability, defaults, validated constraints, indexes, RLS, least-privilege grants, exact record preservation, zero automatic backfill/classification, roles, RPC compatibility, and absence of Step 4 objects. |
| 5 | `database/remediation_step_5b2_existing_table_privileges.sql` | **Transactional Grant Fix** | **Optional (Separate Approval)** | Run ONLY if Preflight Sections 6–7 confirm that `anon`, `authenticated`, `PUBLIC`, or `service_role` still hold excess privileges (`TRUNCATE`, `REFERENCES`, `TRIGGER`, PG 17 `MAINTAIN`, or any public read/write) on the 5 existing tables. |
| 6 | `database/remediation_step_5b2_register_rpc.sql` | **Transactional RPC Install** | **Optional (Separate Approval)** | Run ONLY if Preflight Section 11 confirms `public.register_graduate_atomic(JSONB, JSONB)` is absent from the live database. Aborts safely if any function of that name already exists. |

---

## 2. Prerequisites & Owner Approval Gate

Before executing any SQL in Step 5B.3:

1. **Project Owner Sign-Off**: Explicit written approval from the project owner confirming:
   - Schema design (15 additive columns on `public.graduate_profiles` + dedicated `public.graduate_private_profiles` table).
   - Use of `expected_graduation_month TEXT` (`YYYY-MM`) rather than `DATE`.
   - Whether optional remediations (#5 existing table privileges and/or #6 `register_graduate_atomic` RPC restoration) should be executed during the same maintenance window.
2. **PostgreSQL Client Compatibility**: Ensure local `pg_dump` and `pg_restore` match or exceed the Supabase project's PostgreSQL major version (PostgreSQL 17+ if the project runs PG 17, so the `MAINTAIN` privilege keyword is recognized cleanly).
3. **Maintenance Window**: Schedule a brief low-traffic window (DDL acquires brief `ACCESS EXCLUSIVE` locks bounded by `lock_timeout = '5s'` and `statement_timeout = '30s'`).
4. **No Active App Code Changes Required First**: Because all new columns on `graduate_profiles` are nullable or defaulted and private fields live in a separate table (`graduate_private_profiles`), the existing Step 5B.1 application continues running undisturbed while Step 5B.3 applies the migration.

---

## 3. Backup Requirements, Secure Handling & Restore-Readiness Verification

Supabase's **Free Plan does NOT include automated daily backups or Point-in-Time Recovery (PITR)**. Manual logical backups are mandatory before any schema change.

### 3.1 Taking the Pre-Migration Logical Backup

Use the Supabase **Direct Connection** (or Session Pooler if IPv6 is unavailable) with a `pg_dump` version matching the server:

```bash
pg_dump "postgresql://postgres:<DB_PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres" \
  --schema=public \
  --format=custom \
  --no-owner \
  --file="sahara_pre_5b2_$(date -u +%Y%m%dT%H%M%SZ).dump"
```

### 3.2 Secure Backup Handling (PDPA Compliance)

- Backups contain real graduate personal details (`full_name`, `email`, `phone`) and scrypt password hashes (`users.password_hash`).
- **NEVER** commit `.dump` or `.sql` backup files into Git, upload them to public buckets, or share them over unencrypted chat/email.
- Restrict local file permissions immediately (`chmod 600 sahara_pre_5b2_*.dump`) and store encrypted at rest (e.g., encrypted volume or password-protected archive) only for the approved retention window.
- Securely delete temporary local copies once Step 5B.3 verification is complete and signed off.

### 3.3 Restore-Readiness Verification (Before Running Migration)

Verify the backup file is readable and structurally complete **before** executing Step 5B.3:

```bash
# 1. Confirm non-zero archive and inspect table-of-contents (must list all 5 core tables + TABLE DATA entries)
pg_restore --list sahara_pre_5b2_<TIMESTAMP>.dump | grep -E "TABLE (DATA )?public (users|companies|graduate_profiles|referrals|employer_demands)"

# 2. Record SHA-256 checksum for integrity verification
sha256sum sahara_pre_5b2_<TIMESTAMP>.dump
```

If a disposable local PostgreSQL instance or staging Supabase Free project is available, perform a dry-run restore using `--clean --if-exists --no-owner --no-privileges` and verify row counts match Preflight Section 15.

---

## 4. Expected Preflight & Verification Results

### Expected Preflight (`database/preflight_step_5b2.sql`)

- **Section 2**: All 5 core tables (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`) exist with `rls_enabled = true` and `rls_policy_count = 0`.
- **Section 12**: All 15 proposed columns report `already_exists = false`.
- **Section 13**: `graduate_private_profiles` and all Step 4 tables report `currently_exists = false`.
- **Section 14**: `orphaned_graduate_profiles = 0`, `null_key_graduate_profiles = 0`, `duplicate_graduate_user_ids = 0`.
- **Section 15**: Record exact baseline counts (`users_count`, `graduate_profiles_count`, `companies_count`, `referrals_count`, `employer_demands_count`) for post-migration comparison.
- **Section 16**: Database usage comfortably below the 500 MB Supabase Free-tier read-only threshold.

### Expected Post-Migration Verification (`database/verify_step_5b2.sql`)

- **Section 1**: All 15 rows show `passed = true`.
- **Section 2**: All 6 columns of `graduate_private_profiles` show `passed = true`.
- **Section 3**: All 20 named constraints show `exists_flag = true` and `is_validated = true`.
- **Section 5**: All 6 application tables show `rls_enabled = true` and `rls_policy_count = 0`.
- **Section 6**: ONLY 4 rows returned — `service_role` with `DELETE`, `INSERT`, `SELECT`, `UPDATE`. **Zero** rows for `anon`, `authenticated`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, or `MAINTAIN`.
- **Section 7**: Every baseline table count matches Preflight Section 15 identically; `graduate_private_profiles_count = 0`, `auto_classified_stage_count = 0`, `auto_classified_opp_count = 0`.
- **Section 8**: Only existing roles (`graduate`, `cedec_admin`, `employer`).
- **Section 10**: All Step 4 tables report `exists_in_public = false`.

---

## 5. Stop Conditions (Abort Execution Immediately)

**STOP** and escalate to the project owner before running `migration_5b2_profile_foundation.sql` if ANY of the following occur:

1. Preflight Section 12 shows any proposed column already exists with an unexpected type or default.
2. Preflight Section 13 shows `graduate_private_profiles` or unexpected Step 4 tables already exist.
3. Preflight Section 14 reports any non-zero orphaned or duplicate ownership counts.
4. Preflight Section 16 shows database size approaching 500 MB (e.g., `>= 85%` of Free-tier quota).
5. The manual `pg_dump` backup fails or `pg_restore --list` does not contain all 5 core tables and their `TABLE DATA`.
6. Any `RAISE EXCEPTION` occurs during `migration_5b2_profile_foundation.sql` (PostgreSQL will automatically roll back the transaction; do NOT retry blindly without diagnosing the exact cause).

---

## 6. Recovery Procedures (No Automatic Destructive Rollback)

> **Important**: Never run an automatic destructive `DROP TABLE` / `DROP COLUMN` rollback script against production without explicit owner review.

### 6.1 Recovery Before Transaction Commit

`database/migration_5b2_profile_foundation.sql` executes inside a single explicit `BEGIN ... COMMIT;` transaction with in-transaction precondition checks and post-DDL integrity assertions.
- If **any** precondition, lock timeout (`5s`), statement timeout (`30s`), DDL statement, or final assertion fails before `COMMIT`, PostgreSQL automatically rolls back the entire transaction with **zero schema or data changes**.

### 6.2 Recovery After Transaction Commit

Because Step 5B.2 is strictly additive (all new columns are nullable or defaulted and `graduate_private_profiles` is unused until Step 5C+):
- **Preferred path (Forward-Fix)**: If a minor non-blocking constraint or index issue is found after commit, leave existing data intact and prepare a targeted forward-fix migration rather than dropping objects or restoring a backup.
- **Emergency Backup Restore Warning**: Restoring the pre-migration `pg_dump` archive **overwrites every record created or edited after the backup timestamp** (new graduate registrations, profile updates, referrals, and employer requests will be permanently lost). Only consider a full restore during an active maintenance freeze with zero post-backup writes and explicit project owner sign-off.

---

## 7. Application Deployment Ordering & Privacy Prerequisites

1. **Step 5B.3 (Database Only)**: Execute Preflight → Backup → `migration_5b2_profile_foundation.sql` → `verify_step_5b2.sql` (and approved optional remediations). Because `graduate_private_profiles` is isolated and all new `graduate_profiles` columns default to `NULL` / `''` / `[]`, the currently deployed Step 5B.1 app cannot expose any newly added private fields.
2. **Before Activating New Profile Writes (Step 5C / 5D)**:
   - Replace `select=*` in `src/server/db.ts` (`listGraduates`, `findGraduateById`, `findGraduateByUserId`) with explicit column allowlists (`OWNER_PROFILE_ALLOWLIST` / `CEDEC_PROFILE_ALLOWLIST`).
   - Replace object-spread masking in `maskGraduateForEmployerPreview` (`src/shared/logic.ts:609-618`) with explicit `EMPLOYER_MASKED_PROFILE_ALLOWLIST` projection (`projectProfileForRole`) so `linkedin_url`, `github_url`, `other_links`, and `current_location` are never leaked to unreferred employers.
   - Add automated API tests proving zero exposure of `graduate_private_profiles` across `GET /api/graduates`, `GET /api/referrals`, `GET /api/analytics`, and `GET /api/export/csv`.
   - Confirm optional existing-table privilege remediation (`remediation_step_5b2_existing_table_privileges.sql`) has been applied if Preflight showed `anon` or `authenticated` still held direct grants on the 5 baseline tables.
3. **Legacy-vs-Structured Editing Consistency Strategy (Step 5C+)**:
   - Keep legacy flat columns (`institution`, `programme`, `graduation_year`, `fyp_*`, `internship_*`, `certifications`) intact as read/edit compatible fields.
   - Use `normalizeProfileForResume()` (`src/shared/profileFoundation.ts`) to present unified resume output without duplicating legacy FYP/internship entries when an equivalent structured entry exists.
   - Never run silent bulk backfills or overwrite existing user profiles; only update structured arrays when the authenticated profile owner explicitly edits and saves them.

---

## 8. Supabase Free-Tier Budget & Future Private Photo Storage Plan (Step 5F)

Verified against current official Supabase documentation:

| Resource | Supabase Free Plan Limit | Step 5B.2 / Future Step 5F Planning Budget |
| --- | --- | --- |
| **PostgreSQL Database** | **500 MB** (enters read-only mode when exceeded) | Additive columns + 2 partial indexes add negligible metadata overhead; `MAX_EXTENDED_PROFILE_PAYLOAD_BYTES` capped at **160 KB** and `MAX_PRIVATE_PROFILE_PAYLOAD_BYTES` at **32 KB** (well within existing 512 KB Express JSON limit). |
| **File Storage Quota** | **1 GB** total across project | Target compressed portrait photo size: **100–200 KB** (`512×512 px` WebP/JPEG after client-side resize & EXIF strip; raw upload ceiling **2 MB**). Supports ~5,000+ portrait photos within 1 GB, with safe replacement deleting orphaned previous objects. |
| **Max Upload File Size** | **50 MB** per file | Application enforces strict **2 MB** ceiling (JPEG/PNG/WebP only; SVG strictly rejected). |
| **Monthly Bandwidth / Egress** | **5 GB uncached + 5 GB cached** (10 GB total) | Private bucket (`sahara-profile-photos`, `public = false`) served via short-lived signed URLs (`300s` TTL) or authenticated owner proxy only when `show_photo = true`; zero demo uploads to Supabase Storage (in-memory demo isolation preserved). |
| **Data API Breaking Change (Oct 30, 2026)** | New tables receive **zero automatic grants** | `migration_5b2_profile_foundation.sql` explicitly grants `SELECT, INSERT, UPDATE, DELETE` on `public.graduate_private_profiles` to `service_role` only, preventing PostgreSQL `42501` backend errors while keeping `anon`/`authenticated` completely blocked. |
