import type {
  GitHubProfilePayload,
  LiveLink,
  RateLimitInfo,
  ReadmeQualitySignals,
  Repo,
  User,
} from '../types/github';
import { computeLanguageStats } from '../utils/auditor';

export { computeLanguageStats };

const GITHUB_API_BASE = 'https://api.github.com';
const PROFILE_CACHE_PREFIX = 'gitpulse_profile_cache_v1:';
const README_CACHE_PREFIX = 'gitpulse_readme_cache_v1:';
const GITHUB_PAT_STORAGE_KEY = 'github_pat';
const CACHE_TTL_MS = 30 * 60 * 1000;
const INITIAL_README_ENRICH_LIMIT = 8;

interface CachedProfileEntry {
  timestamp: number;
  payload: GitHubProfilePayload;
}

interface CachedReadmeEntry {
  timestamp: number;
  readmeText: string | null;
}

const memoryProfileCache = new Map<string, CachedProfileEntry>();
const memoryReadmeCache = new Map<string, CachedReadmeEntry>();

function safeGetStorageItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorageItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}

function safeRemoveStorageItem(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

export function resolveGitHubToken(explicitToken?: string): string | undefined {
  const fromArg = explicitToken?.trim();
  if (fromArg) return fromArg;

  const fromStorage = safeGetStorageItem(GITHUB_PAT_STORAGE_KEY)?.trim();
  if (fromStorage) return fromStorage;

  const fromEnv = import.meta.env.VITE_GITHUB_TOKEN?.trim();
  if (fromEnv) return fromEnv;

  return undefined;
}

function hydrateCachedPayload(
  payload: GitHubProfilePayload
): GitHubProfilePayload {
  if (!payload.rateLimit?.resetAt) return payload;
  return {
    ...payload,
    rateLimit: {
      ...payload.rateLimit,
      resetAt: new Date(payload.rateLimit.resetAt),
    },
  };
}

function getCachedProfile(username: string): GitHubProfilePayload | null {
  const normalized = username.toLowerCase();
  const key = `${PROFILE_CACHE_PREFIX}${normalized}`;
  const now = Date.now();

  const memEntry = memoryProfileCache.get(normalized);
  if (memEntry) {
    if (now - memEntry.timestamp <= CACHE_TTL_MS) {
      return hydrateCachedPayload(memEntry.payload);
    }
    memoryProfileCache.delete(normalized);
  }

  const raw = safeGetStorageItem(key);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as CachedProfileEntry;
    if (
      !parsed ||
      typeof parsed.timestamp !== 'number' ||
      !parsed.payload?.user ||
      !Array.isArray(parsed.payload?.repos)
    ) {
      safeRemoveStorageItem(key);
      return null;
    }

    if (now - parsed.timestamp > CACHE_TTL_MS) {
      safeRemoveStorageItem(key);
      return null;
    }

    const hydrated = hydrateCachedPayload(parsed.payload);
    memoryProfileCache.set(normalized, {
      timestamp: parsed.timestamp,
      payload: hydrated,
    });
    return hydrated;
  } catch {
    safeRemoveStorageItem(key);
    return null;
  }
}

function setCachedProfile(
  username: string,
  payload: GitHubProfilePayload
): void {
  const normalized = username.toLowerCase();
  const entry: CachedProfileEntry = {
    timestamp: Date.now(),
    payload,
  };
  memoryProfileCache.set(normalized, entry);
  safeSetStorageItem(`${PROFILE_CACHE_PREFIX}${normalized}`, JSON.stringify(entry));
}

function patchCachedProfileRepo(owner: string, updatedRepo: Repo): void {
  const normalized = owner.toLowerCase();
  const cached = getCachedProfile(normalized);
  if (!cached) return;

  const nextRepos = cached.repos.map((r) =>
    r.id === updatedRepo.id ? updatedRepo : r
  );
  setCachedProfile(normalized, {
    ...cached,
    repos: nextRepos,
  });
}

