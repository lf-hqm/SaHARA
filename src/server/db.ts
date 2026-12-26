import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type {
  ExtendedGraduateProfileFields,
  GraduatePrivateProfile,
  ProfessionalReferenceEntry,
  ResumePreferences,
} from '../shared/profileContracts.ts';
import {
  createEmptyExtendedProfileFields,
  inspectStoredResumePreferences,
} from '../shared/profileFoundation.ts';
import type {
  Company,
  DatabaseHealthStatus,
  EmployerDemand,
  GraduateProfile,
  HealthResponse,
  Referral,
  UserRole,
} from '../shared/types.ts';
import { createDemoSeedStore, type InMemoryStore, type StoredUser } from './seedData.ts';

export class DatabaseUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export class DatabaseConfigurationError extends DatabaseUnavailableError {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigurationError';
  }
}

export class DuplicateRecordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DuplicateRecordError';
  }
}

export class DemoSessionExpiredError extends Error {
  constructor(message = 'Your demo session has expired. Please launch a fresh demo session.') {
    super(message);
    this.name = 'DemoSessionExpiredError';
  }
}

export type SupabaseKeyType = 'secret' | 'legacy_jwt' | 'none';

export type SupabaseKeySource = 'SUPABASE_SECRET_KEY' | 'SUPABASE_SERVICE_ROLE_KEY' | 'none';

export interface SupabaseResolvedConfig {
  url: string;
  key: string;
  keyType: 'secret' | 'legacy_jwt';
  keySource: 'SUPABASE_SECRET_KEY' | 'SUPABASE_SERVICE_ROLE_KEY';
  hasConflictingLegacyKey: boolean;
}

export type SupabaseConfigState =
  | {
      state: 'demo_memory';
      urlValid: false;
      keyConfigured: false;
      keySource: 'none';
      keyType: 'none';
    }
  | {
      state: 'configuration_error';
      reason: string;
      urlValid: boolean;
      keyConfigured: boolean;
      keySource: SupabaseKeySource;
      keyType: SupabaseKeyType;
    }
  | {
      state: 'supabase';
      config: SupabaseResolvedConfig;
      urlValid: true;
      keyConfigured: true;
      keySource: 'SUPABASE_SECRET_KEY' | 'SUPABASE_SERVICE_ROLE_KEY';
      keyType: 'secret' | 'legacy_jwt';
    };

const PLACEHOLDER_RE = /^(MY_|YOUR_|REPLACE_|PLACEHOLDER|CHANGEME|INSERT_)/i;
const JWT_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const HEALTH_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 10000;

const REQUIRED_SCHEMA_PROBES: ReadonlyArray<{ table: string; select: string }> = [
  { table: 'users', select: 'id,role,company_id' },
  { table: 'graduate_profiles', select: 'id,user_id,account_consent,employer_preview_consent' },
  { table: 'companies', select: 'id,verification_status,loi_reference' },
  { table: 'referrals', select: 'id,graduate_id,company_id,status' },
  { table: 'employer_demands', select: 'id,company_id,status' },
];

/**
 * Normalizes environment variable values by trimming accidental whitespace and
 * stripping accidental matching outer single/double quotation marks.
 */
