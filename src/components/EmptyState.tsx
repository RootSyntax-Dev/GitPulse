import { ArrowRight, GitCompareArrows } from 'lucide-react';

interface EmptyStateProps {
  onSelectSample: (username: string) => void;
  onExploreMockProfile: () => void;
  onOpenCompare: () => void;
}

const QUICK_PROFILES = [
  { handle: 'RootSyntax-Dev', label: 'Full-Stack & AI Applications' },
  { handle: 'shadcn', label: 'Design Systems & UI Craft' },
  { handle: 'gaearon', label: 'OSS & Frontend Architecture' },
  { handle: 'torvalds', label: 'Systems & Kernel Engineering' },
];

export function EmptyState({
  onSelectSample,
  onExploreMockProfile,
  onOpenCompare,
}: EmptyStateProps) {
  return (
    <section className="surface-card animate-fade-in-up scroll-mt-24 px-6 pt-24 pb-12 sm:px-12 sm:pt-28">
      <div className="mx-auto max-w-2xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3.5 py-1 font-mono text-[11px] text-violet-300">
          <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" />
          GitHub Portfolio &amp; Constellation Auditor
        </div>

        <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl">
          Understand any{' '}
          <span className="bg-gradient-to-r from-cyan-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
            GitHub profile
          </span>{' '}
          in seconds.
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#A1A1AA]">
          Inspect live deployments extracted from READMEs, explore repository
          clusters, and review a clear recruiter readiness checklist without the
          noise.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onExploreMockProfile}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-violet-500/20 transition-all duration-200 ease-out hover:brightness-110"
          >
            Explore Sample Profile
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenCompare}
            className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#161A27]/80 px-4 py-2.5 text-sm font-medium text-[#FAFAFA] transition-all duration-200 ease-out hover:border-violet-500/40"
          >
            <GitCompareArrows className="h-4 w-4 text-cyan-400" />
            Compare Two Profiles
          </button>
        </div>
      </div>

      <div className="mx-auto mt-10 max-w-3xl border-t border-white/[0.08] pt-8">
        <p className="mb-4 text-center font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
          Quick-Load Live Profiles
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {QUICK_PROFILES.map((item) => (
            <button
              key={item.handle}
              type="button"
              onClick={() => onSelectSample(item.handle)}
              className="surface-card-interactive group flex items-center justify-between gap-3 p-5 text-left"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#161A27] font-mono text-xs font-semibold text-cyan-300 ring-1 ring-white/[0.04] transition-all group-hover:ring-violet-500/40">
                  <span aria-hidden="true">
                    {item.handle.slice(0, 2).toUpperCase()}
                  </span>
                  <img
                    src={`https://github.com/${item.handle}.png?size=64`}
                    alt={`${item.handle} avatar`}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm font-medium text-[#FAFAFA] transition-colors group-hover:text-cyan-300">
                    @{item.handle}
                  </div>
                  <div className="mt-0.5 truncate text-xs text-[#A1A1AA]">
                    {item.label}
                  </div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#71717A] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-violet-400" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