function getCachedReadme(owner: string, repoName: string): CachedReadmeEntry | null {
  const cacheId = `${owner.toLowerCase()}/${repoName.toLowerCase()}`;
  const storageKey = `${README_CACHE_PREFIX}${cacheId}`;
  const now = Date.now();

  const memEntry = memoryReadmeCache.get(cacheId);
  if (memEntry) {
    if (now - memEntry.timestamp <= CACHE_TTL_MS) {
      return memEntry;
    }
    memoryReadmeCache.delete(cacheId);
  }

  const raw = safeGetStorageItem(storageKey);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as CachedReadmeEntry;
    if (
      !parsed ||
      typeof parsed.timestamp !== 'number' ||
      (parsed.readmeText !== null && typeof parsed.readmeText !== 'string')
    ) {
      safeRemoveStorageItem(storageKey);
      return null;
    }

    if (now - parsed.timestamp > CACHE_TTL_MS) {
      safeRemoveStorageItem(storageKey);
      return null;
    }

    memoryReadmeCache.set(cacheId, parsed);
    return parsed;
  } catch {
    safeRemoveStorageItem(storageKey);
    return null;
  }
}

function setCachedReadme(
  owner: string,
  repoName: string,
  readmeText: string | null
): void {
  const cacheId = `${owner.toLowerCase()}/${repoName.toLowerCase()}`;
  const entry: CachedReadmeEntry = {
    timestamp: Date.now(),
    readmeText,
  };
  memoryReadmeCache.set(cacheId, entry);
  safeSetStorageItem(`${README_CACHE_PREFIX}${cacheId}`, JSON.stringify(entry));
}

const IGNORED_URL_EXTENSIONS =
  /\.(?:png|jpe?g|gif|svg|webp|ico|mp4|mov|webm|pdf|zip|tar|gz|md|json|yaml|yml|xml|css|js)(?:[?#].*)?$/i;

const IGNORED_SUBSTRINGS = [
  'shields.io',
  'badge',
  'githubusercontent.com',
  'github.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'youtu.be',
  'img.',
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'example.com',
  'opensource.org',
  'creativecommons.org',
  'w3.org',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'discord.gg',
  'discord.com',
  'medium.com',
];

export type GitHubErrorCode =
  | 'NOT_FOUND'
  | 'RATE_LIMIT'
  | 'UNAUTHORIZED'
  | 'NETWORK'
  | 'INVALID_INPUT'
  | 'UNKNOWN';

export class GitHubApiError extends Error {
  public readonly status: number;
  public readonly code: GitHubErrorCode;
  public readonly resetAt: Date | null;

  constructor(
    message: string,
    status: number,
    code: GitHubErrorCode,
    resetAt: Date | null = null
  ) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.code = code;
    this.resetAt = resetAt;
  }
}

function parseRateLimitHeaders(
  headers: Headers,
  authenticated: boolean
): RateLimitInfo | null {
  const limitRaw = headers.get('x-ratelimit-limit');
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const resetRaw = headers.get('x-ratelimit-reset');

  if (!limitRaw || !remainingRaw) {
    return null;
  }

  const limit = Number.parseInt(limitRaw, 10);
  const remaining = Number.parseInt(remainingRaw, 10);
  const resetSeconds = resetRaw ? Number.parseInt(resetRaw, 10) : NaN;

  return {
    limit: Number.isFinite(limit) ? limit : authenticated ? 5000 : 60,
    remaining: Number.isFinite(remaining) ? remaining : 0,
    resetAt: Number.isFinite(resetSeconds) ? new Date(resetSeconds * 1000) : null,
    authenticated,
  };
}

function buildHeaders(
  token?: string,
  accept = 'application/vnd.github+json'
): HeadersInit {
  const headers: Record<string, string> = {
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const trimmedToken = token?.trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }

  return headers;
}

function formatResetTime(resetAt: Date | null): string {
  if (!resetAt) return 'shortly';
  const diffMs = resetAt.getTime() - Date.now();
  if (diffMs <= 0) return 'now';
  const mins = Math.ceil(diffMs / 60000);
  return mins === 1 ? 'in ~1 minute' : `in ~${mins} minutes`;
}

async function handleApiFailure(
  response: Response,
  username: string,
  rateLimit: RateLimitInfo | null
): Promise<never> {
  let apiMessage = '';
  try {
    const body = (await response.json()) as { message?: string };
    apiMessage = body.message ?? '';
  } catch {
    apiMessage = '';
  }

  if (response.status === 404) {
    throw new GitHubApiError(
      `GitHub user "@${username}" could not be found. Verify the handle and try again.`,
      404,
      'NOT_FOUND'
    );
  }

  if (response.status === 401) {
    throw new GitHubApiError(
      'GitHub rejected the Personal Access Token (401 Unauthorized). Clear or update your token to continue.',
      401,
      'UNAUTHORIZED'
    );
  }

  const isRateLimit =
    response.status === 429 ||
    (response.status === 403 &&
      (rateLimit?.remaining === 0 ||
        apiMessage.toLowerCase().includes('rate limit')));

  if (isRateLimit) {
    const resetHint = formatResetTime(rateLimit?.resetAt ?? null);
    throw new GitHubApiError(
      `GitHub API rate limit exhausted. Resets ${resetHint}. Add an optional Personal Access Token for 5,000 requests/hour.`,
      response.status,
      'RATE_LIMIT',
      rateLimit?.resetAt ?? null
    );
  }

  throw new GitHubApiError(
    apiMessage || `GitHub API returned unexpected status ${response.status}.`,
    response.status,
    'UNKNOWN'
  );
}

export function normalizeHomepageUrl(
  raw: string | null | undefined
): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isIgnoredAssetOrSocialUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true;
  }

  const host = parsed.hostname.toLowerCase();
  const fullLower = rawUrl.toLowerCase();

  if (IGNORED_URL_EXTENSIONS.test(parsed.pathname)) {
    return true;
  }

  if (host.startsWith('img.')) {
    return true;
  }

  for (const token of IGNORED_SUBSTRINGS) {
    if (token === 'img.') continue;
    if (host.includes(token) || fullLower.includes(token)) {
      return true;
    }
  }

  return false;
}