export function cleanEnvValue(raw: string | undefined): string {
  let val = (raw || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

function decodeJwtPayloadUnsafe(token: string): { role?: string; ref?: string } | null {
  try {
    const payloadSegment = token.split('.')[1];
    if (!payloadSegment) return null;
    const padded = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const decoded = JSON.parse(
      Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8')
    ) as { role?: string; ref?: string };
    return decoded && typeof decoded === 'object' ? decoded : null;
  } catch {
    return null;
  }
}

function extractSupabaseProjectRef(normalizedUrl: string): string | null {
  try {
    const parsed = new URL(normalizedUrl);
    const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
    return match ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

export function detectSupabaseKeyType(
  rawKey: string
): 'secret' | 'legacy_jwt' | 'publishable' | 'invalid' {
  const key = cleanEnvValue(rawKey);
  if (!key || key.length < 16 || /\s/.test(key) || PLACEHOLDER_RE.test(key)) {
    return 'invalid';
  }
  if (key.startsWith('sb_publishable_') || key.startsWith('sb_anon_')) {
    return 'publishable';
  }
  if (key.startsWith('sb_secret_')) {
    return key.length >= 20 ? 'secret' : 'invalid';
  }
  if (JWT_RE.test(key)) {
    const payload = decodeJwtPayloadUnsafe(key);
    if (!payload) {
      return 'invalid';
    }
    if (payload.role === 'anon' || payload.role === 'authenticated') {
      return 'publishable';
    }
    return 'legacy_jwt';
  }
  // Non-placeholder opaque server key (never transmitted as Authorization Bearer JWT)
  return 'secret';
}

function validateSupabaseUrl(rawUrl: string): { valid: boolean; normalized: string; reason?: string } {
  const trimmed = cleanEnvValue(rawUrl).replace(/\/+$/, '');
  if (!trimmed) {
    return { valid: false, normalized: '', reason: 'SUPABASE_URL is missing.' };
  }
  if (PLACEHOLDER_RE.test(trimmed)) {
    return { valid: false, normalized: '', reason: 'SUPABASE_URL contains a placeholder value.' };
  }
  try {
    const parsed = new URL(trimmed);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !isLocal) {
      return {
        valid: false,
        normalized: '',
        reason: 'SUPABASE_URL must use https:// (except localhost/127.0.0.1 for local testing).',
      };
    }
    if (parsed.hostname.includes('your-project') || parsed.hostname === 'example.com') {
      return {
        valid: false,
        normalized: '',
        reason: 'SUPABASE_URL still references an example placeholder hostname.',
      };
    }
    return { valid: true, normalized: trimmed };
  } catch {
    return { valid: false, normalized: '', reason: 'SUPABASE_URL is not a valid URL.' };
  }
}

export function getSupabaseConfigState(
  env: Record<string, string | undefined> = process.env
): SupabaseConfigState {
  const rawUrl = cleanEnvValue(env.SUPABASE_URL);
  const rawSecretKey = cleanEnvValue(env.SUPABASE_SECRET_KEY);
  const rawLegacyKey = cleanEnvValue(env.SUPABASE_SERVICE_ROLE_KEY);

  // Intentional Demo Mode ONLY when zero Supabase credentials are configured
  if (!rawUrl && !rawSecretKey && !rawLegacyKey) {
    return {
      state: 'demo_memory',
      urlValid: false,
      keyConfigured: false,
      keySource: 'none',
      keyType: 'none',
    };
  }

  const urlCheck = validateSupabaseUrl(rawUrl);

  // Prefer modern SUPABASE_SECRET_KEY when available; otherwise fall back to SUPABASE_SERVICE_ROLE_KEY
  const selectedKey = rawSecretKey || rawLegacyKey;
  const keySource: SupabaseKeySource = rawSecretKey
    ? 'SUPABASE_SECRET_KEY'
    : rawLegacyKey
    ? 'SUPABASE_SERVICE_ROLE_KEY'
    : 'none';

  if (!selectedKey || keySource === 'none') {
    return {
      state: 'configuration_error',
      reason:
        'SUPABASE_URL is set, but neither SUPABASE_SECRET_KEY nor SUPABASE_SERVICE_ROLE_KEY is configured.',
      urlValid: urlCheck.valid,
      keyConfigured: false,
      keySource: 'none',
      keyType: 'none',
    };
  }

  const detectedKeyType = detectSupabaseKeyType(selectedKey);
  if (detectedKeyType === 'publishable') {
    return {
      state: 'configuration_error',
      reason:
        'A publishable or anon client key was configured instead of a server-side secret key (SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY).',
      urlValid: urlCheck.valid,
      keyConfigured: false,
      keySource,
      keyType: 'none',
    };
  }

  if (detectedKeyType === 'invalid') {
    return {
      state: 'configuration_error',
      reason: 'The configured Supabase server API key is incomplete, malformed, or uses a placeholder value.',
      urlValid: urlCheck.valid,
      keyConfigured: false,
      keySource,
      keyType: 'none',
    };
  }

  if (!urlCheck.valid) {
    return {
      state: 'configuration_error',
      reason: urlCheck.reason || 'SUPABASE_URL is incomplete or invalid.',
      urlValid: false,
      keyConfigured: true,
      keySource,
      keyType: detectedKeyType,
    };
  }

  // Cross-project verification for legacy JWT keys: ensure JWT `ref` matches SUPABASE_URL project ref
  if (detectedKeyType === 'legacy_jwt') {
    const urlRef = extractSupabaseProjectRef(urlCheck.normalized);
    const jwtPayload = decodeJwtPayloadUnsafe(selectedKey);
    const jwtRef = typeof jwtPayload?.ref === 'string' ? jwtPayload.ref.trim().toLowerCase() : null;
    if (urlRef && jwtRef && urlRef !== jwtRef) {
      return {
        state: 'configuration_error',
        reason:
          'The configured Supabase API key belongs to a different Supabase project than SUPABASE_URL.',
        urlValid: true,
        keyConfigured: true,
        keySource,
        keyType: 'legacy_jwt',
      };
    }
  }

  return {
    state: 'supabase',
    config: {
      url: urlCheck.normalized,
      key: selectedKey,
      keyType: detectedKeyType,
      keySource,
      hasConflictingLegacyKey: Boolean(rawSecretKey && rawLegacyKey),
    },
    urlValid: true,
    keyConfigured: true,
    keySource,
    keyType: detectedKeyType,
  };
}

/**
 * Builds PostgREST headers following official Supabase API key requirements:
 * - Modern `sb_secret_...` keys are NOT JWTs and are sent ONLY via `apikey` (never `Authorization: Bearer`).
 * - Legacy JWT `service_role` keys (`eyJ...`) are sent via both `apikey` and `Authorization: Bearer`.
 */
export function buildSupabaseHeaders(
  cfg: Pick<SupabaseResolvedConfig, 'key' | 'keyType'>,
  prefer?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: cfg.key,
    'Content-Type': 'application/json',
  };

  if (cfg.keyType === 'legacy_jwt') {
    headers.Authorization = `Bearer ${cfg.key}`;
  }

  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

export function isDemoMode(env: Record<string, string | undefined> = process.env): boolean {
  return getSupabaseConfigState(env).state === 'demo_memory';
}

export function isSupabaseConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getSupabaseConfigState(env).state === 'supabase';
}

export function getStorageModeInfo(
  env: Record<string, string | undefined> = process.env
): {
  storage_mode: 'supabase' | 'demo_memory' | 'configuration_error';
  storage_label: string;
  is_demo_mode: boolean;
} {
  const configState = getSupabaseConfigState(env);
  if (configState.state === 'supabase') {
    return {
      storage_mode: 'supabase',
      storage_label: 'Your information is saved securely',
      is_demo_mode: false,
    };
  }
  if (configState.state === 'configuration_error') {
    return {
      storage_mode: 'configuration_error',
      storage_label: 'Database configuration requires attention',
      is_demo_mode: false,
    };
  }
  return {
    storage_mode: 'demo_memory',
    storage_label: 'Demo Mode — Sample Data Only',
    is_demo_mode: true,
  };
}

// ---- ISOLATED PER-VISITOR DEMO WORKSPACES ----
// Every demo visitor receives a private in-memory copy of fictional seed data,
// scoped per HTTP request via AsyncLocalStorage so demo reads/writes can NEVER
// touch live Supabase records or leak between visitors.
interface DemoWorkspaceEntry {
  store: InMemoryStore;
  createdAt: number;
  lastAccessedAt: number;
}

const demoWorkspaceContext = new AsyncLocalStorage<string | null>();
const demoWorkspaces = new Map<string, DemoWorkspaceEntry>();
export const MAX_DEMO_WORKSPACES = 200;
export const DEMO_WORKSPACE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function isDemoWorkspaceExpired(entry: DemoWorkspaceEntry, nowMs: number): boolean {
  return (
    nowMs - entry.createdAt > DEMO_WORKSPACE_TTL_MS ||
    nowMs - entry.lastAccessedAt > DEMO_WORKSPACE_TTL_MS
  );
}

export function pruneExpiredDemoWorkspaces(nowMs = Date.now()): number {
  let removed = 0;
  for (const [id, entry] of demoWorkspaces.entries()) {
    if (isDemoWorkspaceExpired(entry, nowMs)) {
      demoWorkspaces.delete(id);
      removed += 1;
    }
  }
  return removed;
}

export function createDemoWorkspace(nowMs = Date.now()): string {
  pruneExpiredDemoWorkspaces(nowMs);
  if (demoWorkspaces.size >= MAX_DEMO_WORKSPACES) {
    // Evict least-recently-used demo workspace to bound server memory
    let oldestId: string | null = null;
    let oldestAccess = Infinity;
    for (const [id, entry] of demoWorkspaces.entries()) {
      if (entry.lastAccessedAt < oldestAccess) {
        oldestAccess = entry.lastAccessedAt;
        oldestId = id;
      }
    }
    if (oldestId) {
      demoWorkspaces.delete(oldestId);
    }
  }
  const workspaceId = `demo-ws-${crypto.randomUUID()}`;
  demoWorkspaces.set(workspaceId, {
    store: createDemoSeedStore(),
    createdAt: nowMs,
    lastAccessedAt: nowMs,
  });
  return workspaceId;
}

export function hasDemoWorkspace(workspaceId: string, nowMs = Date.now()): boolean {
  if (!workspaceId || typeof workspaceId !== 'string') return false;
  const entry = demoWorkspaces.get(workspaceId);
  if (!entry) return false;
  if (isDemoWorkspaceExpired(entry, nowMs)) {
    demoWorkspaces.delete(workspaceId);
    return false;
  }
  entry.lastAccessedAt = nowMs;
  return true;
}

export function resetDemoWorkspace(workspaceId: string, nowMs = Date.now()): boolean {
  const existing = demoWorkspaces.get(workspaceId);
  if (!existing) return false;
  if (isDemoWorkspaceExpired(existing, nowMs)) {
    demoWorkspaces.delete(workspaceId);
    return false;
  }
  demoWorkspaces.set(workspaceId, {
    store: createDemoSeedStore(),
    createdAt: existing.createdAt,
    lastAccessedAt: nowMs,
  });
  return true;
}

export function deleteDemoWorkspace(workspaceId: string): void {
  if (workspaceId) {
    demoWorkspaces.delete(workspaceId);
  }
}

export function clearAllDemoWorkspaces(): void {
  demoWorkspaces.clear();
}

export function getDemoWorkspaceCount(): number {
  return demoWorkspaces.size;
}

export function getActiveDemoWorkspaceId(): string | null {
  return demoWorkspaceContext.getStore() ?? null;
}

export function runWithDemoWorkspace<T>(workspaceId: string, fn: () => T): T {
  return demoWorkspaceContext.run(workspaceId, fn);
}

/**
 * Ensures real account authentication/registration runs strictly outside any
 * demo workspace context even if the caller previously held a demo session cookie.
 */
export function runOutsideDemoWorkspace<T>(fn: () => T): T {
  return demoWorkspaceContext.run(null, fn);
}

let memoryStore: InMemoryStore | null = null;
function getMemoryStore(): InMemoryStore {
  if (!memoryStore) {
    memoryStore = createDemoSeedStore();
  }
  return memoryStore;
}

export function resolveActiveStorageMode():
  | { mode: 'memory'; store: InMemoryStore }
  | { mode: 'supabase'; config: SupabaseResolvedConfig } {
  const activeWorkspaceId = demoWorkspaceContext.getStore();
  if (activeWorkspaceId) {
    const entry = demoWorkspaces.get(activeWorkspaceId);
    const now = Date.now();
    if (!entry || isDemoWorkspaceExpired(entry, now)) {
      if (entry) demoWorkspaces.delete(activeWorkspaceId);
      throw new DemoSessionExpiredError();
    }
    entry.lastAccessedAt = now;
    return { mode: 'memory', store: entry.store };
  }

  const configState = getSupabaseConfigState();
  if (configState.state === 'demo_memory') {
    return { mode: 'memory', store: getMemoryStore() };
  }
  if (configState.state === 'configuration_error') {
    throw new DatabaseConfigurationError(
      'Persistent database configuration is incomplete or invalid. Please contact the system administrator.'
    );
  }
  return { mode: 'supabase', config: configState.config };
}

interface PostgrestErrorPayload {
  code?: string;
  message?: string;
  hint?: string;
  details?: string;
}

export type PostgrestErrorCategory =
  | 'insufficient_permissions'
  | 'invalid_credentials'
  | 'missing_schema'
  | 'data_api_schema'
  | 'server_error';

/**
 * Distinguishes PostgreSQL permission errors (42501) from authentication/API-key errors,
 * missing schema/table/column errors, Data API schema exposure errors, and upstream 5xx errors.
 * Never assumes every HTTP 401 or 403 means an invalid API key.
 */
export function classifyPostgrestError(
  status: number,
  payload: PostgrestErrorPayload
): PostgrestErrorCategory {
  const code = String(payload.code || '').trim().toUpperCase();
  const message = String(payload.message || '').toLowerCase();

  // PostgreSQL insufficient_privilege (e.g. automatic API grants disabled for service_role)
  // PostgREST commonly surfaces SQLSTATE 42501 as HTTP 401 or HTTP 403.
  if (
    code === '42501' ||
    message.includes('permission denied') ||
    message.includes('must be owner')
  ) {
    return 'insufficient_permissions';
  }

  // Data API exposed-schema configuration mismatch
  if (code === 'PGRST106' || message.includes('schema must be one of')) {
    return 'data_api_schema';
  }

  // Missing table / missing column / schema cache miss
  if (
    status === 404 ||
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    message.includes('could not find the table') ||
    message.includes('does not exist')
  ) {
    return 'missing_schema';
  }

  // Authentication / API key / JWT rejection
  if (
    status === 401 ||
    status === 403 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    code === 'PGRST303' ||
    message.includes('invalid api key') ||
    message.includes('no api key') ||
    message.includes('legacy api keys') ||
    message.includes('jwt')
  ) {
    return 'invalid_credentials';
  }

  if (status === 400) {
    return 'missing_schema';
  }

  return 'server_error';
}

async function parseErrorPayload(response: Response): Promise<PostgrestErrorPayload> {
  try {
    const text = await response.text();
    if (!text) return {};
    const parsed = JSON.parse(text) as PostgrestErrorPayload;
    return typeof parsed === 'object' && parsed ? parsed : {};
  } catch {
    return {};
  }
}

export async function supabaseFetch<T>(
  pathOrTable: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    query?: string;
    body?: unknown;
    prefer?: string;
    isRpc?: boolean;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const resolved = resolveActiveStorageMode();
  if (resolved.mode !== 'supabase') {
    throw new DatabaseUnavailableError('Persistent database is not configured.');
  }

  const endpointPath = options.isRpc ? `rpc/${pathOrTable}` : pathOrTable;
  const url = `${resolved.config.url}/rest/v1/${endpointPath}${options.query ? `?${options.query}` : ''}`;
  const headers = buildSupabaseHeaders(resolved.config, options.prefer);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS),
    });
  } catch {
    console.warn(
      '[SaHARA DB Request Failed]',
      JSON.stringify({
        category: 'supabase_unavailable',
        method: options.method || 'GET',
        target: endpointPath,
        key_source: resolved.config.keySource,
        key_type: resolved.config.keyType,
      })
    );
    throw new DatabaseUnavailableError(
      'Unable to reach the configured database right now. Please try again shortly.'
    );
  }

  if (!response.ok) {
    const errPayload = await parseErrorPayload(response);
    if (response.status === 409 || errPayload.code === '23505') {
      throw new DuplicateRecordError('A record with this unique identifier already exists.');
    }
    const category = classifyPostgrestError(response.status, errPayload);
    console.warn(
      '[SaHARA DB Error]',
      JSON.stringify({
        category,
        http_status: response.status,
        pg_code: errPayload.code || null,
        method: options.method || 'GET',
        target: endpointPath,
        key_source: resolved.config.keySource,
        key_type: resolved.config.keyType,
      })
    );
    throw new DatabaseUnavailableError(
      'The database could not complete this request. Please check your configuration or try again.'
    );
  }

  if (response.status === 204) {
    return [] as unknown as T;
  }
  const text = await response.text();
  if (!text) {
    return [] as unknown as T;
  }
  return JSON.parse(text) as T;
}

