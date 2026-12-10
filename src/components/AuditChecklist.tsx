import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
} from 'lucide-react';
import type { AuditFinding, AuditReport } from '../types/github';

interface AuditChecklistProps {
  report: AuditReport;
}

const PILLAR_ACCENTS = [
  {
    text: 'text-cyan-400',
    bar: 'bg-gradient-to-r from-cyan-400 to-sky-500',
  },
  {
    text: 'text-emerald-400',
    bar: 'bg-gradient-to-r from-emerald-400 to-teal-500',
  },
  {
    text: 'text-violet-400',
    bar: 'bg-gradient-to-r from-indigo-500 to-violet-500',
  },
  {
    text: 'text-fuchsia-400',
    bar: 'bg-gradient-to-r from-fuchsia-500 to-pink-500',
  },
];

export function AuditChecklist({ report }: AuditChecklistProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const strengths = useMemo(
    () => report.findings.filter((f) => f.status === 'passed'),
    [report.findings]
  );

  const fixes = useMemo(
    () =>
      report.findings
        .filter((f) => f.status !== 'passed')
        .sort((a, b) => b.impactPoints - a.impactPoints),
    [report.findings]
  );

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API may be unavailable
    }
  };

  const copyFixItem = (item: AuditFinding) => {
    const line = `[ ] ${item.title} (+${item.impactPoints} pts) — ${item.advice}`;
    void copyText(line, item.id);
  };

  const copyStrengthItem = (item: AuditFinding) => {
    const line = `[x] ${item.title} — ${item.summary}`;
    void copyText(line, item.id);
  };

  const copyFullChecklist = async () => {
    const fixLines = fixes.map(
      (f) => `- [ ] (+${f.impactPoints} pts) **${f.title}**: ${f.advice}`
    );
    const strengthLines = strengths.map(
      (s) => `- [x] **${s.title}**: ${s.summary}`
    );

    const markdown = [
      `# GitPulse Portfolio Audit (${report.overallScore}/100 • Grade ${report.grade})`,
      `Archetype: ${report.archetype.badge}`,
      '',
      '## Actionable Fixes',
      ...(fixLines.length ? fixLines : ['- [x] No actionable gaps found.']),
      '',
      '## Strengths',
      ...(strengthLines.length ? strengthLines : ['- None recorded yet.']),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      aria-label="Portfolio audit"
      className="animate-fade-in-up space-y-6"
    >
      {/* 4 Colorful Scoring Pillars */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {report.categories.map((cat, idx) => {
          const accent = PILLAR_ACCENTS[idx % PILLAR_ACCENTS.length];
          return (
            <div
              key={cat.id}
              className="surface-card p-6 hover:border-violet-500/35"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold tracking-tight text-[#FAFAFA]">
                  {cat.title}
                </h3>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${accent.text}`}
                >
                  {cat.score}/{cat.maxScore}
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#080A10]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${accent.bar}`}
                  style={{ width: `${cat.percentage}%` }}
                />
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#71717A]">
                {cat.subtitle}
              </p>
            </div>
          );
        })}
      </div>

      {/* Minimalist Strengths & Actionable Fixes */}
      <div className="surface-card p-6 sm:p-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#FAFAFA]">
              Portfolio Audit Checklist
            </h2>
            <p className="mt-1 text-sm text-[#A1A1AA]">
              {report.summary}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void copyFullChecklist()}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#161A27]/90 px-3.5 py-2 text-xs font-medium text-[#FAFAFA] transition-all duration-200 ease-out hover:border-violet-500/40"
          >
            {copiedAll ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied Checklist
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-cyan-400" />
                Copy Markdown
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Strengths */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <span className="font-display text-sm font-semibold text-[#FAFAFA]">
                Strengths
              </span>
              <span className="font-mono text-xs tabular-nums text-[#10B981]">
                {strengths.length} passed
              </span>
            </div>

            {strengths.length > 0 ? (
              <ul className="space-y-3">
                {strengths.map((item) => {
                  const isCopied = copiedId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-emerald-500/15 bg-[#080A10]/65 p-4 transition-all duration-200 hover:border-emerald-500/35"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          <div>
                            <div className="text-sm font-medium text-[#FAFAFA]">
                              {item.title}
                            </div>
                            <p className="mt-1 text-[13px] leading-relaxed text-[#A1A1AA]">
                              {item.summary}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => copyStrengthItem(item)}
                          title="Copy item"
                          className="shrink-0 rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#18181C] hover:text-[#FAFAFA]"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-4 text-sm text-[#71717A]">
                Complete the actionable fixes to unlock verified strengths.
              </p>
            )}
          </div>

          {/* Actionable Fixes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
              <span className="font-display text-sm font-semibold text-[#FAFAFA]">
                Actionable Fixes
              </span>
              <span className="font-mono text-xs tabular-nums text-violet-400">
                {fixes.length} remaining
              </span>
            </div>

            {fixes.length > 0 ? (
              <ul className="space-y-3">
                {fixes.map((item) => {
                  const isCopied = copiedId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-violet-500/15 bg-[#080A10]/65 p-4 transition-all duration-200 hover:border-violet-500/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-[#FAFAFA]">
                                {item.title}
                              </span>
                              {item.impactPoints > 0 && (
                                <span className="font-mono text-[11px] tabular-nums text-[#10B981]">
                                  +{item.impactPoints} pts
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[13px] leading-relaxed text-[#A1A1AA]">
                              {item.advice}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => copyFixItem(item)}
                          title="Copy item"
                          className="shrink-0 rounded-lg p-1.5 text-[#71717A] transition-colors hover:bg-[#18181C] hover:text-[#FAFAFA]"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-4 text-sm text-[#10B981]">
                All portfolio hygiene checks passed.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
