import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  ExternalLink,
  GitCompareArrows,
  Loader2,
  Trophy,
} from 'lucide-react';
import { getMockGitHubProfile } from '../data/mockProfile';
import { fetchGitHubProfile, GitHubApiError } from '../services/githubApi';
import type {
  AuditReport,
  GitHubProfilePayload,
  RateLimitInfo,
} from '../types/github';
import { analyzeGitHubProfile } from '../utils/auditor';

interface CompareViewProps {
  token: string;
  onRateLimitUpdate: (info: RateLimitInfo) => void;
  onBack: () => void;
}

interface AnalyzedProfile {
  payload: GitHubProfilePayload;
  report: AuditReport;
}

interface CompareMetricRow {
  id: string;
  label: string;
  valueA: number;
  valueB: number;
  displayA: string;
  displayB: string;
  maxScale: number;
}

export function CompareView({
  token,
  onRateLimitUpdate,
  onBack,
}: CompareViewProps) {
  const [leftInput, setLeftInput] = useState('gaearon');
  const [rightInput, setRightInput] = useState('shadcn');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileA, setProfileA] = useState<AnalyzedProfile | null>(null);
  const [profileB, setProfileB] = useState<AnalyzedProfile | null>(null);

  const runComparison = async (e?: FormEvent) => {
    e?.preventDefault();
    const a = leftInput.trim();
    const b = rightInput.trim();
    if (!a || !b) return;

    setIsLoading(true);
    setError(null);

    try {
      const [payloadA, payloadB] = await Promise.all([
        fetchGitHubProfile(a, token),
        fetchGitHubProfile(b, token),
      ]);

      const reportA = analyzeGitHubProfile(payloadA.user, payloadA.repos);
      const reportB = analyzeGitHubProfile(payloadB.user, payloadB.repos);

      setProfileA({ payload: payloadA, report: reportA });
      setProfileB({ payload: payloadB, report: reportB });

      const latestRate = payloadB.rateLimit ?? payloadA.rateLimit;
      if (latestRate) {
        onRateLimitUpdate(latestRate);
      }
    } catch (err) {
      if (err instanceof GitHubApiError) {
        setError(err.message);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to compare GitHub profiles.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadSampleComparison = () => {
    const mock = getMockGitHubProfile();
    const mockReport = analyzeGitHubProfile(mock.user, mock.repos);

    const baselineRepos = mock.repos.slice(0, 4).map((r, idx) => ({
      ...r,
      id: r.id + 5000,
      stargazers_count: idx === 0 ? 4 : 1,
      forks_count: idx === 0 ? 1 : 0,
      homepage: idx === 0 ? r.homepage : null,
      primaryLiveUrl: idx === 0 ? r.primaryLiveUrl : null,
      effectiveHomepage: idx === 0 ? r.effectiveHomepage : null,
      description: idx < 2 ? r.description : null,
      effectiveDescription: idx < 2 ? r.effectiveDescription : null,
      topics: idx === 0 ? r.topics.slice(0, 2) : [],
      pushed_at: new Date(
        Date.now() - (idx === 0 ? 25 : 140) * 86400000
      ).toISOString(),
    }));
    const baselineUser = {
      ...mock.user,
      id: 99110022,
      login: 'alex-rivera-dev',
      name: 'Alex Rivera',
      bio: 'Developer exploring TypeScript and Python web services.',
      followers: 24,
      public_repos: 6,
      html_url: 'https://github.com/alex-rivera-dev',
    };
    const baselinePayload: GitHubProfilePayload = {
      user: baselineUser,
      repos: baselineRepos,
      languages: mock.languages.slice(0, 2),
      rateLimit: null,
      isSample: true,
    };
    const baselineReport = analyzeGitHubProfile(baselineUser, baselineRepos);

    setError(null);
    setLeftInput(mock.user.login);
    setRightInput(baselineUser.login);
    setProfileA({ payload: mock, report: mockReport });
    setProfileB({ payload: baselinePayload, report: baselineReport });
  };

  const metricRows: CompareMetricRow[] =
    profileA && profileB
      ? [
          {
            id: 'readiness',
            label: 'Readiness Score',
            valueA: profileA.report.overallScore,
            valueB: profileB.report.overallScore,
            displayA: `${profileA.report.overallScore} / 100`,
            displayB: `${profileB.report.overallScore} / 100`,
            maxScale: 100,
          },
          {
            id: 'original-repos',
            label: 'Original Repos',
            valueA: profileA.report.metrics.originalRepoCount,
            valueB: profileB.report.metrics.originalRepoCount,
            displayA: `${profileA.report.metrics.originalRepoCount}`,
            displayB: `${profileB.report.metrics.originalRepoCount}`,
            maxScale: Math.max(
              profileA.report.metrics.originalRepoCount,
              profileB.report.metrics.originalRepoCount,
              1
            ),
          },
          {
            id: 'stack-breadth',
            label: 'Languages',
            valueA: profileA.report.metrics.uniqueLanguageCount,
            valueB: profileB.report.metrics.uniqueLanguageCount,
            displayA: `${profileA.report.metrics.uniqueLanguageCount}`,
            displayB: `${profileB.report.metrics.uniqueLanguageCount}`,
            maxScale: Math.max(
              profileA.report.metrics.uniqueLanguageCount,
              profileB.report.metrics.uniqueLanguageCount,
              1
            ),
          },
          {
            id: 'recent-activity',
            label: 'Active Repos (90d)',
            valueA: profileA.report.metrics.activeReposLast90Days,
            valueB: profileB.report.metrics.activeReposLast90Days,
            displayA: `${profileA.report.metrics.activeReposLast90Days}`,
            displayB: `${profileB.report.metrics.activeReposLast90Days}`,
            maxScale: Math.max(
              profileA.report.metrics.activeReposLast90Days,
              profileB.report.metrics.activeReposLast90Days,
              1
            ),
          },
        ]
      : [];

  return (
    <section className="animate-fade-in-up space-y-6">
      <form onSubmit={runComparison} className="surface-card p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161A27] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-[#FAFAFA]">
                Compare Two Profiles
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={loadSampleComparison}
            className="self-start rounded-xl border border-white/[0.08] bg-[#161A27] px-3.5 py-2 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-violet-500/40"
          >
            Compare Sample Profiles
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 items-end gap-4 md:grid-cols-11">
          <div className="md:col-span-4">
            <label className="mb-1.5 block font-mono text-[11px] text-[#71717A]">
              Profile A
            </label>
            <input
              type="text"
              value={leftInput}
              onChange={(e) => setLeftInput(e.target.value)}
              placeholder="e.g. gaearon"
              className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#080A10]/90 px-3.5 font-mono text-sm text-[#FAFAFA] placeholder-[#71717A] outline-none focus:border-violet-500/60"
            />
          </div>

          <div className="flex justify-center md:col-span-1">
            <button
              type="button"
              title="Swap handles"
              onClick={() => {
                setLeftInput(rightInput);
                setRightInput(leftInput);
              }}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#161A27] text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
            >
              <ArrowRightLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="md:col-span-4">
            <label className="mb-1.5 block font-mono text-[11px] text-[#71717A]">
              Profile B
            </label>
            <input
              type="text"
              value={rightInput}
              onChange={(e) => setRightInput(e.target.value)}
              placeholder="e.g. shadcn"
              className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#080A10]/90 px-3.5 font-mono text-sm text-[#FAFAFA] placeholder-[#71717A] outline-none focus:border-violet-500/60"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isLoading || !leftInput.trim() || !rightInput.trim()}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-4 text-sm font-medium text-white shadow-lg shadow-violet-500/20 transition-all hover:brightness-110 disabled:opacity-50"
            >
              {isLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GitCompareArrows className="h-4 w-4" />
              )}
              {isLoading ? 'Loading' : 'Compare'}
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="surface-card flex items-center gap-3 border-rose-500/30 p-6 text-sm text-rose-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {profileA && profileB && !isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {[profileA, profileB].map((data, idx) => (
              <div key={idx} className="surface-card flex items-center justify-between p-6">
                <div className="flex items-center gap-3.5">
                  <img
                    src={data.payload.user.avatar_url}
                    alt={data.payload.user.login}
                    className="h-12 w-12 rounded-xl border border-white/[0.08] object-cover"
                  />
                  <div>
                    <div className="font-display text-base font-semibold text-[#FAFAFA]">
                      {data.payload.user.name || data.payload.user.login}
                    </div>
                    <a
                      href={data.payload.user.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-[#A1A1AA] hover:text-[#FAFAFA]"
                    >
                      @{data.payload.user.login}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-2xl font-bold text-[#FAFAFA]">
                    {data.report.overallScore}
                    <span className="text-xs font-normal text-[#71717A]">
                      /100
                    </span>
                  </div>
                  <div className="text-xs text-[#10B981]">
                    Grade {data.report.grade}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="surface-card space-y-4 p-6 sm:p-8">
            {metricRows.map((row) => {
              const winner =
                row.valueA > row.valueB
                  ? 'A'
                  : row.valueB > row.valueA
                    ? 'B'
                    : 'TIE';
              const pctA = Math.round((row.valueA / row.maxScale) * 100);
              const pctB = Math.round((row.valueB / row.maxScale) * 100);

              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-white/[0.07] bg-[#080A10]/70 p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-[#FAFAFA]">
                      {row.label}
                    </span>
                    {winner !== 'TIE' && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-400">
                        <Trophy className="h-3 w-3" />@
                        {winner === 'A'
                          ? profileA.payload.user.login
                          : profileB.payload.user.login}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex justify-between font-mono text-xs tabular-nums text-[#A1A1AA]">
                        <span>@{profileA.payload.user.login}</span>
                        <span className="text-[#FAFAFA]">{row.displayA}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161A27]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500"
                          style={{ width: `${Math.max(pctA, 3)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-mono text-xs tabular-nums text-[#A1A1AA]">
                        <span>@{profileB.payload.user.login}</span>
                        <span className="text-[#FAFAFA]">{row.displayB}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#161A27]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500"
                          style={{ width: `${Math.max(pctB, 3)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
