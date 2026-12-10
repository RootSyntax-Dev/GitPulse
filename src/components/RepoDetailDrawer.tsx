import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  GitFork,
  Loader2,
  Star,
  X,
} from 'lucide-react';
import {
  analyzeReadmeQuality,
  enrichRepoDetails,
  extractAllLiveLinks,
  normalizeHomepageUrl,
} from '../services/githubApi';
import type { LanguageStats, Repo } from '../types/github';
import {
  getEffectiveDescription,
  getEffectiveHomepage,
} from '../utils/auditor';

interface RepoDetailDrawerProps {
  repo: Repo | null;
  owner: string;
  languages: LanguageStats[];
  token?: string;
  onRepoEnriched?: (repo: Repo) => void;
  onClose: () => void;
}

function formatExactDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const cleaned = text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');

  const tokenRegex =
    /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*)/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let keyCounter = 0;

  for (const match of cleaned.matchAll(tokenRegex)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      nodes.push(cleaned.slice(lastIndex, index));
    }

    if (match[2] && match[3]) {
      nodes.push(
        <a
          key={`lnk-${keyCounter++}`}
          href={match[3]}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-cyan-400 underline decoration-cyan-500/40 underline-offset-2 hover:text-cyan-300"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      nodes.push(
        <code
          key={`code-${keyCounter++}`}
          className="rounded border border-white/[0.08] bg-[#161A27] px-1.5 py-0.5 font-mono text-[12px] text-cyan-200"
        >
          {match[4]}
        </code>
      );
    } else if (match[5]) {
      nodes.push(
        <strong
          key={`b-${keyCounter++}`}
          className="font-semibold text-[#FAFAFA]"
        >
          {match[5]}
        </strong>
      );
    }

    lastIndex = index + match[0].length;
  }

  if (lastIndex < cleaned.length) {
    nodes.push(cleaned.slice(lastIndex));
  }

  return nodes;
}

interface ParsedBlock {
  type: 'h1' | 'h2' | 'h3' | 'code' | 'list' | 'quote' | 'paragraph';
  content: string;
  items?: string[];
}

