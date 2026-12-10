import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Calendar,
  Minus,
  Orbit,
  Plus,
  RotateCcw,
  Search,
  Star,
  Tags,
  X,
} from 'lucide-react';
import type { LanguageStats, Repo, User } from '../types/github';
import { getEffectiveDescription } from '../utils/auditor';

interface ConstellationMapProps {
  user: User;
  repos: Repo[];
  languages: LanguageStats[];
  selectedRepoId?: number | null;
  onInspectRepo: (repo: Repo) => void;
}

interface ClusterNode {
  name: string;
  x: number;
  y: number;
  color: string;
  accentColor?: string;
  count: number;
}

interface StarNode {
  repo: Repo;
  x: number;
  y: number;
  radius: number;
  color: string;
  accentColor?: string;
  clusterName: string;
  clusterX: number;
  clusterY: number;
  isFlagship: boolean;
  isTopThree: boolean;
  breathDelay: string;
}

interface TooltipState {
  repo: Repo;
  color: string;
  left: number;
  top: number;
}

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

type LabelMode = 'smart' | 'all' | 'off';

const SVG_WIDTH = 920;
const SVG_HEIGHT = 560;
const CENTER_X = SVG_WIDTH / 2;
const CENTER_Y = SVG_HEIGHT / 2;
const AVATAR_RADIUS = 30;
const MIN_ZOOM = 0.65;
const MAX_ZOOM = 2.6;

