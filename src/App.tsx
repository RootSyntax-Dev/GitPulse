import { useCallback, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  FolderGit2,
  KeyRound,
  Orbit,
  RefreshCw,
} from 'lucide-react';
import { AuditChecklist } from './components/AuditChecklist';
import { CompareView } from './components/CompareView';
import { ConstellationMap } from './components/ConstellationMap';
import { DashboardSkeleton } from './components/DashboardSkeleton';
import { EmptyState } from './components/EmptyState';
import { OverviewBento } from './components/OverviewBento';
import { RepoDetailDrawer } from './components/RepoDetailDrawer';
import { RepoMatrix } from './components/RepoMatrix';
import { SearchHero, type AuditMode } from './components/SearchHero';
import { getMockGitHubProfile } from './data/mockProfile';
import { fetchGitHubProfile, GitHubApiError } from './services/githubApi';
import type {
  AuditReport,
  GitHubProfilePayload,
  RateLimitInfo,
  Repo,
} from './types/github';
import { analyzeGitHubProfile } from './utils/auditor';
import { downloadScorecardPng } from './utils/scorecardExporter';

type DashboardTab = 'projects' | 'constellation' | 'audit';

interface ErrorBannerState {
  title: string;
  message: string;
  code: GitHubApiError['code'] | 'UNKNOWN';
  resetAt: Date | null;
  attemptedUsername: string;
}