function scoreLiveUrl(rawUrl: string, contextAround: string): number {
  if (isIgnoredAssetOrSocialUrl(rawUrl)) {
    return -1;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return -1;
  }

  const host = parsed.hostname.toLowerCase();

  if (host.endsWith('.onrender.com')) return 120;
  if (host.endsWith('.vercel.app')) return 115;
  if (host.endsWith('.netlify.app')) return 110;
  if (host.endsWith('.herokuapp.com')) return 105;
  if (host.endsWith('.github.io')) return 100;
  if (host.endsWith('.pages.dev')) return 95;
  if (
    host.endsWith('.fly.dev') ||
    host.endsWith('.railway.app') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.streamlit.app') ||
    host.endsWith('.hf.space') ||
    (host.endsWith('huggingface.co') &&
      parsed.pathname.toLowerCase().startsWith('/spaces/'))
  ) {
    return 90;
  }

  const hasKeyword =
    /\b(live|demo|deployed|visit|app|preview|website|try|hosted|site)\b/i.test(
      contextAround
    );
  return hasKeyword ? 75 : 40;
}

function cleanLinkLabel(rawLabel: string, fallbackUrl: string): string {
  const stripped = rawLabel
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped && stripped.length >= 2 && stripped.length <= 42) {
    return stripped;
  }

  try {
    return new URL(fallbackUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'Live Link';
  }
}

