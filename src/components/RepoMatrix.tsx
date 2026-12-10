import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  GitFork,
  Search,
  Star,
} from 'lucide-react';
import type { LanguageStats, Repo } from '../types/github';
import {
  getEffectiveDescription,
  getEffectiveHomepage,
} from '../utils/auditor';

interface RepoMatrixProps {
  repos: Repo[];
  languages?: LanguageStats[];
  onInspectRepo: (repo: Repo) => void;
}

type RepoFilter = 'original' | 'live_demo' | 'all';

function normalizeExternalUrl(url: string): string {
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatRelativeDate(iso: string): string {
  const diffDays = Math.floor(
    (Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  const months = Math.floor(diffDays / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

export function RepoMatrix({
  repos,
  languages = [],
  onInspectRepo,
}: RepoMatrixProps) {
  const [filter, setFilter] = useState<RepoFilter>('original');
  const [query, setQuery] = useState('');

  const langColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const lang of languages) {
      map.set(lang.name, lang.color);
    }
    return map;
  }, [languages]);

  const filteredRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos
      .filter((repo) => {
        const desc = getEffectiveDescription(repo);
        const demo = getEffectiveHomepage(repo);

        if (filter === 'original' && repo.fork) return false;
        if (filter === 'live_demo' && (repo.fork || !demo)) return false;

        if (!q) return true;
        return (
          repo.name.toLowerCase().includes(q) ||
          (desc ?? '').toLowerCase().includes(q) ||
          (repo.language ?? '').toLowerCase().includes(q) ||
          repo.topics.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort(
        (a, b) =>
          Number(Boolean(getEffectiveHomepage(b))) -
            Number(Boolean(getEffectiveHomepage(a))) ||
          b.stargazers_count - a.stargazers_count ||
          new Date(b.pushed_at).getTime() - new Date(a.pushed_at).getTime()
      );
  }, [repos, filter, query]);

  return (
    <section
      aria-label="Projects and live demos"
      className="animate-fade-in-up space-y-6"
    >
      {/* Clean Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex self-start rounded-xl border border-white/[0.08] bg-[#10131C]/80 p-1 backdrop-blur-xl">
          {(
            [
              ['original', 'Original Repos'],
              ['live_demo', 'With Live Demo'],
              ['all', 'All Repos'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all duration-200 ease-out ${
                filter === key
                  ? 'bg-gradient-to-r from-indigo-500/80 via-violet-500/80 to-cyan-500/80 text-white shadow-sm shadow-violet-500/20'
                  : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter projects..."
              aria-label="Filter projects"
              className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#10131C]/80 pl-8 pr-3 text-xs text-[#FAFAFA] placeholder-[#71717A] outline-none backdrop-blur-xl transition-all duration-200 focus:border-violet-500/60"
            />
          </div>
          <span className="font-mono text-xs tabular-nums text-[#71717A]">
            {filteredRepos.length} shown
          </span>
        </div>
      </div>

      {/* 3-Column Projects Grid */}
      {filteredRepos.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredRepos.map((repo) => {
            const effectiveDesc = getEffectiveDescription(repo);
            const effectiveDemo = getEffectiveHomepage(repo);
            const langColor = repo.language
              ? (langColorMap.get(repo.language) ?? '#818CF8')
              : '#71717A';

            return (
              <article
                key={repo.id}
                className="surface-card-interactive group relative flex flex-col justify-between overflow-hidden p-6"
              >
                {/* Subtle Top Gradient Accent Line on Hover */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-violet-400 to-fuchsia-400 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                />

                <div>
                  {/* Title & Stats */}
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={repo.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="min-w-0 truncate font-display text-base font-semibold tracking-tight text-[#FAFAFA] transition-colors duration-200 hover:text-cyan-300"
                    >
                      {repo.name}
                    </a>

                    <div className="flex shrink-0 items-center gap-2.5 font-mono text-xs tabular-nums text-[#A1A1AA]">
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3 w-3 text-amber-400" />
                        {repo.stargazers_count}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <GitFork className="h-3 w-3 text-cyan-400" />
                        {repo.forks_count}
                      </span>
                    </div>
                  </div>

                  {/* Meta Row */}
                  <div className="mt-2 flex items-center gap-3 font-mono text-[11px] tabular-nums text-[#71717A]">
                    {repo.language && (
                      <span className="inline-flex items-center gap-1.5 text-[#FAFAFA]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor: langColor,
                            boxShadow: `0 0 8px ${langColor}88`,
                          }}
                        />
                        {repo.language}
                      </span>
                    )}
                    <span>{formatRelativeDate(repo.pushed_at)}</span>
                    {repo.fork && (
                      <span className="rounded border border-white/[0.08] bg-[#161A27] px-1.5 py-0.5 text-[10px]">
                        Fork
                      </span>
                    )}
                  </div>

                  {/* Description */}
                  <p className="mt-3 line-clamp-2 text-[14px] leading-relaxed text-[#A1A1AA]">
                    {effectiveDesc || 'No description or README summary found.'}
                  </p>

                  {/* Minimal Topic Pills */}
                  {repo.topics.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {repo.topics.slice(0, 3).map((topic) => (
                        <span
                          key={topic}
                          className="rounded-md border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] text-violet-300"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Primary Actions: Live App + Read README */}
                <div className="mt-6 flex items-center gap-2.5 border-t border-white/[0.07] pt-4">
                  {effectiveDemo && (
                    <a
                      href={normalizeExternalUrl(effectiveDemo)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-2 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition-all duration-200 ease-out hover:brightness-110"
                    >
                      Live App
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onInspectRepo(repo)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161A27]/90 px-3 py-2 text-xs font-medium text-[#FAFAFA] transition-all duration-200 ease-out hover:border-violet-500/40 hover:text-violet-300"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-violet-400" />
                    Read README
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="surface-card p-10 text-center text-sm text-[#A1A1AA]">
          No repositories match the current filter.
        </div>
      )}
    </section>
  );
}