const EXTRA_LANGUAGE_COLORS: Record<string, { color: string; accent?: string }> = {
  Python: { color: '#38bdf8', accent: '#8b5cf6' },
  TypeScript: { color: '#818cf8' },
  JavaScript: { color: '#facc15' },
  HTML: { color: '#fb7185' },
  CSS: { color: '#fb7185' },
  SCSS: { color: '#ec4899' },
  Go: { color: '#06b6d4' },
  Rust: { color: '#f97316' },
  Java: { color: '#f59e0b' },
  Shell: { color: '#10b981' },
  Other: { color: '#a855f7' },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function boxesOverlap(a: RectBox, b: RectBox): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function formatRelativeDate(iso: string): string {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return 'unknown';
  const diffDays = Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return '1d ago';
  if (diffDays < 30) return `${diffDays}d ago`;
  const months = Math.floor(diffDays / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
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

/**
 * 60fps HTML5 Canvas twinkling starfield backdrop behind the SVG constellation.
 */
function StarfieldBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const stars = Array.from({ length: 95 }, (_, i) => ({
      xNorm: ((i * 73 + 17) % 997) / 997,
      yNorm: ((i * 137 + 53) % 991) / 991,
      r: (i % 3) * 0.45 + 0.5,
      phase: (i * 0.7) % (Math.PI * 2),
      speed: 0.008 + (i % 5) * 0.004,
      tint: i % 6 === 0 ? '#38bdf8' : i % 9 === 0 ? '#6366f1' : '#cbd5e1',
    }));

    let width = 0;
    let height = 0;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    let tick = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      tick += 1;

      for (const s of stars) {
        const twinkle = prefersReducedMotion
          ? 0.4
          : 0.22 + 0.48 * (0.5 + 0.5 * Math.sin(s.phase + tick * s.speed));
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.xNorm * width, s.yNorm * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

export function ConstellationMap({
  user,
  repos,
  languages,
  selectedRepoId = null,
  onInspectRepo,
}: ConstellationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    moved: false,
  });

  const [showOriginalOnly, setShowOriginalOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string>('ALL');
  const [labelMode, setLabelMode] = useState<LabelMode>('smart');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredRepoId, setHoveredRepoId] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const languagePalette = useMemo(() => {
    const map = new Map<string, { color: string; accent?: string }>();
    for (const lang of languages) {
      const override = EXTRA_LANGUAGE_COLORS[lang.name];
      map.set(lang.name, {
        color: override?.color ?? lang.color,
        accent: override?.accent,
      });
    }
    for (const [key, val] of Object.entries(EXTRA_LANGUAGE_COLORS)) {
      if (!map.has(key)) map.set(key, val);
    }
    return map;
  }, [languages]);

  const scopedRepos = useMemo(() => {
    return showOriginalOnly ? repos.filter((r) => !r.fork) : repos;
  }, [repos, showOriginalOnly]);

  const topThreeRepoIds = useMemo(() => {
    const sorted = [...scopedRepos].sort(
      (a, b) =>
        Number(a.fork) - Number(b.fork) ||
        b.stargazers_count - a.stargazers_count ||
        b.size - a.size
    );
    return new Set(sorted.slice(0, 3).map((r) => r.id));
  }, [scopedRepos]);

  const availableLanguages = useMemo(() => {
    const counts = new Map<string, number>();
    for (const repo of scopedRepos) {
      const key = repo.language || 'Other';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({
        name,
        count,
        color: languagePalette.get(name)?.color ?? '#38bdf8',
      }));
  }, [scopedRepos, languagePalette]);

  // Reset language filter if toggled scope no longer contains selected language
  useEffect(() => {
    if (
      languageFilter !== 'ALL' &&
      !availableLanguages.some((l) => l.name === languageFilter)
    ) {
      setLanguageFilter('ALL');
    }
  }, [availableLanguages, languageFilter]);

  // Non-passive wheel listener for smooth zoom without page scroll jump
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom((prev) => clamp(Math.round(prev * factor * 100) / 100, MIN_ZOOM, MAX_ZOOM));
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const { clusterNodes, starNodes } = useMemo(() => {
    const buckets = new Map<string, Repo[]>();
    for (const repo of scopedRepos) {
      const key = repo.language || 'Other';
      const arr = buckets.get(key) ?? [];
      arr.push(repo);
      buckets.set(key, arr);
    }

    const orderedBuckets = Array.from(buckets.entries()).sort(
      (a, b) => b[1].length - a[1].length
    );

    const totalWeight = orderedBuckets.reduce(
      (sum, [, list]) => sum + Math.max(list.length, 2),
      0
    );

    const cNodes: ClusterNode[] = [];
    const sNodes: StarNode[] = [];

    let cursorAngle = -Math.PI / 2;

    orderedBuckets.forEach(([langName, rawList]) => {
      const weight = Math.max(rawList.length, 2);
      const sectorSpan =
        totalWeight > 0 ? (weight / totalWeight) * Math.PI * 2 : Math.PI * 2;
      const midAngle = cursorAngle + sectorSpan / 2;
      cursorAngle += sectorSpan;

      const palette = languagePalette.get(langName) ?? { color: '#38bdf8' };
      const hubX = CENTER_X + Math.cos(midAngle) * 116;
      const hubY = CENTER_Y + Math.sin(midAngle) * 90;

      cNodes.push({
        name: langName,
        x: hubX,
        y: hubY,
        color: palette.color,
        accentColor: palette.accent,
        count: rawList.length,
      });

      const sortedBucket = [...rawList].sort(
        (a, b) =>
          Number(a.fork) - Number(b.fork) ||
          b.stargazers_count - a.stargazers_count ||
          b.size - a.size
      );

      const maxPerRing = Math.max(3, Math.ceil(sortedBucket.length / 2));

      sortedBucket.forEach((repo, idx) => {
        const ring = Math.floor(idx / maxPerRing);
        const indexInRing = idx % maxPerRing;
        const countInRing = Math.min(
          maxPerRing,
          sortedBucket.length - ring * maxPerRing
        );

        const usableSpan = Math.max(0.32, sectorSpan * 0.84);
        const angleOffset =
          countInRing === 1
            ? 0
            : (indexInRing / (countInRing - 1) - 0.5) * usableSpan;
        const jitter = ((repo.id % 11) - 5) * 0.016;
        const angle = midAngle + angleOffset + jitter;

        const baseRadiusX = 196 + ring * 74 + ((repo.id % 5) - 2) * 8;
        const baseRadiusY = 148 + ring * 54 + ((repo.id % 5) - 2) * 6;

        const rx = clamp(
          CENTER_X + Math.cos(angle) * baseRadiusX,
          44,
          SVG_WIDTH - 44
        );
        const ry = clamp(
          CENTER_Y + Math.sin(angle) * baseRadiusY,
          40,
          SVG_HEIGHT - 44
        );

        const starWeight = Math.log2(repo.stargazers_count + 1) * 1.95;
        const sizeWeight = Math.log10(Math.max(repo.size, 10)) * 1.1;
        const radius = clamp(4.4 + starWeight + sizeWeight, 5.2, 17.5);

        sNodes.push({
          repo,
          x: rx,
          y: ry,
          radius,
          color: palette.color,
          accentColor: palette.accent,
          clusterName: langName,
          clusterX: hubX,
          clusterY: hubY,
          isFlagship: !repo.fork && idx === 0,
          isTopThree: topThreeRepoIds.has(repo.id),
          breathDelay: `${((repo.id % 9) * 0.45).toFixed(2)}s`,
        });
      });
    });

    return { clusterNodes: cNodes, starNodes: sNodes };
  }, [scopedRepos, languagePalette, topThreeRepoIds]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFilterActive = normalizedQuery.length > 0 || languageFilter !== 'ALL';

  const matchingNodeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const node of starNodes) {
      const langName = node.repo.language || 'Other';
      const matchesLang =
        languageFilter === 'ALL' || langName === languageFilter;
      const matchesSearch =
        !normalizedQuery ||
        node.repo.name.toLowerCase().includes(normalizedQuery) ||
        (getEffectiveDescription(node.repo) ?? '')
          .toLowerCase()
          .includes(normalizedQuery) ||
        (node.repo.language ?? '').toLowerCase().includes(normalizedQuery) ||
        node.repo.topics.some((t) => t.toLowerCase().includes(normalizedQuery));

      if (matchesLang && matchesSearch) {
        ids.add(node.repo.id);
      }
    }
    return ids;
  }, [starNodes, languageFilter, normalizedQuery]);

  // Collision-aware label visibility so labels never overlap harshly
  const visibleLabelIds = useMemo(() => {
    const visible = new Set<number>();
    if (hoveredRepoId !== null) visible.add(hoveredRepoId);
    if (selectedRepoId !== null) visible.add(selectedRepoId);

    if (labelMode === 'off') {
      return visible;
    }

    const occupied: RectBox[] = [
      // Reserve central avatar & @username badge area
      {
        x1: CENTER_X - 58,
        y1: CENTER_Y - 40,
        x2: CENTER_X + 58,
        y2: CENTER_Y + 56,
      },
      // Reserve language hub label boxes
      ...clusterNodes.map((c) => ({
        x1: c.x - 32,
        y1: c.y + 10,
        x2: c.x + 32,
        y2: c.y + 28,
      })),
    ];

    const prioritized = [...starNodes].sort((a, b) => {
      const aScore =
        (a.repo.id === hoveredRepoId || a.repo.id === selectedRepoId
          ? 1000
          : 0) +
        (isFilterActive && matchingNodeIds.has(a.repo.id) ? 500 : 0) +
        (a.isTopThree ? 200 : 0) +
        (a.isFlagship ? 100 : 0) +
        a.repo.stargazers_count;
      const bScore =
        (b.repo.id === hoveredRepoId || b.repo.id === selectedRepoId
          ? 1000
          : 0) +
        (isFilterActive && matchingNodeIds.has(b.repo.id) ? 500 : 0) +
        (b.isTopThree ? 200 : 0) +
        (b.isFlagship ? 100 : 0) +
        b.repo.stargazers_count;
      return bScore - aScore;
    });

    for (const node of prioritized) {
      const isPinned =
        node.repo.id === hoveredRepoId || node.repo.id === selectedRepoId;
      const isMatched = isFilterActive && matchingNodeIds.has(node.repo.id);

      if (
        labelMode === 'smart' &&
        !isPinned &&
        !isMatched &&
        !node.isTopThree &&
        !node.isFlagship
      ) {
        continue;
      }

      if (isFilterActive && !isMatched && !isPinned) {
        continue;
      }

      const labelText =
        node.repo.name.length > 18
          ? `${node.repo.name.slice(0, 17)}…`
          : node.repo.name;
      const halfW = Math.max(26, labelText.length * 3.1 + 6);
      const yTop = node.y + node.radius + 4;
      const box: RectBox = {
        x1: node.x - halfW,
        y1: yTop,
        x2: node.x + halfW,
        y2: yTop + 14,
      };

      const collides = occupied.some((existing) => boxesOverlap(existing, box));
      if (!collides || isPinned) {
        visible.add(node.repo.id);
        occupied.push(box);
      }
    }

    return visible;
  }, [
    starNodes,
    clusterNodes,
    labelMode,
    hoveredRepoId,
    selectedRepoId,
    isFilterActive,
    matchingNodeIds,
  ]);

  const hoveredNode = useMemo(
    () => starNodes.find((n) => n.repo.id === hoveredRepoId) ?? null,
    [starNodes, hoveredRepoId]
  );

  const updateTooltipPosition = (
    e: ReactMouseEvent<SVGGElement>,
    node: StarNode
  ) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawX = e.clientX - rect.left + 16;
    const rawY = e.clientY - rect.top - 16;
    const clampedX = clamp(rawX, 12, rect.width - 252);
    const clampedY = clamp(rawY, 12, rect.height - 125);
    setTooltip({
      repo: node.repo,
      color: node.color,
      left: clampedX,
      top: clampedY,
    });
  };

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      drag.moved = true;
      setTooltip(null);
    }

    const rect = containerRef.current?.getBoundingClientRect();
    const scaleX = rect ? SVG_WIDTH / Math.max(rect.width, 1) : 1;
    const scaleY = rect ? SVG_HEIGHT / Math.max(rect.height, 1) : 1;

    setPan({
      x: clamp(drag.origPanX + dx * scaleX, -380, 380),
      y: clamp(drag.origPanY + dy * scaleY, -250, 250),
    });
  };

  const endPointerDrag = () => {
    dragStateRef.current.active = false;
    setIsDragging(false);
  };

  const handleNodeClick = (repo: Repo) => {
    if (dragStateRef.current.moved) return;
    onInspectRepo(repo);
  };

  const handleNodeKeyDown = (
    e: ReactKeyboardEvent<SVGGElement>,
    repo: Repo
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onInspectRepo(repo);
    }
  };

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const cycleLabelMode = () => {
    setLabelMode((prev) =>
      prev === 'smart' ? 'all' : prev === 'all' ? 'off' : 'smart'
    );
  };

  const forkCount = repos.filter((r) => r.fork).length;
  const originalCount = repos.length - forkCount;

  return (
    <>
      <section className="surface-card animate-fade-in-up flex flex-col justify-between p-6 sm:p-8">
        {/* Header + Original/All Toggle */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Orbit className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold tracking-tight text-[#FAFAFA]">
                Constellation Map
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              Click any node to read its README and inspect live deployments.
            </p>
          </div>

          {/* Toggle Switch: Show Original Repos Only vs All Repos */}
          <div
            role="group"
            aria-label="Repository visibility mode"
            className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#080A10]/90 p-1"
          >
            <button
              type="button"
              onClick={() => setShowOriginalOnly(true)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-medium tabular-nums transition-all duration-200 ${
                showOriginalOnly
                  ? 'bg-gradient-to-r from-indigo-500/80 via-violet-500/80 to-cyan-500/80 text-white shadow-sm shadow-violet-500/20'
                  : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              Original ({originalCount})
            </button>
            <button
              type="button"
              onClick={() => setShowOriginalOnly(false)}
              className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-medium tabular-nums transition-all duration-200 ${
                !showOriginalOnly
                  ? 'bg-gradient-to-r from-indigo-500/80 via-violet-500/80 to-cyan-500/80 text-white shadow-sm shadow-violet-500/20'
                  : 'text-[#71717A] hover:text-[#A1A1AA]'
              }`}
            >
              All ({repos.length})
            </button>
          </div>
        </div>

        {/* Real-Time Search Bar above Canvas */}
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-white/[0.08] bg-[#080A10]/80 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Highlight repos by name, topic, or description..."
              aria-label="Filter constellation nodes"
              className="w-full rounded-lg border border-white/[0.08] bg-[#10131C] py-1.5 pl-8 pr-8 font-mono text-xs text-[#FAFAFA] placeholder-[#71717A] outline-none focus:border-violet-500/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search filter"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#FAFAFA]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#71717A]">
            <span>
              {isFilterActive
                ? `${matchingNodeIds.size} of ${starNodes.length} matching`
                : `${starNodes.length} nodes`}
            </span>
          </div>
        </div>

        {/* Constellation Viewport */}
        <div
          ref={containerRef}
          className="relative mt-4 overflow-hidden rounded-xl border border-white/[0.08] bg-[#080A10]"
        >
          <StarfieldBackdrop />

          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endPointerDrag}
            onPointerCancel={endPointerDrag}
            onPointerLeave={endPointerDrag}
            className={`relative z-10 h-[370px] w-full touch-none select-none sm:h-[450px] ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            role="img"
            aria-label={`Interactive GitHub constellation for ${user.login}`}
          >
            <defs>
              <clipPath id="center-avatar-clip">
                <circle cx={CENTER_X} cy={CENTER_Y} r={AVATAR_RADIUS - 2} />
              </clipPath>
              <radialGradient id="core-aura" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(6, 182, 212, 0.24)" />
                <stop offset="50%" stopColor="rgba(139, 92, 246, 0.14)" />
                <stop offset="100%" stopColor="rgba(236, 72, 153, 0)" />
              </radialGradient>
              <linearGradient
                id="core-avatar-ring"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#06B6D4" />
                <stop offset="50%" stopColor="#8B5CF6" />
                <stop offset="100%" stopColor="#EC4899" />
              </linearGradient>

              {/* Subtle connecting gradients from central core to each language cluster */}
              {clusterNodes.map((cluster, idx) => (
                <linearGradient
                  key={`core-grad-${cluster.name}`}
                  id={`core-ray-grad-${idx}`}
                  gradientUnits="userSpaceOnUse"
                  x1={CENTER_X}
                  y1={CENTER_Y}
                  x2={cluster.x}
                  y2={cluster.y}
                >
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="100%" stopColor={cluster.color} />
                </linearGradient>
              ))}

              {/* Soft radial glow gradients for top 3 most-starred repositories */}
              {starNodes
                .filter((n) => n.isTopThree)
                .map((n) => (
                  <radialGradient
                    key={`grad-${n.repo.id}`}
                    id={`top-star-glow-${n.repo.id}`}
                    cx="50%"
                    cy="50%"
                    r="50%"
                  >
                    <stop offset="0%" stopColor={n.color} stopOpacity="0.56" />
                    <stop offset="55%" stopColor={n.color} stopOpacity="0.16" />
                    <stop offset="100%" stopColor={n.color} stopOpacity="0" />
                  </radialGradient>
                ))}
            </defs>

            {/* Pan & Zoom Transform Group */}
            <g
              transform={`translate(${CENTER_X + pan.x} ${CENTER_Y + pan.y}) scale(${zoom}) translate(${-CENTER_X} ${-CENTER_Y})`}
              style={{
                transition: isDragging
                  ? 'none'
                  : 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* Astronomical Radar Crosshairs */}
              <line
                x1={CENTER_X - 340}
                y1={CENTER_Y}
                x2={CENTER_X + 340}
                y2={CENTER_Y}
                stroke="rgba(148, 163, 184, 0.05)"
                strokeDasharray="2 6"
              />
              <line
                x1={CENTER_X}
                y1={CENTER_Y - 260}
                x2={CENTER_X}
                y2={CENTER_Y + 260}
                stroke="rgba(148, 163, 184, 0.05)"
                strokeDasharray="2 6"
              />

              {/* Dashed Concentric Orbital Radar Rings */}
              {[92, 160, 228, 296].map((r, idx) => (
                <circle
                  key={`radar-ring-${r}`}
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r={r}
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.08)"
                  strokeWidth={1}
                  strokeDasharray={idx % 2 === 0 ? '4 6' : '2 8'}
                />
              ))}

              {/* Center Core Ambient Aura */}
              <circle cx={CENTER_X} cy={CENTER_Y} r={115} fill="url(#core-aura)" />

              {/* Core -> Language Hub Gradient Rays */}
              {clusterNodes.map((cluster, idx) => {
                const isClusterMatched =
                  isFilterActive &&
                  starNodes.some(
                    (n) =>
                      n.clusterName === cluster.name &&
                      matchingNodeIds.has(n.repo.id)
                  );
                const isClusterHighlighted =
                  hoveredNode?.clusterName === cluster.name || isClusterMatched;

                return (
                  <line
                    key={`core-ray-${cluster.name}`}
                    x1={CENTER_X}
                    y1={CENTER_Y}
                    x2={cluster.x}
                    y2={cluster.y}
                    stroke={`url(#core-ray-grad-${idx})`}
                    strokeWidth={isClusterHighlighted ? 2.1 : 1.25}
                    strokeOpacity={
                      hoveredNode
                        ? hoveredNode.clusterName === cluster.name
                          ? 0.95
                          : 0.16
                        : isFilterActive
                          ? isClusterMatched
                            ? 0.88
                            : 0.12
                          : 0.48
                    }
                    style={{ transition: 'stroke-opacity 180ms ease' }}
                  />
                );
              })}

              {/* Language Hub -> Repo Constellation Lines */}
              {starNodes.map((node) => {
                const isHovered = hoveredRepoId === node.repo.id;
                const isSelected = selectedRepoId === node.repo.id;
                const isMatched = matchingNodeIds.has(node.repo.id);

                let lineOpacity = node.repo.fork ? 0.16 : 0.42;
                let strokeWidth = 1.1;

                if (hoveredNode) {
                  lineOpacity = isHovered ? 0.98 : 0.1;
                  strokeWidth = isHovered ? 2.2 : 0.9;
                } else if (isFilterActive) {
                  lineOpacity = isMatched ? 0.88 : 0.08;
                  strokeWidth = isMatched ? 1.6 : 0.85;
                } else if (isSelected) {
                  lineOpacity = 0.95;
                  strokeWidth = 2;
                }

                return (
                  <line
                    key={`repo-ray-${node.repo.id}`}
                    x1={node.clusterX}
                    y1={node.clusterY}
                    x2={node.x}
                    y2={node.y}
                    stroke={node.color}
                    strokeWidth={strokeWidth}
                    strokeOpacity={lineOpacity}
                    strokeDasharray={node.repo.fork ? '3 3' : undefined}
                    style={{ transition: 'stroke-opacity 180ms ease' }}
                  />
                );
              })}

              {/* Language Cluster Hubs */}
              {clusterNodes.map((cluster) => {
                const dimmed =
                  isFilterActive &&
                  !starNodes.some(
                    (n) =>
                      n.clusterName === cluster.name &&
                      matchingNodeIds.has(n.repo.id)
                  );

                return (
                  <g
                    key={`cluster-hub-${cluster.name}`}
                    opacity={dimmed ? 0.18 : 0.95}
                    style={{ transition: 'opacity 180ms ease' }}
                  >
                    <circle
                      cx={cluster.x}
                      cy={cluster.y}
                      r={10.5}
                      fill="#091020"
                      stroke={cluster.color}
                      strokeWidth={1.6}
                    />
                    {cluster.accentColor && (
                      <circle
                        cx={cluster.x}
                        cy={cluster.y}
                        r={13.5}
                        fill="none"
                        stroke={cluster.accentColor}
                        strokeWidth={0.9}
                        strokeOpacity={0.65}
                      />
                    )}
                    <text
                      x={cluster.x}
                      y={cluster.y + 22}
                      textAnchor="middle"
                      fill={cluster.color}
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                      style={{
                        paintOrder: 'stroke',
                        stroke: '#04070f',
                        strokeWidth: 3,
                      }}
                    >
                      {cluster.name}
                    </text>
                  </g>
                );
              })}

              {/* Orbiting Repository Star Nodes */}
              {starNodes.map((node) => {
                const isHovered = hoveredRepoId === node.repo.id;
                const isSelected = selectedRepoId === node.repo.id;
                const isMatched = matchingNodeIds.has(node.repo.id);

                let nodeOpacity = node.repo.fork ? 0.36 : 0.94;
                if (isFilterActive && !isMatched) {
                  nodeOpacity = 0.12;
                }
                if (isHovered || isSelected) {
                  nodeOpacity = 1;
                }

                const showLabel = visibleLabelIds.has(node.repo.id);

                return (
                  <g
                    key={node.repo.id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect repository ${node.repo.name}`}
                    opacity={nodeOpacity}
                    onMouseEnter={(e) => {
                      setHoveredRepoId(node.repo.id);
                      updateTooltipPosition(e, node);
                    }}
                    onMouseMove={(e) => updateTooltipPosition(e, node)}
                    onMouseLeave={() => {
                      setHoveredRepoId(null);
                      setTooltip(null);
                    }}
                    onClick={() => handleNodeClick(node.repo)}
                    onKeyDown={(e) => handleNodeKeyDown(e, node.repo)}
                    className="cursor-pointer outline-none"
                    style={{ transition: 'opacity 180ms ease' }}
                  >
                    {/* Animated breathing star group */}
                    <g
                      className={
                        !node.repo.fork && !isHovered
                          ? 'animate-star-breath'
                          : undefined
                      }
                      style={{ animationDelay: node.breathDelay }}
                    >
                      {/* Soft colorful outer halo glow behind every star node */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.radius * 2.15}
                        fill={node.color}
                        fillOpacity={node.repo.fork ? 0.08 : 0.2}
                        pointerEvents="none"
                      />

                      {/* Extra-wide radial glow behind top 3 most-starred repositories */}
                      {node.isTopThree && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={node.radius * 3.6}
                          fill={`url(#top-star-glow-${node.repo.id})`}
                          pointerEvents="none"
                        />
                      )}

                      {/* Selection / Highlight Halo */}
                      {(isHovered ||
                        isSelected ||
                        (isFilterActive && isMatched)) && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={node.radius + 6.5}
                          fill="none"
                          stroke={node.color}
                          strokeWidth={1.3}
                          strokeOpacity={0.78}
                        />
                      )}

                      {/* Dual-tone accent ring (e.g. Python Emerald + Cyan) */}
                      {node.accentColor && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={node.radius + 2.5}
                          fill="none"
                          stroke={node.accentColor}
                          strokeWidth={1.3}
                          strokeOpacity={0.85}
                        />
                      )}

                      {/* Fork dashed indicator ring */}
                      {node.repo.fork && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={node.radius + 3}
                          fill="none"
                          stroke="#94a3b8"
                          strokeWidth={0.9}
                          strokeDasharray="2.5 2.5"
                          strokeOpacity={0.7}
                        />
                      )}

                      {/* Primary Star Body */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={node.radius}
                        fill={node.color}
                        stroke="#04070f"
                        strokeWidth={1.5}
                        style={
                          isHovered || isSelected || !node.repo.fork
                            ? {
                                filter: `drop-shadow(0 0 ${isHovered ? 12 : 6}px ${node.color})`,
                              }
                            : undefined
                        }
                      />

                      {/* Crisp bright inner core */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={Math.max(1.8, node.radius * 0.34)}
                        fill="#f8fafc"
                        fillOpacity={node.repo.fork ? 0.55 : 0.9}
                      />
                    </g>

                    {showLabel && (
                      <text
                        x={node.x}
                        y={node.y + node.radius + 12}
                        textAnchor="middle"
                        fill={
                          isHovered || isSelected
                            ? '#f8fafc'
                            : node.repo.fork
                              ? '#64748b'
                              : '#cbd5e1'
                        }
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                        style={{
                          paintOrder: 'stroke',
                          stroke: '#04070f',
                          strokeWidth: 3.2,
                          strokeLinejoin: 'round',
                        }}
                      >
                        {node.repo.name.length > 18
                          ? `${node.repo.name.slice(0, 17)}…`
                          : node.repo.name}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Central User Avatar Core */}
              <g>
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r={AVATAR_RADIUS + 5}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={1.2}
                  strokeOpacity={0.45}
                  strokeDasharray="4 4"
                />
                <circle
                  cx={CENTER_X}
                  cy={CENTER_Y}
                  r={AVATAR_RADIUS}
                  fill="#0f172a"
                  stroke="url(#core-avatar-ring)"
                  strokeWidth={2}
                  style={{
                    filter: 'drop-shadow(0 0 14px rgba(139, 92, 246, 0.5))',
                  }}
                />
                <image
                  href={user.avatar_url}
                  x={CENTER_X - (AVATAR_RADIUS - 2)}
                  y={CENTER_Y - (AVATAR_RADIUS - 2)}
                  width={(AVATAR_RADIUS - 2) * 2}
                  height={(AVATAR_RADIUS - 2) * 2}
                  clipPath="url(#center-avatar-clip)"
                  preserveAspectRatio="xMidYMid slice"
                />
                <rect
                  x={CENTER_X - 46}
                  y={CENTER_Y + AVATAR_RADIUS + 6}
                  width={92}
                  height={16}
                  rx={8}
                  fill="rgba(5, 8, 16, 0.88)"
                  stroke="rgba(56, 189, 248, 0.35)"
                  strokeWidth={0.8}
                />
                <text
                  x={CENTER_X}
                  y={CENTER_Y + AVATAR_RADIUS + 17}
                  textAnchor="middle"
                  fill="#e0f2fe"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  @{user.login.slice(0, 12)}
                </text>
              </g>
            </g>
          </svg>

          {/* Empty state overlay */}
          {starNodes.length === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center text-xs text-slate-400">
              No repositories available under the current visibility toggle.
            </div>
          )}

          {/* Floating Minimal Control Dock (Bottom-Right) */}
          <div
            role="toolbar"
            aria-label="Constellation navigation controls"
            className="absolute bottom-3 right-3 z-30 flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#10131C]/90 p-1.5 backdrop-blur-xl"
          >
            <span className="px-2 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z + 0.25) * 100) / 100, MIN_ZOOM, MAX_ZOOM))
              }
              title="Zoom In (+)"
              aria-label="Zoom In"
              className="rounded-lg border border-white/[0.08] bg-[#161A27] p-1.5 text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => clamp(Math.round((z - 0.25) * 100) / 100, MIN_ZOOM, MAX_ZOOM))
              }
              title="Zoom Out (-)"
              aria-label="Zoom Out"
              className="rounded-lg border border-white/[0.08] bg-[#161A27] p-1.5 text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              title="Reset View"
              aria-label="Reset View"
              className="rounded-lg border border-white/[0.08] bg-[#161A27] p-1.5 text-[#A1A1AA] transition-colors hover:border-violet-500/40 hover:text-[#FAFAFA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <div className="mx-0.5 h-4 w-px bg-white/[0.08]" />
            <button
              type="button"
              onClick={cycleLabelMode}
              title={`Toggle Labels (Current: ${labelMode})`}
              aria-label="Toggle Labels"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                labelMode !== 'off'
                  ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                  : 'border-white/[0.08] bg-[#161A27] text-[#71717A] hover:text-[#FAFAFA]'
              }`}
            >
              <Tags className="h-3.5 w-3.5" />
              <span className="capitalize">{labelMode}</span>
            </button>
          </div>

          {/* Floating Minimal Tooltip */}
          {tooltip && (
            <div
              role="status"
              style={{
                left: `${tooltip.left}px`,
                top: `${tooltip.top}px`,
              }}
              className="pointer-events-none absolute z-30 w-60 rounded-xl border border-violet-500/30 bg-[#10131C]/95 p-3.5 shadow-2xl backdrop-blur-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-semibold text-[#FAFAFA]">
                  {tooltip.repo.name}
                </span>
                {tooltip.repo.fork && (
                  <span className="shrink-0 rounded border border-white/[0.08] bg-[#18181C] px-1.5 py-0.5 font-mono text-[9px] text-[#71717A]">
                    FORK
                  </span>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[#A1A1AA]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: tooltip.color }}
                  />
                  {tooltip.repo.language || 'Other'}
                </span>
                <span className="inline-flex items-center gap-1 text-[#FAFAFA]">
                  <Star className="h-3 w-3 text-[#71717A]" />
                  {tooltip.repo.stargazers_count.toLocaleString()}
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[#71717A]">
                <Calendar className="h-3 w-3" />
                Updated {formatRelativeDate(tooltip.repo.pushed_at)} (
                {formatExactDate(tooltip.repo.pushed_at)})
              </div>

              <div className="mt-1.5 font-mono text-[10px] text-[#818CF8]">
                Click to read README →
              </div>
            </div>
          )}
        </div>

        {/* Clickable Language Legend Bar at Bottom of Map */}
        <div className="mt-4 flex flex-col gap-2.5 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLanguageFilter('ALL')}
              className={`rounded-full border px-2.5 py-1 font-mono text-[11px] transition-all duration-200 ${
                languageFilter === 'ALL'
                  ? 'border-violet-500/45 bg-violet-500/15 text-violet-300'
                  : 'border-white/[0.08] bg-[#080A10]/80 text-[#71717A] hover:border-violet-500/35 hover:text-[#FAFAFA]'
              }`}
            >
              All
            </button>
            {availableLanguages.map((lang) => {
              const active = languageFilter === lang.name;
              return (
                <button
                  key={lang.name}
                  type="button"
                  onClick={() => setLanguageFilter(active ? 'ALL' : lang.name)}
                  style={
                    active
                      ? {
                          borderColor: `${lang.color}66`,
                          backgroundColor: `${lang.color}1F`,
                        }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-all duration-200 ${
                    active
                      ? 'text-[#FAFAFA]'
                      : 'border-white/[0.08] bg-[#080A10]/80 text-[#71717A] hover:border-violet-500/35 hover:text-[#FAFAFA]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: lang.color,
                      boxShadow: `0 0 8px ${lang.color}99`,
                    }}
                  />
                  <span>{lang.name}</span>
                  <span className="text-[#A1A1AA]">{lang.count}</span>
                </button>
              );
            })}
          </div>

          <span className="font-mono text-[11px] text-[#71717A]">
            Scroll to zoom • Drag to pan
          </span>
        </div>
      </section>
    </>
  );
}