export function extractAllLiveLinks(
  homepage: string | null | undefined,
  readme: string | null | undefined
): LiveLink[] {
  const candidates = new Map<
    string,
    { link: LiveLink; score: number }
  >();

  const upsert = (
    rawUrl: string,
    label: string,
    source: 'homepage' | 'readme',
    score: number
  ) => {
    const cleanedUrl = rawUrl.replace(/[.,;:!?\]"'`]+$/, '').trim();
    if (!cleanedUrl || score <= 0) return;

    const normalizedKey = cleanedUrl.replace(/\/+$/, '').toLowerCase();
    const existing = candidates.get(normalizedKey);
    if (!existing || score > existing.score) {
      candidates.set(normalizedKey, {
        link: {
          label: cleanLinkLabel(label, cleanedUrl),
          url: cleanedUrl,
          source,
        },
        score,
      });
    }
  };

  const normalizedHome = normalizeHomepageUrl(homepage);
  if (normalizedHome && !isIgnoredAssetOrSocialUrl(normalizedHome)) {
    upsert(normalizedHome, 'Live Deployment', 'homepage', 130);
  }

  if (readme) {
    // 1. Markdown links: [label](https://...)
    const mdLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi;
    for (const match of readme.matchAll(mdLinkRegex)) {
      const label = match[1] ?? '';
      const url = (match[2] ?? '').replace(/[.,;:!?\]"'`]+$/, '');
      if (isIgnoredAssetOrSocialUrl(url)) continue;
      const startIdx = match.index ?? 0;
      const context = `${label} ${readme.slice(Math.max(0, startIdx - 60), Math.min(readme.length, startIdx + match[0].length + 40))}`;
      const score = scoreLiveUrl(url, context) + 5;
      upsert(url, label, 'readme', score);
    }

    // 2. HTML anchors: <a href="https://...">label</a>
    const htmlAnchorRegex =
      /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    for (const match of readme.matchAll(htmlAnchorRegex)) {
      const url = (match[1] ?? '').replace(/[.,;:!?\]"'`]+$/, '');
      const label = match[2] ?? '';
      if (isIgnoredAssetOrSocialUrl(url)) continue;
      const startIdx = match.index ?? 0;
      const context = `${label} ${readme.slice(Math.max(0, startIdx - 60), Math.min(readme.length, startIdx + match[0].length + 40))}`;
      const score = scoreLiveUrl(url, context) + 5;
      upsert(url, label, 'readme', score);
    }

    // 3. Bare URLs: https://...
    const bareUrlRegex = /https?:\/\/[^\s)"'<>`]+/gi;
    for (const match of readme.matchAll(bareUrlRegex)) {
      const url = match[0].replace(/[.,;:!?\]"'`]+$/, '');
      if (isIgnoredAssetOrSocialUrl(url)) continue;
      const startIdx = match.index ?? 0;
      const context = readme.slice(
        Math.max(0, startIdx - 80),
        Math.min(readme.length, startIdx + url.length + 50)
      );
      const score = scoreLiveUrl(url, context);
      upsert(url, '', 'readme', score);
    }
  }

  return Array.from(candidates.values())
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.link);
}

export function extractLiveUrlFromReadme(readme: string): string | null {
  const links = extractAllLiveLinks(null, readme);
  return links[0]?.url ?? null;
}

export function analyzeReadmeQuality(
  readme: string | null | undefined,
  allLiveLinks: LiveLink[]
): ReadmeQualitySignals {
  if (!readme || !readme.trim()) {
    return {
      hasReadme: false,
      hasLiveLink: allLiveLinks.length > 0,
      hasTechStackSection: false,
      hasScreenshots: false,
      hasSetupInstructions: false,
      wordCount: 0,
    };
  }

  const hasTechStackSection =
    /\b(tech\s*stack|built\s+with|technologies|architecture|frameworks|tools\s+used|stack\s*&\s*tools|key\s+technologies)\b/i.test(
      readme
    );

  // Check for markdown images or <img> tags that aren't shields/badges
  const imageMatches = [
    ...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/gi),
    ...readme.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi),
  ];
  const hasRealImage = imageMatches.some((m) => {
    const src = (m[1] ?? '').toLowerCase();
    return (
      src.length > 0 &&
      !src.includes('shields.io') &&
      !src.includes('badge') &&
      !src.includes('komarev.com') &&
      !src.includes('github-readme-stats')
    );
  });
  const hasScreenshots =
    hasRealImage ||
    /\b(screenshot|preview|demo\s+gif|walkthrough)\b/i.test(readme);

  const hasSetupInstructions =
    /\b(installation|getting\s+started|quick\s*start|local\s+setup|setup|how\s+to\s+run|run\s+locally|prerequisites|environment\s+variables|npm\s+install|pnpm\s+install|pip\s+install|docker\s+compose)\b/i.test(
      readme
    );

  const plainForWords = readme
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/[^\s)"'<>]+/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>|[\]()]/g, ' ')
    .trim();

  const wordCount = plainForWords
    ? plainForWords.split(/\s+/).filter((w) => w.length > 1).length
    : 0;

  return {
    hasReadme: true,
    hasLiveLink: allLiveLinks.length > 0,
    hasTechStackSection,
    hasScreenshots,
    hasSetupInstructions,
    wordCount,
  };
}

function cleanMarkdownInline(text: string): string {
  return text
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/(\*\*|__|\*|_|~~)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractDescriptionFromReadme(readme: string): string | null {
  const stripped = readme
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '');

  const lines = stripped.split(/\r?\n/);
  const candidateParagraphs: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length > 0) {
      candidateParagraphs.push(buffer.join(' '));
      buffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flush();
      continue;
    }

    if (
      /^#{1,6}\s/.test(line) ||
      /^>/.test(line) ||
      /^[-*_]{3,}$/.test(line) ||
      /^\|.*\|$/.test(line) ||
      /^\[?!\[/.test(line) ||
      /^<(?:div|p|a|img|br|hr|h[1-6]|table|tr|td|th|center|section|details|summary)\b/i.test(
        line
      ) ||
      /^<\/[a-z0-9]+>$/i.test(line)
    ) {
      flush();
      continue;
    }

    const cleaned = cleanMarkdownInline(line);
    if (!cleaned || /^[-*•]\s*$/.test(cleaned)) {
      continue;
    }

    buffer.push(cleaned);
  }
  flush();

  for (const paragraph of candidateParagraphs) {
    const normalized = paragraph.replace(/\s+/g, ' ').trim();
    if (normalized.length < 25) continue;

    const sentences = normalized
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    let snippet = sentences[0] ?? normalized;
    if (snippet.length < 40 && sentences.length > 1) {
      snippet = `${snippet} ${sentences[1]}`.trim();
    }

    if (snippet.length < 25) continue;

    if (snippet.length <= 180) {
      return snippet;
    }

    const sliced = snippet.slice(0, 177);
    const lastSpace = sliced.lastIndexOf(' ');
    return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}...`;
  }

  return null;
}

interface EnrichResult {
  repo: Repo;
  rateLimit: RateLimitInfo | null;
}

function buildEnrichedRepo(
  repo: Repo,
  readmeText: string | null
): Repo {
  const existingHomepage = normalizeHomepageUrl(repo.homepage);
  const existingDescription = repo.description?.trim() || null;

  const allLiveLinks = extractAllLiveLinks(existingHomepage, readmeText);
  const primaryLiveUrl = allLiveLinks[0]?.url ?? existingHomepage ?? null;
  const readmeDescription =
    !existingDescription && readmeText
      ? extractDescriptionFromReadme(readmeText)
      : null;

  const effectiveHomepage = primaryLiveUrl;
  const effectiveDescription = existingDescription ?? readmeDescription;
  const readmeQuality = analyzeReadmeQuality(readmeText, allLiveLinks);

  return {
    ...repo,
    readmeText,
    primaryLiveUrl,
    allLiveLinks,
    readmeQuality,
    effectiveHomepage,
    effectiveDescription,
    demoSource: existingHomepage
      ? 'homepage'
      : primaryLiveUrl
        ? 'readme'
        : null,
    descriptionSource: existingDescription
      ? 'github'
      : readmeDescription
        ? 'readme'
        : null,
  };
}

async function fetchReadmeAndEnrich(
  owner: string,
  repo: Repo,
  token?: string,
  forceRefresh?: boolean
): Promise<EnrichResult> {
  if (!forceRefresh) {
    const cachedReadme = getCachedReadme(owner, repo.name);
    if (cachedReadme) {
      return {
        repo: buildEnrichedRepo(repo, cachedReadme.readmeText),
        rateLimit: null,
      };
    }
  }

  const resolvedToken = resolveGitHubToken(token);
  const readmeEndpoint = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo.name)}/readme`;
  const authenticated = Boolean(resolvedToken);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);

  let readmeText: string | null = null;
  let rateLimit: RateLimitInfo | null = null;
  let shouldCache = false;

  try {
    const res = await fetch(readmeEndpoint, {
      headers: buildHeaders(resolvedToken, 'application/vnd.github.raw+json'),
      cache: forceRefresh ? 'no-store' : 'default',
      signal: controller.signal,
    });
    rateLimit = parseRateLimitHeaders(res.headers, authenticated);
    if (res.ok) {
      readmeText = await res.text();
      shouldCache = true;
    } else if (res.status === 404) {
      readmeText = null;
      shouldCache = true;
    }
  } catch {
    readmeText = null;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (shouldCache) {
    setCachedReadme(owner, repo.name, readmeText);
  }

  return {
    repo: buildEnrichedRepo(repo, readmeText),
    rateLimit,
  };
}

export async function enrichRepoDetails(
  owner: string,
  repo: Repo,
  options?: { token?: string; forceRefresh?: boolean }
): Promise<Repo> {
  const result = await fetchReadmeAndEnrich(
    owner,
    repo,
    options?.token,
    options?.forceRefresh
  );
  patchCachedProfileRepo(owner, result.repo);
  return result.repo;
}

export function extractUsername(rawInput: string): string {
  const trimmed = rawInput.trim().replace(/^@+/, '');
  if (!trimmed) return '';

  const urlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9-]+)(?:\/.*)?$/i
  );
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  return trimmed;
}