/**
 * Genuine lightweight database connectivity, authentication, permission, and schema check.
 * Returns zero rows / zero personal records and never leaks credentials or URLs.
 */
export async function checkDatabaseHealth(
  env: Record<string, string | undefined> = process.env
): Promise<HealthResponse> {
  const configState = getSupabaseConfigState(env);

  if (configState.state === 'demo_memory') {
    return {
      ok: true,
      database_status: 'demo_memory',
      storage_mode: 'demo_memory',
      storage_label: 'Demo Mode — Sample Data Only',
      is_demo_mode: true,
      schema_ready: true,
      checks: {
        url_valid: false,
        key_configured: false,
        key_source: 'none',
        key_type: 'none',
        reachable: true,
        authenticated: false,
        permissions_ok: true,
        required_tables_ready: true,
      },
      version: '2.0.0',
    };
  }

  if (configState.state === 'configuration_error') {
    console.warn(
      '[SaHARA DB Health]',
      JSON.stringify({
        database_status: 'invalid_credentials',
        url_valid: configState.urlValid,
        key_configured: configState.keyConfigured,
        key_source: configState.keySource,
        key_type: configState.keyType,
        reason: configState.reason,
      })
    );
    return {
      ok: false,
      database_status: 'invalid_credentials',
      storage_mode: 'configuration_error',
      storage_label: 'Database configuration requires attention',
      is_demo_mode: false,
      schema_ready: false,
      checks: {
        url_valid: configState.urlValid,
        key_configured: configState.keyConfigured,
        key_source: configState.keySource,
        key_type: configState.keyType,
        reachable: false,
        authenticated: false,
        permissions_ok: false,
        required_tables_ready: false,
      },
      error: configState.reason,
      version: '2.0.0',
    };
  }

  const { config } = configState;
  const headers = buildSupabaseHeaders(config);

  const probeResults = await Promise.all(
    REQUIRED_SCHEMA_PROBES.map(async (probe) => {
      const url = `${config.url}/rest/v1/${probe.table}?select=${encodeURIComponent(probe.select)}&limit=0`;
      try {
        const res = await fetch(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
        });
        if (res.ok) {
          return {
            table: probe.table,
            ok: true as const,
            reachable: true,
            status: res.status,
            pgCode: null as string | null,
            category: 'ok' as const,
          };
        }
        const errPayload = await parseErrorPayload(res);
        const category = classifyPostgrestError(res.status, errPayload);
        return {
          table: probe.table,
          ok: false as const,
          reachable: true,
          status: res.status,
          pgCode: errPayload.code || null,
          category,
        };
      } catch {
        return {
          table: probe.table,
          ok: false as const,
          reachable: false,
          status: 0,
          pgCode: null as string | null,
          category: 'network' as const,
        };
      }
    })
  );

  const allReady = probeResults.every((r) => r.ok);
  if (allReady) {
    return {
      ok: true,
      database_status: 'supabase_connected',
      storage_mode: 'supabase',
      storage_label: 'Your information is saved securely',
      is_demo_mode: false,
      schema_ready: true,
      checks: {
        url_valid: true,
        key_configured: true,
        key_source: config.keySource,
        key_type: config.keyType,
        reachable: true,
        authenticated: true,
        permissions_ok: true,
        required_tables_ready: true,
      },
      version: '2.0.0',
    };
  }

  const reachable = probeResults.some((r) => r.reachable);
  const authFailures = probeResults.filter((r) => r.category === 'invalid_credentials');
  const permissionFailures = probeResults.filter((r) => r.category === 'insufficient_permissions');
  const dataApiSchemaFailures = probeResults.filter((r) => r.category === 'data_api_schema');
  const missingSchemaFailures = probeResults.filter((r) => r.category === 'missing_schema');
  const serverFailures = probeResults.filter((r) => r.category === 'server_error');

  const deniedTables = permissionFailures.map((r) => r.table);
  const missingTables = missingSchemaFailures.map((r) => r.table);

  let databaseStatus: DatabaseHealthStatus = 'supabase_unavailable';
  let storageMode: 'supabase' | 'configuration_error' = 'supabase';
  let storageLabel = 'Persistent database temporarily unavailable';
  let safeError = 'Unable to reach the configured Supabase project endpoint.';

  if (!reachable) {
    databaseStatus = 'supabase_unavailable';
    safeError = 'Unable to reach the configured Supabase project endpoint.';
  } else if (authFailures.length > 0) {
    databaseStatus = 'invalid_credentials';
    storageMode = 'configuration_error';
    storageLabel = 'Database configuration requires attention';
    safeError =
      config.keySource === 'SUPABASE_SERVICE_ROLE_KEY'
        ? 'Supabase rejected the configured legacy SUPABASE_SERVICE_ROLE_KEY. Configure a valid SUPABASE_SECRET_KEY (sb_secret_...) or verify the project API key.'
        : 'Supabase rejected the configured SUPABASE_SECRET_KEY. Verify that it is active and belongs to the same Supabase project as SUPABASE_URL.';
  } else if (permissionFailures.length > 0) {
    databaseStatus = 'insufficient_permissions';
    storageLabel = 'Database permissions require administrator setup';
    safeError = `Supabase authenticated successfully, but service_role lacks privileges on required tables (${deniedTables.join(', ')}). Run database/grants_service_role.sql in the Supabase SQL Editor.`;
  } else if (dataApiSchemaFailures.length > 0) {
    databaseStatus = 'missing_schema';
    storageLabel = 'Database schema setup required';
    safeError =
      'Supabase Data API does not currently expose the public schema. Enable the public schema in Supabase Project Settings -> Data API.';
  } else if (missingTables.length > 0) {
    databaseStatus = 'missing_schema';
    storageLabel = 'Database schema setup required';
    safeError = `Required MVP 2.0 database tables or columns are missing or incomplete (${missingTables.join(', ')}). Apply database/schema.sql or database/migration_2_0.sql.`;
  } else if (serverFailures.length > 0) {
    databaseStatus = 'supabase_unavailable';
    safeError = 'Supabase returned a temporary service error during connectivity verification.';
  }

  // Protected server-side diagnostics (never logs keys, tokens, headers, or URLs)
  console.warn(
    '[SaHARA DB Health]',
    JSON.stringify({
      database_status: databaseStatus,
      key_source: config.keySource,
      key_type: config.keyType,
      both_keys_configured: config.hasConflictingLegacyKey,
      reachable,
      http_statuses: Array.from(new Set(probeResults.map((r) => r.status))),
      pg_codes: Array.from(new Set(probeResults.map((r) => r.pgCode).filter(Boolean))),
      denied_tables: deniedTables,
      missing_tables: missingTables,
      data_api_schema_error: dataApiSchemaFailures.length > 0,
    })
  );

  const authenticated = reachable && authFailures.length === 0;
  const permissionsOk = authenticated && permissionFailures.length === 0;

  return {
    ok: false,
    database_status: databaseStatus,
    storage_mode: storageMode,
    storage_label: storageLabel,
    is_demo_mode: false,
    schema_ready: false,
    checks: {
      url_valid: true,
      key_configured: true,
      key_source: config.keySource,
      key_type: config.keyType,
      reachable,
      authenticated,
      permissions_ok: permissionsOk,
      required_tables_ready: false,
      ...(missingTables.length > 0 ? { missing_tables: missingTables } : {}),
      ...(deniedTables.length > 0 ? { denied_tables: deniedTables } : {}),
    },
    error: safeError,
    version: '2.0.0',
  };
}