function parseCleanReadme(raw: string): ParsedBlock[] {
  const withoutComments = raw.replace(/<!--[\s\S]*?-->/g, '');
  const lines = withoutComments.split(/\r?\n/);

  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = (lines[i] ?? '').trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^(```|~~~)/.test(trimmed)) {
      const fence = trimmed.slice(0, 3);
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    if (
      /^[-*_]{3,}$/.test(trimmed) ||
      /^\[?!\[/.test(trimmed) ||
      /^<(?:div|p|a|img|br|hr|table|tr|td|th|center|section|details|summary|\/[a-z0-9]+)\b[^>]*>$/i.test(
        trimmed
      )
    ) {
      i += 1;
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = hMatch[2].replace(/<[^>]+>/g, '').trim();
      if (text) {
        blocks.push({
          type: level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3',
          content: text,
        });
      }
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        const q = lines[i].trim().replace(/^>\s*/, '');
        if (q && !/^\[?!\[/.test(q)) quoteLines.push(q);
        i += 1;
      }
      if (quoteLines.length > 0) {
        blocks.push({ type: 'quote', content: quoteLines.join(' ') });
      }
      continue;
    }

    if (/^(?:[-*+]\s+|\d+\.\s+)/.test(trimmed)) {
      const items: string[] = [];
      while (
        i < lines.length &&
        /^(?:[-*+]\s+|\d+\.\s+)/.test(lines[i].trim())
      ) {
        const item = lines[i]
          .trim()
          .replace(/^(?:[-*+]\s+|\d+\.\s+)/, '')
          .trim();
        if (item) items.push(item);
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'list', content: '', items });
      }
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|~~~|>|[-*+]\s|\d+\.\s|[-*_]{3,}$|\[?!\[|<\/?(?:div|p|img|table|center|section)\b)/i.test(
        lines[i].trim()
      )
    ) {
      const cleanLine = lines[i].trim().replace(/<[^>]+>/g, ' ').trim();
      if (cleanLine) paraLines.push(cleanLine);
      i += 1;
    }

    const combined = paraLines.join(' ').replace(/\s+/g, ' ').trim();
    if (combined) {
      blocks.push({ type: 'paragraph', content: combined });
    } else if (paraLines.length === 0) {
      i += 1;
    }
  }

  return blocks;
}

export function RepoDetailDrawer({
  repo,
  owner,
  languages,
  token,
  onRepoEnriched,
  onClose,
}: RepoDetailDrawerProps) {
  const [liveRepo, setLiveRepo] = useState<Repo | null>(repo);
  const [isScanningReadme, setIsScanningReadme] = useState(false);

  useEffect(() => {
    setLiveRepo(repo);
    if (!repo) return;

    if (repo.readmeText === undefined) {
      setIsScanningReadme(true);
      void enrichRepoDetails(owner, repo, { token })
        .then((enriched) => {
          setLiveRepo((prev) => (prev?.id === enriched.id ? enriched : prev));
          onRepoEnriched?.(enriched);
        })
        .finally(() => setIsScanningReadme(false));
    } else {
      setIsScanningReadme(false);
    }
  }, [repo, owner, token, onRepoEnriched]);

  useEffect(() => {
    if (!liveRepo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveRepo, onClose]);

  const langColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of languages) map.set(l.name, l.color);
    return map;
  }, [languages]);

  const parsedReadme = useMemo(() => {
    if (!liveRepo?.readmeText) return [];
    return parseCleanReadme(liveRepo.readmeText);
  }, [liveRepo?.readmeText]);

  if (!liveRepo) return null;

  const allLiveLinks =
    liveRepo.allLiveLinks ??
    extractAllLiveLinks(liveRepo.homepage, liveRepo.readmeText);
  const primaryLiveUrl =
    getEffectiveHomepage(liveRepo) ??
    allLiveLinks[0]?.url ??
    normalizeHomepageUrl(liveRepo.homepage);
  const quality =
    liveRepo.readmeQuality ??
    analyzeReadmeQuality(liveRepo.readmeText, allLiveLinks);
  const effectiveDesc = getEffectiveDescription(liveRepo);
  const langColor = liveRepo.language
    ? (langColorMap.get(liveRepo.language) ?? '#818CF8')
    : '#71717A';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${liveRepo.name} README`}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-white/[0.08] bg-[#10131C]/95 backdrop-blur-xl"
      >
        {/* Sticky Notion/Linear Top Bar with Live Demo Pills */}
        <div className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#10131C]/95 px-6 py-4 backdrop-blur-md">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="truncate font-display text-lg font-semibold tracking-tight text-[#FAFAFA]">
                  {liveRepo.name}
                </h3>
                {liveRepo.language && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A1A1AA]">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: langColor }}
                    />
                    {liveRepo.language}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-[#71717A]">
                  <Star className="h-3 w-3" />
                  {liveRepo.stargazers_count.toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-[#71717A]">
                  <GitFork className="h-3 w-3" />
                  {liveRepo.forks_count.toLocaleString()}
                </span>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-[#71717A]">
                {liveRepo.full_name} • Updated {formatExactDate(liveRepo.pushed_at)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <a
                href={liveRepo.html_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#161A27] px-2.5 py-1.5 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-violet-500/40"
              >
                GitHub
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="rounded-lg border border-white/[0.08] bg-[#161A27] p-1.5 text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Clickable Live Demo Pills in Sticky Top Bar */}
          {(allLiveLinks.length > 0 || isScanningReadme) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isScanningReadme && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#A1A1AA]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#818CF8]" />
                  Scanning README...
                </span>
              )}
              {allLiveLinks.map((lnk) => (
                <a
                  key={lnk.url}
                  href={lnk.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-1 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20 transition-all hover:brightness-110"
                >
                  {lnk.label}
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Body Content */}
        <div className="flex-1 space-y-6 p-6 sm:p-8">
          {effectiveDesc && (
            <p className="text-[15px] leading-relaxed text-[#A1A1AA]">
              {effectiveDesc}
            </p>
          )}

          {/* Minimal README Health Checklist */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/[0.08] bg-[#080A10]/70 p-4 sm:grid-cols-4">
            {[
              { label: 'Live Link', ok: Boolean(primaryLiveUrl) },
              { label: 'Tech Stack', ok: quality.hasTechStackSection },
              { label: 'Screenshots', ok: quality.hasScreenshots },
              {
                label: `${quality.wordCount} words`,
                ok: quality.hasSetupInstructions || quality.wordCount >= 100,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center gap-2 font-mono text-xs"
              >
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                    item.ok
                      ? 'bg-[#10B981]/15 text-[#10B981]'
                      : 'bg-[#18181C] text-[#71717A]'
                  }`}
                >
                  <Check className="h-2.5 w-2.5" />
                </span>
                <span
                  className={item.ok ? 'text-[#FAFAFA]' : 'text-[#71717A]'}
                >
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          {/* Notion/Linear Clean README Reader */}
          <div className="border-t border-white/[0.07] pt-6">
            {isScanningReadme ? (
              <div className="flex items-center gap-2 py-8 font-mono text-xs text-[#A1A1AA]">
                <Loader2 className="h-4 w-4 animate-spin text-[#818CF8]" />
                Loading README.md...
              </div>
            ) : parsedReadme.length > 0 ? (
              <div className="space-y-4">
                {parsedReadme.map((block, idx) => {
                  if (block.type === 'h1') {
                    return (
                      <h4
                        key={idx}
                        className="font-display text-2xl font-semibold tracking-tight text-[#FAFAFA]"
                      >
                        {block.content}
                      </h4>
                    );
                  }
                  if (block.type === 'h2') {
                    return (
                      <h5
                        key={idx}
                        className="border-b border-white/[0.07] pt-3 pb-1.5 font-display text-lg font-semibold tracking-tight text-[#FAFAFA]"
                      >
                        {block.content}
                      </h5>
                    );
                  }
                  if (block.type === 'h3') {
                    return (
                      <h6
                        key={idx}
                        className="pt-1 font-display text-base font-medium text-[#FAFAFA]"
                      >
                        {block.content}
                      </h6>
                    );
                  }
                  if (block.type === 'quote') {
                    return (
                      <blockquote
                        key={idx}
                        className="border-l-2 border-violet-500 pl-4 text-[14px] italic leading-relaxed text-[#A1A1AA]"
                      >
                        {renderInlineMarkdown(block.content)}
                      </blockquote>
                    );
                  }
                  if (block.type === 'code') {
                    return (
                      <pre
                        key={idx}
                        className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#080A10] p-4 font-mono text-xs leading-relaxed text-[#A1A1AA]"
                      >
                        <code>{block.content}</code>
                      </pre>
                    );
                  }
                  if (block.type === 'list' && block.items) {
                    return (
                      <ul
                        key={idx}
                        className="list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#A1A1AA]"
                      >
                        {block.items.map((item, j) => (
                          <li key={j}>{renderInlineMarkdown(item)}</li>
                        ))}
                      </ul>
                    );
                  }
                  return (
                    <p
                      key={idx}
                      className="text-[14px] leading-relaxed text-[#A1A1AA] sm:text-[15px]"
                    >
                      {renderInlineMarkdown(block.content)}
                    </p>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[#71717A]">
                No README.md content found in this repository.
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