export async function fetchGitHubProfile(
  rawUsername: string,
  token?: string,
  options?: { forceRefresh?: boolean }
): Promise<GitHubProfilePayload> {
  const username = extractUsername(rawUsername);
  if (
    !username ||
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/.test(username)
  ) {
    throw new GitHubApiError(
      'Enter a valid GitHub username (alphanumeric characters or single hyphens).',
      400,
      'INVALID_INPUT'
    );
  }

  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh) {
    const cached = getCachedProfile(username);
    if (cached) {
      return cached;
    }
  }

  const resolvedToken = resolveGitHubToken(token);
  const authenticated = Boolean(resolvedToken);
  const headers = buildHeaders(resolvedToken);
  const fetchMode: RequestCache = forceRefresh ? 'no-store' : 'default';

  let userResponse: Response;
  let reposResponse: Response;

  try {
    [userResponse, reposResponse] = await Promise.all([
      fetch(`${GITHUB_API_BASE}/users/${encodeURIComponent(username)}`, {
        headers,
        cache: fetchMode,
      }),
      fetch(
        `${GITHUB_API_BASE}/users/${encodeURIComponent(username)}/repos?per_page=100&type=owner&sort=pushed`,
        { headers, cache: fetchMode }
      ),
    ]);
  } catch {
    throw new GitHubApiError(
      'Network error while reaching api.github.com. Check your internet connection and try again.',
      0,
      'NETWORK'
    );
  }

  let rateLimit =
    parseRateLimitHeaders(reposResponse.headers, authenticated) ??
    parseRateLimitHeaders(userResponse.headers, authenticated);

  if (!userResponse.ok) {
    await handleApiFailure(userResponse, username, rateLimit);
  }

  if (!reposResponse.ok) {
    await handleApiFailure(reposResponse, username, rateLimit);
  }

  const user = (await userResponse.json()) as User;
  const rawRepos = (await reposResponse.json()) as Repo[];

  // Enrich only the top 8 most recently pushed original repositories upfront
  const originalRepos = [...rawRepos]
    .filter((r) => !r.fork)
    .sort(
      (a, b) =>
        new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime()
    )
    .slice(0, INITIAL_README_ENRICH_LIMIT);

  const settled = await Promise.allSettled(
    originalRepos.map((repo) =>
      fetchReadmeAndEnrich(user.login, repo, resolvedToken, forceRefresh)
    )
  );

  const enrichedById = new Map<number, Repo>();
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled') {
      enrichedById.set(outcome.value.repo.id, outcome.value.repo);
      const nextQuota = outcome.value.rateLimit;
      if (
        nextQuota &&
        (!rateLimit || nextQuota.remaining < rateLimit.remaining)
      ) {
        rateLimit = nextQuota;
      }
    }
  }

  const repos: Repo[] = rawRepos.map((repo) => {
    const enriched = enrichedById.get(repo.id);
    if (enriched) return enriched;

    // Re-attach any lazily cached README if available and not forcing refresh
    if (!forceRefresh) {
      const cachedReadme = getCachedReadme(user.login, repo.name);
      if (cachedReadme) {
        return buildEnrichedRepo(repo, cachedReadme.readmeText);
      }
    }

    const homepage = normalizeHomepageUrl(repo.homepage);
    const description = repo.description?.trim() || null;
    const allLiveLinks = extractAllLiveLinks(homepage, null);
    return {
      ...repo,
      primaryLiveUrl: allLiveLinks[0]?.url ?? homepage,
      allLiveLinks,
      effectiveHomepage: allLiveLinks[0]?.url ?? homepage,
      effectiveDescription: description,
      demoSource: homepage ? 'homepage' : null,
      descriptionSource: description ? 'github' : null,
    };
  });

  const languages = computeLanguageStats(repos);
  const payload: GitHubProfilePayload = {
    user,
    repos,
    languages,
    rateLimit,
  };

  setCachedProfile(username, payload);
  if (user.login.toLowerCase() !== username.toLowerCase()) {
    setCachedProfile(user.login, payload);
  }

  return payload;
}