// Explicit PostgREST column selections (Step 5C.1): replaces unrestricted `select=*`
// so newly added or private columns are never pulled into unrelated operational queries.
export const USER_AUTH_COLUMNS =
  'id,email,password_hash,full_name,role,company_id,pdpa_consent,pdpa_consent_at,created_at';

export const USER_PUBLIC_COLUMNS =
  'id,email,full_name,role,company_id,pdpa_consent,pdpa_consent_at,created_at';

export const GRADUATE_LEGACY_COLUMNS = [
  'id',
  'user_id',
  'full_name',
  'email',
  'phone',
  'institution',
  'faculty',
  'qualification_level',
  'programme',
  'graduation_year',
  'transcript_status',
  'technical_skills',
  'practical_skills',
  'soft_skills',
  'fyp_title',
  'fyp_summary',
  'fyp_not_applicable',
  'internship_org',
  'internship_role',
  'internship_summary',
  'internship_not_applicable',
  'certifications',
  'employment_status',
  'employment_status_updated_at',
  'preferred_field',
  'preferred_location',
  'availability',
  'experience_years',
  'expected_salary_rm',
  'languages',
  'portfolio_url',
  'career_summary',
  'account_consent',
  'employer_preview_consent',
  'completion_score',
  'updated_at',
].join(',');

export const GRADUATE_EXTENDED_COLUMNS = [
  'id',
  'user_id',
  'academic_stage',
  'opportunity_preference',
  'expected_graduation_month',
  'cgpa',
  'cgpa_scale',
  'headline',
  'current_location',
  'linkedin_url',
  'github_url',
  'other_links',
  'additional_education',
  'work_experiences',
  'projects',
  'activities_awards',
  'detailed_certifications',
  'updated_at',
].join(',');

export const COMPANY_COLUMNS =
  'id,name,industry_sector,location,contact_person,contact_email,contact_phone,verification_status,loi_reference,background_checked,safety_scope_notes,reviewed_by,reviewed_at,revocation_reason,created_at';

export const REFERRAL_COLUMNS =
  'id,graduate_id,company_id,recommended_position,status,cedec_notes,employer_notes,referred_by,referred_at,updated_at';

export const EMPLOYER_DEMAND_COLUMNS =
  'id,company_id,company_name,job_title,headcount,required_qualification,technical_skills,expected_intake_date,salary_range,language_requirements,additional_notes,status,created_at';

function referralColumns(): string {
  return REFERRAL_COLUMNS + (process.env.SAHARA_RECRUITMENT === '1' ? ',demand_id' : '');
}

function demandColumns(): string {
  return EMPLOYER_DEMAND_COLUMNS + (process.env.SAHARA_RECRUITMENT === '1' ? ',opportunity_type,workplace_location' : '');
}

export const GRADUATE_PRIVATE_PROFILE_COLUMNS =
  'graduate_id,user_id,professional_references,profile_photo_path,resume_preferences,updated_at';

/**
 * Minimal PostgREST projection for owner-only resume design preferences (SEC-5E-002).
 * Deliberately excludes `professional_references` and `profile_photo_path` so preference
 * reads and writes never retrieve unrelated sensitive private columns from the database.
 */
export const GRADUATE_RESUME_PREFERENCES_COLUMNS =
  'graduate_id,user_id,resume_preferences,updated_at';

export interface GraduateResumePreferencesRecord {
  graduate_id: string;
  user_id: string;
  resume_preferences: ResumePreferences | Record<string, unknown> | null;
  updated_at: string;
}

