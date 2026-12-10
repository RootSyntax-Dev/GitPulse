import { useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  GitCompareArrows,
  KeyRound,
  Link2,
  MapPin,
  RefreshCw,
  X,
} from 'lucide-react';
import type { AuditReport, RateLimitInfo, User } from '../types/github';

interface OverviewBentoProps {
  user: User;
  report: AuditReport;
  isSample?: boolean;
  isLoading: boolean;
  token: string;
  onTokenChange: (value: string) => void;
  rateLimit: RateLimitInfo | null;
  onForceRefresh: () => void;
  onExportScorecard: () => Promise<void>;
  onOpenCompare: () => void;
}

function normalizeBlogUrl(blog: string): string {
  const trimmed = blog.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function OverviewBento({
  user,
  report,
  isSample,
  isLoading,
  token,
  onTokenChange,
  rateLimit,
  onForceRefresh,
  onExportScorecard,
  onOpenCompare,
}: OverviewBentoProps) {
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exported, setExported] = useState(false);

  const isHighScore = report.overallScore >= 75;
  const topLanguages = report.languages.slice(0, 6);
  const hasToken = token.trim().length > 0;
  const ringRadius = 27;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference -
    (Math.max(0, Math.min(100, report.overallScore)) / 100) * ringCircumference;

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await onExportScorecard();
      setExported(true);
      window.setTimeout(() => setExported(false), 2000);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <section
      aria-label="User summary header"
      className="surface-card animate-fade-in-up p-6 sm:p-8"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        {/* Left: User Identity */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <img
            src={user.avatar_url}
            alt={`${user.login} avatar`}
            className="h-16 w-16 shrink-0 rounded-2xl border border-white/[0.08] object-cover"
          />

          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                {user.name || user.login}
              </h1>
              <a
                href={user.html_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono text-xs text-[#A1A1AA] transition-colors duration-200 hover:text-[#FAFAFA]"
              >
                @{user.login}
                <ExternalLink className="h-3 w-3" />
              </a>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-violet-300">
                {report.archetype.badge}
              </span>
              {isSample && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
                  Sample
                </span>
              )}
            </div>

            <p className="max-w-2xl text-[14px] leading-relaxed text-[#A1A1AA]">
              {user.bio || 'No GitHub bio provided.'}
            </p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#71717A]">
              {user.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {user.location}
                </span>
              )}
              {user.blog && (
                <a
                  href={normalizeBlogUrl(user.blog)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#A1A1AA] transition-colors duration-200 hover:text-[#FAFAFA]"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span className="max-w-[220px] truncate">{user.blog}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Right: Color-Accented Stat Pills + Multi-Color Readiness Gauge */}
        <div className="flex flex-wrap items-center gap-4 lg:shrink-0 lg:justify-end">
          <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums sm:flex sm:items-center sm:gap-2.5">
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-cyan-400">
                Repos
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                {report.metrics.originalRepoCount}
              </div>
            </div>
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-amber-400">
                Stars
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                {report.metrics.totalStars.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-emerald-400">
                Active 90d
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                {report.metrics.activeReposLast90Days}
              </div>
            </div>
            <div className="rounded-xl border border-fuchsia-500/20 bg-fuchsia-500/10 px-3 py-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-fuchsia-400">
                Followers
              </div>
              <div className="mt-0.5 text-base font-semibold text-[#FAFAFA]">
                {user.followers.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="hidden h-12 w-px bg-white/[0.08] sm:block" />

          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#080A10]/60 px-3.5 py-2">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 68 68"
                className="h-16 w-16 -rotate-90 drop-shadow-[0_0_10px_rgba(139,92,246,0.35)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient
                    id="readiness-ring-grad"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#06B6D4" />
                    <stop offset="35%" stopColor="#8B5CF6" />
                    <stop offset="70%" stopColor="#EC4899" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="5.5"
                />
                <circle
                  cx="34"
                  cy="34"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#readiness-ring-grad)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 500ms ease-out' }}
                />
              </svg>
              <span className="absolute font-mono text-base font-bold tabular-nums text-[#FAFAFA]">
                {report.overallScore}
              </span>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                Readiness
              </div>
              <div className="mt-0.5 flex items-center gap-2 font-mono tabular-nums">
                <span className="text-xs text-[#71717A]">
                  {report.overallScore}/100
                </span>
                <span
                  className={`rounded-lg border px-2 py-0.5 text-xs font-semibold ${
                    isHighScore
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-violet-500/35 bg-violet-500/15 text-violet-300'
                  }`}
                >
                  {report.grade}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Utility Strip: Vibrant Language Bar + Quiet Actions */}
      <div className="mt-6 flex flex-col gap-4 border-t border-white/[0.08] pt-5 md:flex-row md:items-center md:justify-between">
        {/* Vibrant Language Breakdown */}
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          {topLanguages.length > 0 && (
            <div className="flex h-2 w-40 overflow-hidden rounded-full bg-[#080A10] ring-1 ring-white/[0.08]">
              {topLanguages.map((lang) => (
                <div
                  key={lang.name}
                  title={`${lang.name}: ${lang.percentage}%`}
                  style={{
                    width: `${Math.max(lang.percentage, 3)}%`,
                    backgroundColor: lang.color,
                  }}
                  className="h-full transition-all duration-300"
                />
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            {topLanguages.map((lang) => (
              <span
                key={lang.name}
                style={{
                  backgroundColor: `${lang.color}16`,
                  borderColor: `${lang.color}40`,
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: lang.color,
                    boxShadow: `0 0 8px ${lang.color}99`,
                  }}
                />
                <span className="text-[#FAFAFA]">{lang.name}</span>
                <span className="text-[#A1A1AA]">{lang.percentage}%</span>
              </span>
            ))}
          </div>
        </div>

        {/* Quiet Utility Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLoading}
            onClick={onForceRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161A27]/80 px-3 py-1.5 font-mono text-xs text-[#A1A1AA] transition-all duration-200 ease-out hover:border-cyan-500/40 hover:text-cyan-300 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161A27]/80 px-3 py-1.5 font-mono text-xs text-[#A1A1AA] transition-all duration-200 ease-out hover:border-violet-500/40 hover:text-violet-300 disabled:opacity-50"
          >
            {exported ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                Saved PNG
              </>
            ) : (
              <>
                <Download className="h-3 w-3" />
                {isExporting ? 'Saving...' : 'Export PNG'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161A27]/80 px-3 py-1.5 font-mono text-xs text-[#A1A1AA] transition-all duration-200 ease-out hover:border-fuchsia-500/40 hover:text-fuchsia-300"
          >
            <GitCompareArrows className="h-3 w-3" />
            Compare
          </button>

          <button
            type="button"
            onClick={() => setShowTokenInput((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs transition-all duration-200 ease-out ${
              hasToken
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'border-white/[0.08] bg-[#161A27]/80 text-[#A1A1AA] hover:border-violet-500/40 hover:text-[#FAFAFA]'
            }`}
          >
            <KeyRound className="h-3 w-3" />
            {hasToken ? 'PAT Active' : 'Token'}
          </button>

          {rateLimit && (
            <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
              {rateLimit.remaining}/{rateLimit.limit}
            </span>
          )}
        </div>
      </div>

      {/* Inline PAT Input Popover */}
      {showTokenInput && (
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#080A10]/80 p-3.5 sm:flex-row sm:items-center">
          <span className="text-xs text-[#A1A1AA]">
            Optional GitHub PAT (5,000 req/hr, saved locally in browser):
          </span>
          <input
            type="password"
            value={token}
            onChange={(e) => onTokenChange(e.target.value)}
            placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
            aria-label="Optional GitHub Personal Access Token"
            className="flex-1 rounded-lg border border-white/[0.08] bg-[#10131C] px-3 py-1.5 font-mono text-xs text-[#FAFAFA] placeholder-[#71717A] outline-none focus:border-violet-500/60"
          />
          {hasToken && (
            <button
              type="button"
              onClick={() => onTokenChange('')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#161A27] px-2.5 py-1.5 text-xs text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      )}
    </section>
  );
}