export function App() {
  const [mode, setMode] = useState<AuditMode>('single');
  const [activeTab, setActiveTab] = useState<DashboardTab>('projects');
  const [usernameInput, setUsernameInput] = useState('');
  const [token, setToken] = useState(() => {
    try {
      return window.localStorage.getItem('github_pat') ?? '';
    } catch {
      return '';
    }
  });
  const [inlineToken, setInlineToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [profile, setProfile] = useState<GitHubProfilePayload | null>(null);
  const [report, setReport] = useState<AuditReport | null>(null);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [error, setError] = useState<ErrorBannerState | null>(null);
  const [inspectedRepo, setInspectedRepo] = useState<Repo | null>(null);
  const requestIdRef = useRef(0);
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const handleExploreSample = useCallback(() => {
    requestIdRef.current += 1;
    const samplePayload = getMockGitHubProfile();
    const auditResult = analyzeGitHubProfile(
      samplePayload.user,
      samplePayload.repos
    );
    setMode('single');
    setIsLoading(false);
    setError(null);
    setInspectedRepo(null);
    setUsernameInput(samplePayload.user.login);
    setProfile(samplePayload);
    setReport(auditResult);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleResetToLanding = useCallback(() => {
    requestIdRef.current += 1;
    setMode('single');
    setActiveTab('projects');
    setIsLoading(false);
    setError(null);
    setInspectedRepo(null);
    setProfile(null);
    setReport(null);
    setUsernameInput('');
  }, []);

  const runAudit = useCallback(
    async (
      usernameOverride?: string,
      tokenOverride?: string,
      forceRefresh = false
    ) => {
      const target = (usernameOverride ?? usernameInput)
        .trim()
        .replace(/^@/, '');
      if (!target) return;

      if (target.toLowerCase() === 'maya-lin-dev') {
        handleExploreSample();
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setUsernameInput(target);

      const activeToken = tokenOverride ?? token;
      setMode('single');
      setIsLoading(true);
      setError(null);
      setInspectedRepo(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const payload = await fetchGitHubProfile(target, activeToken, {
          forceRefresh,
        });
        if (requestIdRef.current !== currentRequestId) return;

        const auditResult = analyzeGitHubProfile(payload.user, payload.repos);
        setProfile(payload);
        setReport(auditResult);
        if (payload.rateLimit) {
          setRateLimit(payload.rateLimit);
        }
      } catch (err) {
        if (requestIdRef.current !== currentRequestId) return;

        if (err instanceof GitHubApiError) {
          setError({
            title:
              err.code === 'NOT_FOUND'
                ? 'GitHub Profile Not Found (404)'
                : err.code === 'RATE_LIMIT'
                  ? 'GitHub API Rate Limit Reached'
                  : err.code === 'UNAUTHORIZED'
                    ? 'Invalid Personal Access Token (401)'
                    : err.code === 'INVALID_INPUT'
                      ? 'Invalid GitHub Username'
                      : 'GitHub Request Failed',
            message: err.message,
            code: err.code,
            resetAt: err.resetAt,
            attemptedUsername: target,
          });
        } else {
          setError({
            title: 'Unexpected Error',
            message:
              err instanceof Error
                ? err.message
                : 'Unable to fetch GitHub profile.',
            code: 'UNKNOWN',
            resetAt: null,
            attemptedUsername: target,
          });
        }
      } finally {
        if (requestIdRef.current === currentRequestId) {
          setIsLoading(false);
        }
      }
    },
    [usernameInput, token, handleExploreSample]
  );

  const updateToken = useCallback((nextToken: string) => {
    setToken(nextToken);
    try {
      const trimmed = nextToken.trim();
      if (trimmed) {
        window.localStorage.setItem('github_pat', trimmed);
      } else {
        window.localStorage.removeItem('github_pat');
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }, []);

  const handleRetryWithInlineToken = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = inlineToken.trim();
    if (!cleaned) return;
    updateToken(cleaned);
    void runAudit(error?.attemptedUsername || usernameInput, cleaned);
  };

  const handleRepoEnriched = useCallback((enrichedRepo: Repo) => {
    const current = profileRef.current;
    if (!current) return;
    const updatedRepos = current.repos.map((r) =>
      r.id === enrichedRepo.id ? enrichedRepo : r
    );
    const updatedReport = analyzeGitHubProfile(current.user, updatedRepos);
    setProfile({
      ...current,
      repos: updatedRepos,
      languages: updatedReport.languages,
    });
    setReport(updatedReport);
    setInspectedRepo((prev) =>
      prev?.id === enrichedRepo.id ? enrichedRepo : prev
    );
  }, []);

  const handleExportScorecard = useCallback(async () => {
    if (!profile || !report) return;
    await downloadScorecardPng(profile.user, report);
  }, [profile, report]);

  const showTokenRecovery =
    error?.code === 'RATE_LIMIT' || error?.code === 'UNAUTHORIZED';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#080A10] text-[#FAFAFA]">
      {/* Soft-Blurred Ambient Colorful Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute -left-32 -top-28 h-[460px] w-[460px] rounded-full bg-[#06B6D4]/[0.11] blur-[140px]" />
        <div className="absolute -right-32 -top-20 h-[500px] w-[500px] rounded-full bg-[#8B5CF6]/[0.12] blur-[150px]" />
        <div className="absolute bottom-[-180px] left-1/2 h-[440px] w-[540px] -translate-x-1/2 rounded-full bg-[#EC4899]/[0.10] blur-[155px]" />
      </div>

      <SearchHero
        usernameInput={usernameInput}
        onUsernameChange={setUsernameInput}
        onSubmit={(override) => void runAudit(override)}
        onExploreSample={handleExploreSample}
        onResetToLanding={handleResetToLanding}
        isLoading={isLoading}
      />

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] max-w-[1120px] flex-col gap-6 px-4 py-8 sm:px-6">
        {/* Friendly Error Banner with Inline Token Recovery */}
        {mode === 'single' && error && (
          <div
            role="alert"
            className="surface-card animate-fade-in-up flex flex-col gap-4 border-rose-500/30 p-6"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
                    {error.title}
                  </h2>
                  <p className="mt-1 text-sm text-[#A1A1AA]">{error.message}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                {error.resetAt && (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#18181C] px-3 py-1.5 text-[#A1A1AA]">
                    <Clock className="h-3.5 w-3.5" />
                    Resets {error.resetAt.toLocaleTimeString()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleExploreSample}
                  className="rounded-xl border border-white/[0.08] bg-[#18181C] px-3 py-1.5 font-medium text-[#FAFAFA] transition-colors hover:border-white/15"
                >
                  Explore Sample
                </button>
              </div>
            </div>

            {showTokenRecovery && (
              <form
                onSubmit={handleRetryWithInlineToken}
                className="flex flex-col gap-2.5 rounded-xl border border-white/[0.07] bg-[#0A0A0C] p-3.5 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                  <KeyRound className="h-4 w-4 shrink-0 text-[#818CF8]" />
                  <span>Paste GitHub PAT:</span>
                </div>
                <input
                  type="password"
                  value={inlineToken}
                  onChange={(e) => setInlineToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  aria-label="Paste optional GitHub Personal Access Token"
                  className="flex-1 rounded-lg border border-white/[0.08] bg-[#10131C] px-3 py-1.5 font-mono text-xs text-[#FAFAFA] placeholder-[#71717A] outline-none focus:border-violet-500/60"
                />
                <button
                  type="submit"
                  disabled={!inlineToken.trim() || isLoading}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-4 py-1.5 text-xs font-medium text-white shadow-lg shadow-violet-500/20 transition-all hover:brightness-110 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Apply &amp; Retry
                </button>
              </form>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {mode === 'single' && isLoading && <DashboardSkeleton />}

        {/* Main Workspace */}
        {mode === 'compare' ? (
          <CompareView
            token={token}
            onRateLimitUpdate={(info) => setRateLimit(info)}
            onBack={() => setMode('single')}
          />
        ) : !isLoading && profile && report ? (
          <main className="flex flex-col gap-6">
            {/* Compact User Summary Header */}
            <OverviewBento
              user={profile.user}
              report={report}
              isSample={profile.isSample}
              isLoading={isLoading}
              token={token}
              onTokenChange={updateToken}
              rateLimit={rateLimit}
              onForceRefresh={() => {
                const target = (
                  usernameInput.trim() ||
                  profile.user.login ||
                  ''
                ).replace(/^@/, '');
                if (
                  profile.isSample &&
                  (!target || target.toLowerCase() === 'maya-lin-dev')
                ) {
                  handleExploreSample();
                  return;
                }
                if (target) {
                  void runAudit(target, undefined, true);
                }
              }}
              onExportScorecard={handleExportScorecard}
              onOpenCompare={() => setMode('compare')}
            />

            {/* Crisp Pill-Style 3-Tab Navigation */}
            <nav
              aria-label="Dashboard sections"
              className="flex items-center justify-between gap-4"
            >
              <div
                role="tablist"
                className="inline-flex flex-wrap rounded-2xl border border-white/[0.08] bg-[#10131C]/80 p-1.5 backdrop-blur-xl"
              >
                {(
                  [
                    {
                      id: 'projects',
                      label: 'Projects & Live Demos',
                      icon: FolderGit2,
                    },
                    {
                      id: 'constellation',
                      label: 'Constellation Map',
                      icon: Orbit,
                    },
                    {
                      id: 'audit',
                      label: 'Portfolio Audit',
                      icon: ClipboardCheck,
                    },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-all duration-200 ease-out sm:text-sm ${
                        active
                          ? 'bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 text-white shadow-lg shadow-violet-500/20'
                          : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* Active Tab Panel */}
            {activeTab === 'projects' && (
              <RepoMatrix
                repos={profile.repos}
                languages={report.languages}
                onInspectRepo={(repo) => setInspectedRepo(repo)}
              />
            )}

            {activeTab === 'constellation' && (
              <ConstellationMap
                user={profile.user}
                repos={profile.repos}
                languages={report.languages}
                selectedRepoId={inspectedRepo?.id ?? null}
                onInspectRepo={(repo) => setInspectedRepo(repo)}
              />
            )}

            {activeTab === 'audit' && <AuditChecklist report={report} />}

            <RepoDetailDrawer
              repo={inspectedRepo}
              owner={profile.user.login}
              languages={report.languages}
              token={token}
              onRepoEnriched={handleRepoEnriched}
              onClose={() => setInspectedRepo(null)}
            />
          </main>
        ) : (
          !isLoading && (
            <EmptyState
              onSelectSample={(handle) => void runAudit(handle)}
              onExploreMockProfile={handleExploreSample}
              onOpenCompare={() => setMode('compare')}
            />
          )
        )}

        {/* Calm Minimalist Footer */}
        <footer className="mt-auto flex flex-col items-center justify-between gap-2 border-t border-white/[0.07] pt-6 text-xs text-[#71717A] sm:flex-row">
          <span>GitPulse — GitHub Constellation &amp; Portfolio Auditor</span>
          <div className="flex items-center gap-4 font-mono text-[11px]">
            <button
              type="button"
              onClick={handleExploreSample}
              className="transition-colors hover:text-[#FAFAFA]"
            >
              Sample Profile
            </button>
            <button
              type="button"
              onClick={() => setMode('compare')}
              className="transition-colors hover:text-[#FAFAFA]"
            >
              Compare Mode
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