export type SaveResumePreferencesOutcome =
  | { outcome: 'saved'; record: GraduateResumePreferencesRecord }
  | { outcome: 'conflict_future_version'; record: GraduateResumePreferencesRecord }
  | { outcome: 'conflict_concurrent'; record: GraduateResumePreferencesRecord | null }
  | { outcome: 'not_found' };

export interface SaveResumePreferencesOptions {
  expectedUpdatedAt?: string | null;
  hasExpectedUpdatedAt?: boolean;
}

export interface GraduateExtendedRecord extends Required<ExtendedGraduateProfileFields> {
  id: string;
  user_id: string;
  updated_at: string;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

let lastPrivateProfileTimestampMs = 0;

/**
 * Produces a strictly monotonic ISO timestamp for `graduate_private_profiles.updated_at`
 * so consecutive updates within the same millisecond still advance `updated_at` cleanly
 * for conditional optimistic-concurrency checks.
 */
function nextMonotonicPrivateTimestamp(
  requestedIso: string,
  previousIso?: string | null
): string {
  const reqMs = Date.parse(requestedIso);
  let nextMs = Number.isFinite(reqMs) ? reqMs : Date.now();
  if (previousIso) {
    const prevMs = Date.parse(previousIso);
    if (Number.isFinite(prevMs) && nextMs <= prevMs) {
      nextMs = prevMs + 1;
    }
  }
  if (nextMs <= lastPrivateProfileTimestampMs) {
    nextMs = lastPrivateProfileTimestampMs + 1;
  }
  lastPrivateProfileTimestampMs = nextMs;
  const candidate = new Date(nextMs).toISOString();
  if (previousIso && candidate === previousIso) {
    lastPrivateProfileTimestampMs = nextMs + 1;
    return new Date(lastPrivateProfileTimestampMs).toISOString();
  }
  return candidate;
}

export const db = {
  // ---- USERS ----
  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<StoredUser[]>('users', {
        query: `email=eq.${encodeURIComponent(normalized)}&select=${USER_AUTH_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    return active.store.users.find((u) => u.email.toLowerCase() === normalized) || null;
  },

  async findUserById(id: string): Promise<Omit<StoredUser, 'password_hash'> | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Array<Omit<StoredUser, 'password_hash'>>>('users', {
        query: `id=eq.${encodeURIComponent(id)}&select=${USER_PUBLIC_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    const found = active.store.users.find((u) => u.id === id);
    if (!found) return null;
    return {
      id: found.id,
      email: found.email,
      full_name: found.full_name,
      role: found.role,
      company_id: found.company_id,
      pdpa_consent: found.pdpa_consent,
      pdpa_consent_at: found.pdpa_consent_at,
      created_at: found.created_at,
      is_demo: found.is_demo,
    };
  },

  async countUsersByRole(role: UserRole): Promise<number> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Array<{ id: string }>>('users', {
        query: `role=eq.${encodeURIComponent(role)}&select=id`,
      });
      return rows.length;
    }
    return active.store.users.filter((u) => u.role === role).length;
  },

  async createUser(user: StoredUser): Promise<StoredUser> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const { is_demo: _ignored, ...dbUser } = user;
      const rows = await supabaseFetch<StoredUser[]>('users', {
        method: 'POST',
        query: `select=${USER_PUBLIC_COLUMNS}`,
        body: dbUser,
        prefer: 'return=representation',
      });
      return rows[0] ? { ...user, ...rows[0] } : user;
    }
    if (active.store.users.some((u) => u.email.toLowerCase() === user.email.toLowerCase())) {
      throw new DuplicateRecordError('An account with this email already exists.');
    }
    active.store.users.push(user);
    return user;
  },

  async deleteUserById(id: string): Promise<void> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      await supabaseFetch<unknown>('users', {
        method: 'DELETE',
        query: `id=eq.${encodeURIComponent(id)}`,
      });
      return;
    }
    active.store.users = active.store.users.filter((u) => u.id !== id);
  },

  /**
   * Atomically creates a graduate account and its linked graduate_profiles record.
   * Uses the PostgreSQL `register_graduate_atomic` transactional RPC when installed;
   * otherwise executes user + profile writes with guaranteed compensating rollback
   * so failed profile creation can never leave an orphaned user account.
   * Never auto-creates `graduate_private_profiles` rows.
   */
  async registerGraduateAtomically(
    user: StoredUser,
    profile: GraduateProfile
  ): Promise<{ user: StoredUser; profile: GraduateProfile }> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'memory') {
      if (active.store.users.some((u) => u.email.toLowerCase() === user.email.toLowerCase())) {
        throw new DuplicateRecordError('An account with this email already exists.');
      }
      active.store.users.push(user);
      try {
        active.store.graduates.push(profile);
        return { user, profile };
      } catch (err) {
        active.store.users = active.store.users.filter((u) => u.id !== user.id);
        throw err;
      }
    }

    const { is_demo: _ignoredDemo, ...dbUser } = user;
    const { is_masked_preview: _ignoredPreview, ...dbProfile } = profile;

    // 1. Attempt single-transaction PostgreSQL RPC first
    const rpcUrl = `${active.config.url}/rest/v1/rpc/register_graduate_atomic`;
    let rpcResponse: Response | null = null;
    try {
      rpcResponse = await fetch(rpcUrl, {
        method: 'POST',
        headers: buildSupabaseHeaders(active.config),
        body: JSON.stringify({ p_user: dbUser, p_profile: dbProfile }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new DatabaseUnavailableError(
        'Unable to reach the configured database right now. Please try again shortly.'
      );
    }

    if (rpcResponse.ok) {
      const rpcResult = (await rpcResponse.json()) as {
        user?: StoredUser;
        profile?: GraduateProfile;
      };
      return {
        user: { ...user, ...(rpcResult?.user || {}) },
        profile: rpcResult?.profile || profile,
      };
    }

    const rpcErr = await parseErrorPayload(rpcResponse);
    if (rpcResponse.status === 409 || rpcErr.code === '23505') {
      throw new DuplicateRecordError('An account with this email already exists.');
    }

    const rpcMissing =
      rpcResponse.status === 404 ||
      rpcErr.code === 'PGRST202' ||
      rpcErr.code === '42883';

    if (!rpcMissing) {
      throw new DatabaseUnavailableError(
        'The database could not complete graduate registration. Please try again shortly.'
      );
    }

    // 2. Verified fallback when RPC has not yet been installed: create user, then profile,
    //    and strictly roll back the user row if profile persistence fails.
    const createdUser = await db.createUser(user);
    try {
      const savedProfile = await db.upsertGraduate(profile);
      return { user: createdUser, profile: savedProfile };
    } catch (profileErr) {
      try {
        await db.deleteUserById(createdUser.id);
      } catch (rollbackErr) {
        console.error(
          '[SaHARA Registration Rollback Failed]',
          rollbackErr instanceof Error ? rollbackErr.message : 'Rollback error'
        );
      }
      throw profileErr;
    }
  },

  // ---- GRADUATES ----
  async listGraduates(): Promise<GraduateProfile[]> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      return await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: `select=${GRADUATE_LEGACY_COLUMNS}&order=updated_at.desc`,
      });
    }
    return [...active.store.graduates].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at)
    );
  },

  async findGraduateById(id: string): Promise<GraduateProfile | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: `id=eq.${encodeURIComponent(id)}&select=${GRADUATE_LEGACY_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    return active.store.graduates.find((g) => g.id === id) || null;
  },

  async findGraduateByUserId(userId: string): Promise<GraduateProfile | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        query: `user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_LEGACY_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    return active.store.graduates.find((g) => g.user_id === userId) || null;
  },

  async upsertGraduate(profile: GraduateProfile): Promise<GraduateProfile> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const { is_masked_preview: _ignored, ...dbProfile } = profile;
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        method: 'POST',
        query: `on_conflict=user_id&select=${GRADUATE_LEGACY_COLUMNS}`,
        body: dbProfile,
        prefer: 'resolution=merge-duplicates,return=representation',
      });
      return rows[0] || profile;
    }
    const idx = active.store.graduates.findIndex(
      (g) => g.id === profile.id || g.user_id === profile.user_id
    );
    if (idx >= 0) {
      active.store.graduates[idx] = { ...active.store.graduates[idx], ...profile };
    } else {
      active.store.graduates.push(profile);
    }
    return active.store.graduates[idx >= 0 ? idx : active.store.graduates.length - 1];
  },

  /**
   * Targeted owner-scoped PATCH for existing graduate legacy profile fields.
   * Uses PostgREST PATCH scoped by BOTH `id` and `user_id` so existing values in
   * the 15 Step 5B.2 extended columns are NEVER overwritten with defaults during
   * unrelated legacy profile updates.
   */
  async updateGraduateProfile(
    id: string,
    userId: string,
    patch: Omit<GraduateProfile, 'id' | 'user_id' | 'email' | 'is_masked_preview'>
  ): Promise<GraduateProfile | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateProfile[]>('graduate_profiles', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_LEGACY_COLUMNS}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const idx = active.store.graduates.findIndex(
      (g) => g.id === id && g.user_id === userId
    );
    if (idx < 0) return null;
    active.store.graduates[idx] = {
      ...active.store.graduates[idx],
      ...patch,
      id: active.store.graduates[idx].id,
      user_id: active.store.graduates[idx].user_id,
      email: active.store.graduates[idx].email,
    };
    return active.store.graduates[idx];
  },

  /**
   * Owner-scoped reader for the 15 extended profile columns on `public.graduate_profiles`.
   * Uses the dedicated `GRADUATE_EXTENDED_COLUMNS` selection so legacy queries never pull
   * extended columns automatically.
   */
  async findGraduateExtendedByOwner(
    graduateId: string,
    userId: string
  ): Promise<GraduateExtendedRecord | null> {
    if (!graduateId || !userId) return null;
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateExtendedRecord[]>('graduate_profiles', {
        query: `id=eq.${encodeURIComponent(graduateId)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_EXTENDED_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    const ownerProfile = active.store.graduates.find(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (!ownerProfile) return null;
    const ext = active.store.extendedProfiles[graduateId] || createEmptyExtendedProfileFields();
    return cloneJson({
      id: ownerProfile.id,
      user_id: ownerProfile.user_id,
      ...createEmptyExtendedProfileFields(),
      ...ext,
      updated_at: ownerProfile.updated_at,
    });
  },

  /**
   * Owner-scoped PATCH for the 15 extended profile columns on `public.graduate_profiles`.
   * Only explicitly supplied validated fields (plus `updated_at`) are patched so omitted
   * extended fields and all legacy profile columns remain completely untouched.
   */
  async updateGraduateExtendedByOwner(
    graduateId: string,
    userId: string,
    patch: Partial<ExtendedGraduateProfileFields> & { updated_at: string }
  ): Promise<GraduateExtendedRecord | null> {
    if (!graduateId || !userId) return null;
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateExtendedRecord[]>('graduate_profiles', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(graduateId)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_EXTENDED_COLUMNS}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const idx = active.store.graduates.findIndex(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (idx < 0) return null;
    const currentExt =
      active.store.extendedProfiles[graduateId] || createEmptyExtendedProfileFields();
    const { updated_at, ...fieldUpdates } = patch;
    const merged: Required<ExtendedGraduateProfileFields> = {
      ...createEmptyExtendedProfileFields(),
      ...cloneJson(currentExt),
    };
    for (const [key, val] of Object.entries(fieldUpdates)) {
      if (val !== undefined) {
        (merged as Record<string, unknown>)[key] = cloneJson(val);
      }
    }
    active.store.extendedProfiles[graduateId] = merged;
    active.store.graduates[idx] = {
      ...active.store.graduates[idx],
      updated_at,
    };
    return cloneJson({
      id: active.store.graduates[idx].id,
      user_id: active.store.graduates[idx].user_id,
      ...merged,
      updated_at,
    });
  },

  /**
   * Server-side owner-scoped reader for `public.graduate_private_profiles`.
   * Never creates a missing record on read. Works identically in both Supabase
   * and isolated per-visitor demo workspaces.
   */
  async findPrivateProfileByOwner(
    graduateId: string,
    userId: string
  ): Promise<GraduatePrivateProfile | null> {
    if (!graduateId || !userId) return null;
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduatePrivateProfile[]>('graduate_private_profiles', {
        query: `graduate_id=eq.${encodeURIComponent(graduateId)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_PRIVATE_PROFILE_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    const ownerProfile = active.store.graduates.find(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (!ownerProfile) return null;
    const found = active.store.privateProfiles.find(
      (p) => p.graduate_id === graduateId && p.user_id === userId
    );
    return found ? cloneJson(found) : null;
  },

  /**
   * Minimal owner-scoped reader for `graduate_private_profiles` resume preferences (SEC-5E-002).
   * Selects ONLY `graduate_id,user_id,resume_preferences,updated_at` — never retrieves
   * `professional_references` or `profile_photo_path`. Never creates a missing row on read.
   */
  async findResumePreferencesByOwner(
    graduateId: string,
    userId: string
  ): Promise<GraduateResumePreferencesRecord | null> {
    if (!graduateId || !userId) return null;
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<GraduateResumePreferencesRecord[]>(
        'graduate_private_profiles',
        {
          query: `graduate_id=eq.${encodeURIComponent(graduateId)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_RESUME_PREFERENCES_COLUMNS}&limit=1`,
        }
      );
      return rows[0] || null;
    }
    const ownerProfile = active.store.graduates.find(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (!ownerProfile) return null;
    const found = active.store.privateProfiles.find(
      (p) => p.graduate_id === graduateId && p.user_id === userId
    );
    if (!found) return null;
    return {
      graduate_id: found.graduate_id,
      user_id: found.user_id,
      resume_preferences: cloneJson(found.resume_preferences),
      updated_at: found.updated_at,
    };
  },

  /**
   * Owner-scoped persistence for `graduate_private_profiles.professional_references`.
   * - If a private row already exists, updates ONLY `professional_references` and `updated_at`
   *   via owner-scoped PATCH (`graduate_id` + `user_id`), preserving `profile_photo_path` and
   *   `resume_preferences`.
   * - If no private row exists yet, inserts a new row with server-derived ownership keys so
   *   database defaults populate `profile_photo_path` and `resume_preferences`.
   * - If a concurrent insert triggers a uniqueness conflict (409/23505), safely retries the
   *   owner-scoped PATCH without overwriting unrelated private fields.
   */
  async savePrivateReferencesByOwner(
    graduateId: string,
    userId: string,
    references: ProfessionalReferenceEntry[],
    updatedAt: string
  ): Promise<GraduatePrivateProfile | null> {
    if (!graduateId || !userId) return null;
    const active = resolveActiveStorageMode();
    const effectiveUpdatedAt = nextMonotonicPrivateTimestamp(updatedAt);

    if (active.mode === 'supabase') {
      const patchQuery = `graduate_id=eq.${encodeURIComponent(graduateId)}&user_id=eq.${encodeURIComponent(userId)}&select=${GRADUATE_PRIVATE_PROFILE_COLUMNS}`;
      const patchBody = {
        professional_references: references,
        updated_at: effectiveUpdatedAt,
      };

      // 1. Update existing owner-scoped row without touching photo path or resume preferences
      const patched = await supabaseFetch<GraduatePrivateProfile[]>(
        'graduate_private_profiles',
        {
          method: 'PATCH',
          query: patchQuery,
          body: patchBody,
          prefer: 'return=representation',
        }
      );
      if (patched[0]) {
        return patched[0];
      }

      // 2. Insert new private row when absent (never uses unrestricted upsert)
      try {
        const inserted = await supabaseFetch<GraduatePrivateProfile[]>(
          'graduate_private_profiles',
          {
            method: 'POST',
            query: `select=${GRADUATE_PRIVATE_PROFILE_COLUMNS}`,
            body: {
              graduate_id: graduateId,
              user_id: userId,
              professional_references: references,
              updated_at: effectiveUpdatedAt,
            },
            prefer: 'return=representation',
          }
        );
        return inserted[0] || null;
      } catch (err) {
        // 3. Handle concurrent insert conflict (23505) safely by retrying owner-scoped PATCH
        if (err instanceof DuplicateRecordError) {
          const retried = await supabaseFetch<GraduatePrivateProfile[]>(
            'graduate_private_profiles',
            {
              method: 'PATCH',
              query: patchQuery,
              body: patchBody,
              prefer: 'return=representation',
            }
          );
          return retried[0] || null;
        }
        throw err;
      }
    }

    const ownerProfile = active.store.graduates.find(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (!ownerProfile) return null;

    const existingIdx = active.store.privateProfiles.findIndex(
      (p) => p.graduate_id === graduateId && p.user_id === userId
    );
    if (existingIdx >= 0) {
      const prevTs = active.store.privateProfiles[existingIdx].updated_at;
      active.store.privateProfiles[existingIdx] = {
        ...active.store.privateProfiles[existingIdx],
        professional_references: cloneJson(references),
        updated_at: nextMonotonicPrivateTimestamp(updatedAt, prevTs),
      };
      return cloneJson(active.store.privateProfiles[existingIdx]);
    }

    const created: GraduatePrivateProfile = {
      graduate_id: graduateId,
      user_id: userId,
      professional_references: cloneJson(references),
      profile_photo_path: null,
      // Mirrors PostgreSQL `'{}'::jsonb` default so saving references alone does not
      // falsely mark resume_preferences as explicitly customised.
      resume_preferences: {} as unknown as ResumePreferences,
      updated_at: effectiveUpdatedAt,
    };
    active.store.privateProfiles.push(created);
    return cloneJson(created);
  },

  /**
   * Conditional, minimal-projection, owner-scoped persistence for
   * `graduate_private_profiles.resume_preferences` (DATA-5E-002 & SEC-5E-002).
   * - Selects ONLY `GRADUATE_RESUME_PREFERENCES_COLUMNS` on every read/write.
   * - Enforces optimistic concurrency using `updated_at=eq.<observed>` on PATCH so
   *   concurrent writers (including an intervening future-version upgrade or second
   *   browser tab) cannot silently overwrite each other.
   * - Re-reads and inspects stored `schema_version` on zero-row conditional PATCH or
   *   duplicate insert (`23505`) rather than unconditionally overwriting.
   * - Note: `updated_at` is shared across `graduate_private_profiles`, so a concurrent
   *   update to `professional_references` conservatively triggers `conflict_concurrent`.
   */
  async saveResumePreferencesByOwner(
    graduateId: string,
    userId: string,
    preferences: ResumePreferences,
    updatedAt: string,
    options: SaveResumePreferencesOptions = {}
  ): Promise<SaveResumePreferencesOutcome> {
    if (!graduateId || !userId) return { outcome: 'not_found' };
    const active = resolveActiveStorageMode();
    const hasExpected = options.hasExpectedUpdatedAt === true;
    const expectedUpdatedAt = options.expectedUpdatedAt ?? null;

    const classifyConflict = (
      row: GraduateResumePreferencesRecord | null
    ): SaveResumePreferencesOutcome => {
      if (row) {
        const inspected = inspectStoredResumePreferences(
          row.resume_preferences,
          preferences.language
        );
        if (inspected.status === 'future_version') {
          return { outcome: 'conflict_future_version', record: row };
        }
      }
      return { outcome: 'conflict_concurrent', record: row };
    };

    if (active.mode === 'supabase') {
      const encGrad = encodeURIComponent(graduateId);
      const encUser = encodeURIComponent(userId);

      const conditionalPatch = async (
        observedUpdatedAt: string
      ): Promise<GraduateResumePreferencesRecord | null> => {
        const nextTs = nextMonotonicPrivateTimestamp(updatedAt, observedUpdatedAt);
        const patched = await supabaseFetch<GraduateResumePreferencesRecord[]>(
          'graduate_private_profiles',
          {
            method: 'PATCH',
            query: `graduate_id=eq.${encGrad}&user_id=eq.${encUser}&updated_at=eq.${encodeURIComponent(
              observedUpdatedAt
            )}&select=${GRADUATE_RESUME_PREFERENCES_COLUMNS}`,
            body: {
              resume_preferences: preferences,
              updated_at: nextTs,
            },
            prefer: 'return=representation',
          }
        );
        return patched[0] || null;
      };

      const insertNewRow = async (): Promise<GraduateResumePreferencesRecord | null> => {
        const nextTs = nextMonotonicPrivateTimestamp(updatedAt);
        const inserted = await supabaseFetch<GraduateResumePreferencesRecord[]>(
          'graduate_private_profiles',
          {
            method: 'POST',
            query: `select=${GRADUATE_RESUME_PREFERENCES_COLUMNS}`,
            body: {
              graduate_id: graduateId,
              user_id: userId,
              resume_preferences: preferences,
              updated_at: nextTs,
            },
            prefer: 'return=representation',
          }
        );
        return inserted[0] || null;
      };

      // Case A: Caller supplied explicit optimistic-concurrency baseline (`expected_updated_at`)
      if (hasExpected) {
        if (expectedUpdatedAt === null) {
          // Caller observed no private profile row existed
          const existing = await db.findResumePreferencesByOwner(graduateId, userId);
          if (existing) {
            return classifyConflict(existing);
          }
          try {
            const created = await insertNewRow();
            return created ? { outcome: 'saved', record: created } : { outcome: 'not_found' };
          } catch (err) {
            if (err instanceof DuplicateRecordError) {
              const concurrentRow = await db.findResumePreferencesByOwner(graduateId, userId);
              return classifyConflict(concurrentRow);
            }
            throw err;
          }
        }

        // Caller observed an existing private profile row at `expectedUpdatedAt`
        const existing = await db.findResumePreferencesByOwner(graduateId, userId);
        if (!existing) {
          return { outcome: 'conflict_concurrent', record: null };
        }
        const inspectedExisting = inspectStoredResumePreferences(
          existing.resume_preferences,
          preferences.language
        );
        if (inspectedExisting.status === 'future_version') {
          return { outcome: 'conflict_future_version', record: existing };
        }
        if (existing.updated_at !== expectedUpdatedAt) {
          return { outcome: 'conflict_concurrent', record: existing };
        }

        const updated = await conditionalPatch(expectedUpdatedAt);
        if (updated) {
          return { outcome: 'saved', record: updated };
        }
        // Conditional PATCH matched 0 rows because an intervening write changed `updated_at`
        const latest = await db.findResumePreferencesByOwner(graduateId, userId);
        return classifyConflict(latest);
      }

      // Case B: Direct API caller omitted `expected_updated_at` — still enforce server-side
      // conditional PATCH against the observed `updated_at` and safe 23505 inspection so a
      // racing future-version or saved-v1 write is never silently overwritten.
      const existing = await db.findResumePreferencesByOwner(graduateId, userId);
      if (existing) {
        const inspectedExisting = inspectStoredResumePreferences(
          existing.resume_preferences,
          preferences.language
        );
        if (inspectedExisting.status === 'future_version') {
          return { outcome: 'conflict_future_version', record: existing };
        }
        const updated = await conditionalPatch(existing.updated_at);
        if (updated) {
          return { outcome: 'saved', record: updated };
        }
        const latest = await db.findResumePreferencesByOwner(graduateId, userId);
        return classifyConflict(latest);
      }

      try {
        const created = await insertNewRow();
        return created ? { outcome: 'saved', record: created } : { outcome: 'not_found' };
      } catch (err) {
        if (err instanceof DuplicateRecordError) {
          const concurrentRow = await db.findResumePreferencesByOwner(graduateId, userId);
          if (!concurrentRow) {
            return { outcome: 'conflict_concurrent', record: null };
          }
          const inspectedConcurrent = inspectStoredResumePreferences(
            concurrentRow.resume_preferences,
            preferences.language
          );
          if (inspectedConcurrent.status === 'future_version') {
            return { outcome: 'conflict_future_version', record: concurrentRow };
          }
          if (inspectedConcurrent.status === 'saved') {
            return { outcome: 'conflict_concurrent', record: concurrentRow };
          }
          // Concurrent row was created for sibling fields (e.g. photo/references) without
          // complete saved v1 preferences — apply a conditional PATCH bound to its updated_at.
          const updated = await conditionalPatch(concurrentRow.updated_at);
          if (updated) {
            return { outcome: 'saved', record: updated };
          }
          const latest = await db.findResumePreferencesByOwner(graduateId, userId);
          return classifyConflict(latest);
        }
        throw err;
      }
    }

    // Isolated Demo / in-memory mode (exact semantic parity with Supabase mode)
    const ownerProfile = active.store.graduates.find(
      (g) => g.id === graduateId && g.user_id === userId
    );
    if (!ownerProfile) return { outcome: 'not_found' };

    const projectRecord = (p: GraduatePrivateProfile): GraduateResumePreferencesRecord => ({
      graduate_id: p.graduate_id,
      user_id: p.user_id,
      resume_preferences: cloneJson(p.resume_preferences),
      updated_at: p.updated_at,
    });

    const existingIdx = active.store.privateProfiles.findIndex(
      (p) => p.graduate_id === graduateId && p.user_id === userId
    );
    if (existingIdx >= 0) {
      const existing = active.store.privateProfiles[existingIdx];
      const inspectedExisting = inspectStoredResumePreferences(
        existing.resume_preferences,
        preferences.language
      );
      if (inspectedExisting.status === 'future_version') {
        return { outcome: 'conflict_future_version', record: projectRecord(existing) };
      }
      if (hasExpected) {
        if (expectedUpdatedAt === null || existing.updated_at !== expectedUpdatedAt) {
          return { outcome: 'conflict_concurrent', record: projectRecord(existing) };
        }
      }
      const nextTs = nextMonotonicPrivateTimestamp(updatedAt, existing.updated_at);
      active.store.privateProfiles[existingIdx] = {
        ...existing,
        resume_preferences: cloneJson(preferences),
        updated_at: nextTs,
      };
      return {
        outcome: 'saved',
        record: projectRecord(active.store.privateProfiles[existingIdx]),
      };
    }

    if (hasExpected && expectedUpdatedAt !== null) {
      return { outcome: 'conflict_concurrent', record: null };
    }

    const nextTs = nextMonotonicPrivateTimestamp(updatedAt);
    const created: GraduatePrivateProfile = {
      graduate_id: graduateId,
      user_id: userId,
      professional_references: [],
      profile_photo_path: null,
      resume_preferences: cloneJson(preferences),
      updated_at: nextTs,
    };
    active.store.privateProfiles.push(created);
    return { outcome: 'saved', record: projectRecord(created) };
  },

  // ---- COMPANIES ----
  async listCompanies(): Promise<Company[]> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      return await supabaseFetch<Company[]>('companies', {
        query: `select=${COMPANY_COLUMNS}&order=created_at.desc`,
      });
    }
    return [...active.store.companies].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async findCompanyById(id: string): Promise<Company | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Company[]>('companies', {
        query: `id=eq.${encodeURIComponent(id)}&select=${COMPANY_COLUMNS}&limit=1`,
      });
      return rows[0] || null;
    }
    return active.store.companies.find((c) => c.id === id) || null;
  },

  async createCompany(company: Company): Promise<Company> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Company[]>('companies', {
        method: 'POST',
        query: `select=${COMPANY_COLUMNS}`,
        body: company,
        prefer: 'return=representation',
      });
      return rows[0] || company;
    }
    active.store.companies.unshift(company);
    return company;
  },

  async updateCompany(id: string, patch: Partial<Company>): Promise<Company | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Company[]>('companies', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}&select=${COMPANY_COLUMNS}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const idx = active.store.companies.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    active.store.companies[idx] = { ...active.store.companies[idx], ...patch };
    return active.store.companies[idx];
  },

  async deleteCompanyById(id: string): Promise<void> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      await supabaseFetch<unknown>('companies', {
        method: 'DELETE',
        query: `id=eq.${encodeURIComponent(id)}`,
      });
      return;
    }
    active.store.companies = active.store.companies.filter((c) => c.id !== id);
  },

  // ---- REFERRALS ----
  async listReferrals(): Promise<Referral[]> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      return await supabaseFetch<Referral[]>('referrals', {
        query: `select=${referralColumns()}&order=referred_at.desc`,
      });
    }
    return [...active.store.referrals].sort((a, b) =>
      b.referred_at.localeCompare(a.referred_at)
    );
  },

  async findReferralById(id: string): Promise<Referral | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Referral[]>('referrals', {
        query: `id=eq.${encodeURIComponent(id)}&select=${referralColumns()}&limit=1`,
      });
      return rows[0] || null;
    }
    return active.store.referrals.find((r) => r.id === id) || null;
  },

  async createReferral(referral: Referral): Promise<Referral> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const dbRef = {
        id: referral.id,
        ...(referral.demand_id ? { demand_id: referral.demand_id } : {}),
        graduate_id: referral.graduate_id,
        company_id: referral.company_id,
        recommended_position: referral.recommended_position,
        status: referral.status,
        cedec_notes: referral.cedec_notes,
        employer_notes: referral.employer_notes,
        referred_by: referral.referred_by,
        referred_at: referral.referred_at,
        updated_at: referral.updated_at,
      };
      const rows = await supabaseFetch<Referral[]>('referrals', {
        method: 'POST',
        query: `select=${referralColumns()}`,
        body: dbRef,
        prefer: 'return=representation',
      });
      return rows[0] || referral;
    }
    if (active.store.referrals.some(r => r.graduate_id === referral.graduate_id && r.company_id === referral.company_id &&
      r.recommended_position.trim().toLowerCase() === referral.recommended_position.trim().toLowerCase())) {
      throw new DuplicateRecordError('Duplicate referral');
    }
    active.store.referrals.unshift(referral);
    return referral;
  },

  async updateReferral(id: string, patch: Partial<Referral>): Promise<Referral | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<Referral[]>('referrals', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}&select=${referralColumns()}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const idx = active.store.referrals.findIndex((r) => r.id === id);
    if (idx < 0) return null;
    active.store.referrals[idx] = { ...active.store.referrals[idx], ...patch };
    return active.store.referrals[idx];
  },

  // ---- EMPLOYER DEMANDS (HIRING REQUESTS) ----
  async listDemands(): Promise<EmployerDemand[]> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      return await supabaseFetch<EmployerDemand[]>('employer_demands', {
        query: `select=${demandColumns()}&order=created_at.desc`,
      });
    }
    return [...active.store.demands].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  },

  async createDemand(demand: EmployerDemand): Promise<EmployerDemand> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<EmployerDemand[]>('employer_demands', {
        method: 'POST',
        query: `select=${demandColumns()}`,
        body: demand,
        prefer: 'return=representation',
      });
      return rows[0] || demand;
    }
    active.store.demands.unshift(demand);
    return demand;
  },

  async updateDemand(id: string, patch: Partial<EmployerDemand>): Promise<EmployerDemand | null> {
    const active = resolveActiveStorageMode();
    if (active.mode === 'supabase') {
      const rows = await supabaseFetch<EmployerDemand[]>('employer_demands', {
        method: 'PATCH',
        query: `id=eq.${encodeURIComponent(id)}&select=${demandColumns()}`,
        body: patch,
        prefer: 'return=representation',
      });
      return rows[0] || null;
    }
    const idx = active.store.demands.findIndex((d) => d.id === id);
    if (idx < 0) return null;
    active.store.demands[idx] = { ...active.store.demands[idx], ...patch };
    return active.store.demands[idx];
  },
};
