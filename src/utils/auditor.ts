import type {
  AuditCategory,
  AuditCheck,
  AuditFinding,
  AuditGrade,
  AuditMetrics,
  AuditRecommendation,
  AuditReport,
  AuditStatus,
  DeveloperArchetype,
  LanguageStats,
  Repo,
  User,
} from '../types/github';

const DAY_MS = 1000 * 60 * 60 * 24;

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#818cf8',
  JavaScript: '#facc15',
  Python: '#38bdf8',
  Rust: '#f97316',
  Go: '#06b6d4',
  Java: '#f59e0b',
  'C++': '#ec4899',
  C: '#94a3b8',
  'C#': '#a855f7',
  Ruby: '#f43f5e',
  Swift: '#fb923c',
  Kotlin: '#c084fc',
  PHP: '#8b5cf6',
  Dart: '#2dd4bf',
  Shell: '#10b981',
  HTML: '#fb7185',
  CSS: '#fb7185',
  SCSS: '#ec4899',
  Vue: '#10b981',
  Svelte: '#ff3e00',
  Jupyter: '#f59e0b',
  'Jupyter Notebook': '#f59e0b',
  Lua: '#38bdf8',
  Elixir: '#d946ef',
  Haskell: '#8b5cf6',
  Zig: '#facc15',
};

const FALLBACK_COLORS = [
  '#06b6d4',
  '#8b5cf6',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#38bdf8',
  '#d946ef',
];

export function computeLanguageStats(repos: Repo[]): LanguageStats[] {
  const originalRepos = repos.filter((repo) => !repo.fork);
  const pool = originalRepos.length > 0 ? originalRepos : repos;

  const counts = new Map<
    string,
    { repoCount: number; stars: number; totalSizeKb: number }
  >();

  let totalLanguageRepos = 0;

  for (const repo of pool) {
    if (!repo.language) continue;
    totalLanguageRepos += 1;
    const prev = counts.get(repo.language) ?? {
      repoCount: 0,
      stars: 0,
      totalSizeKb: 0,
    };
    counts.set(repo.language, {
      repoCount: prev.repoCount + 1,
      stars: prev.stars + repo.stargazers_count,
      totalSizeKb: prev.totalSizeKb + repo.size,
    });
  }

  if (totalLanguageRepos === 0) {
    return [];
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1].repoCount - a[1].repoCount || b[1].stars - a[1].stars)
    .map(([name, data], index) => ({
      name,
      repoCount: data.repoCount,
      percentage: Math.round((data.repoCount / totalLanguageRepos) * 1000) / 10,
      stars: data.stars,
      totalSizeKb: data.totalSizeKb,
      color:
        LANGUAGE_COLORS[name] ??
        FALLBACK_COLORS[index % FALLBACK_COLORS.length],
    }));
}

export function scoreToStatus(percentage: number): AuditStatus {
  if (percentage >= 75) return 'high';
  if (percentage >= 45) return 'warning';
  return 'critical';
}

function scoreToGrade(score: number): { grade: AuditGrade; label: string } {
  if (score >= 90) return { grade: 'S', label: 'Staff-Level Signal' };
  if (score >= 78) return { grade: 'A', label: 'Recruiter Ready' };
  if (score >= 62) return { grade: 'B', label: 'Strong Contender' };
  if (score >= 45) return { grade: 'C', label: 'Needs Polish' };
  return { grade: 'D', label: 'Critical Gaps' };
}

function makeCheck(
  id: string,
  label: string,
  points: number,
  maxPoints: number,
  detail: string
): AuditCheck {
  const ratio = maxPoints > 0 ? (points / maxPoints) * 100 : 0;
  return {
    id,
    label,
    passed: points >= maxPoints * 0.85,
    partial: points > 0 && points < maxPoints * 0.85,
    points: Math.round(points * 10) / 10,
    maxPoints,
    detail,
    status: scoreToStatus(ratio),
  };
}

function finalizeCategory(
  id: string,
  title: string,
  subtitle: string,
  checks: AuditCheck[]
): AuditCategory {
  const rawScore = checks.reduce((acc, check) => acc + check.points, 0);
  const maxScore = checks.reduce((acc, check) => acc + check.maxPoints, 0);
  const score = Math.round(rawScore);
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

  return {
    id,
    title,
    subtitle,
    weight: maxScore,
    score,
    maxScore,
    percentage,
    status: scoreToStatus(percentage),
    checks,
  };
}

export function getEffectiveDescription(repo: Repo): string | null {
  const effective = repo.effectiveDescription?.trim();
  if (effective) return effective;
  const raw = repo.description?.trim();
  return raw || null;
}

export function getEffectiveHomepage(repo: Repo): string | null {
  const primary = repo.primaryLiveUrl?.trim();
  if (primary) return primary;
  const effective = repo.effectiveHomepage?.trim();
  if (effective) return effective;
  const raw = repo.homepage?.trim();
  return raw || null;
}

export function isRichReadme(repo: Repo): boolean {
  const q = repo.readmeQuality;
  if (!q || !q.hasReadme) return false;
  const signals =
    Number(q.hasLiveLink) +
    Number(q.hasTechStackSection) +
    Number(q.hasScreenshots) +
    Number(q.hasSetupInstructions);
  return q.wordCount >= 120 || signals >= 2;
}

function hasClearDescription(repo: Repo): boolean {
  const desc = getEffectiveDescription(repo);
  return Boolean(desc && desc.length >= 12);
}

function hasLiveHomepage(repo: Repo): boolean {
  return Boolean(getEffectiveHomepage(repo));
}

function computeMetrics(
  user: User,
  repos: Repo[],
  languages: LanguageStats[]
): AuditMetrics {
  const now = Date.now();
  const originalRepos = repos.filter((r) => !r.fork);
  const forkedRepos = repos.filter((r) => r.fork);
  const archivedRepos = repos.filter((r) => r.archived);

  const sample = originalRepos.length > 0 ? originalRepos : repos;
  const denom = Math.max(sample.length, 1);

  const totalStars = repos.reduce((sum, r) => sum + r.stargazers_count, 0);
  const totalForks = repos.reduce((sum, r) => sum + r.forks_count, 0);

  const activeReposLast90Days = repos.filter((r) => {
    const pushedMs = new Date(r.pushed_at).getTime();
    return Number.isFinite(pushedMs) && now - pushedMs <= 90 * DAY_MS;
  }).length;

  const activeReposLast180Days = repos.filter((r) => {
    const pushedMs = new Date(r.pushed_at).getTime();
    return Number.isFinite(pushedMs) && now - pushedMs <= 180 * DAY_MS;
  }).length;

  const descCount = sample.filter(hasClearDescription).length;
  const homepageCount = sample.filter(hasLiveHomepage).length;
  const bothHygieneCount = sample.filter(
    (r) => hasClearDescription(r) && hasLiveHomepage(r)
  ).length;
  const richReadmeCount = sample.filter(isRichReadme).length;
  const thinOrMissingReadmeCount = Math.max(0, sample.length - richReadmeCount);
  const topicCount = sample.filter((r) => r.topics && r.topics.length > 0).length;
  const licensedCount = sample.filter((r) => Boolean(r.license)).length;

  const createdMs = new Date(user.created_at).getTime();
  const accountAgeYears = Number.isFinite(createdMs)
    ? Math.max(0, Math.round(((now - createdMs) / (365.25 * DAY_MS)) * 10) / 10)
    : 0;

  const sortedByStars = [...sample].sort(
    (a, b) => b.stargazers_count - a.stargazers_count
  );
  const topRepo = sortedByStars[0] ?? null;

  return {
    originalRepoCount: originalRepos.length,
    forkedRepoCount: forkedRepos.length,
    archivedRepoCount: archivedRepos.length,
    totalStars,
    totalForks,
    activeReposLast90Days,
    activeReposLast180Days,
    uniqueLanguageCount: languages.length,
    documentedRepoRatio: Math.round((bothHygieneCount / denom) * 100),
    descriptionRatio: Math.round((descCount / denom) * 100),
    homepageRatio: Math.round((homepageCount / denom) * 100),
    richReadmeCount,
    thinOrMissingReadmeCount,
    richReadmeRatio: Math.round((richReadmeCount / denom) * 100),
    topicTaggedRatio: Math.round((topicCount / denom) * 100),
    licensedRepoRatio: Math.round((licensedCount / denom) * 100),
    accountAgeYears,
    avgRepoStars:
      originalRepos.length > 0
        ? Math.round((totalStars / originalRepos.length) * 10) / 10
        : 0,
    topRepoName: topRepo ? topRepo.name : null,
    topRepoStars: topRepo ? topRepo.stargazers_count : 0,
  };
}

function classifyArchetype(
  user: User,
  repos: Repo[],
  languages: LanguageStats[],
  metrics: AuditMetrics
): DeveloperArchetype {
  const originalRepos = repos.filter((r) => !r.fork);
  const corpus = [
    user.bio ?? '',
    ...originalRepos.map((r) =>
      [r.name, getEffectiveDescription(r) ?? '', ...(r.topics ?? [])].join(' ')
    ),
  ]
    .join(' ')
    .toLowerCase();

  const langShare = (names: string[]) =>
    languages
      .filter((l) => names.includes(l.name))
      .reduce((acc, l) => acc + l.percentage, 0);

  const frontendShare = langShare([
    'TypeScript',
    'JavaScript',
    'HTML',
    'CSS',
    'SCSS',
    'Vue',
    'Svelte',
  ]);
  const aiDataShare = langShare(['Python', 'Jupyter Notebook', 'Jupyter', 'R']);
  const systemsShare = langShare(['Rust', 'Go', 'C', 'C++', 'Zig', 'Shell']);
  const backendShare = langShare([
    'Python',
    'Go',
    'Rust',
    'Java',
    'C#',
    'Ruby',
    'Elixir',
    'PHP',
  ]);

  const hasAiKeywords =
    /\b(ai|ml|llm|rag|pytorch|tensorflow|scikit|machine-learning|data|nlp|transformers|agent)\b/.test(
      corpus
    );
  const hasFrontendKeywords =
    /\b(react|nextjs|next\.js|tailwind|ui|ux|design-system|frontend|vite|webgl|css)\b/.test(
      corpus
    );
  const hasBackendKeywords =
    /\b(api|backend|postgres|redis|graphql|fastapi|express|docker|kubernetes|microservice|cli)\b/.test(
      corpus
    );
  const hasSystemsKeywords =
    /\b(compiler|kernel|runtime|cli|wasm|kubernetes|terraform|distributed|grpc|ebpf)\b/.test(
      corpus
    );

  const topStacks = languages.slice(0, 3).map((l) => l.name);
  const confidence: DeveloperArchetype['confidence'] =
    originalRepos.length >= 6
      ? 'High'
      : originalRepos.length >= 3
        ? 'Medium'
        : 'Emerging';

  if (
    metrics.totalStars >= 250 ||
    (metrics.forkedRepoCount >= 5 && metrics.totalForks >= 25)
  ) {
    return {
      badge: 'Open-Source Contributor',
      tagline:
        'Builds and maintains community-validated repositories with measurable adoption.',
      focusAreas: topStacks.length ? topStacks : ['Open Source'],
      confidence,
    };
  }

  if ((aiDataShare >= 38 && hasAiKeywords) || (aiDataShare >= 55 && !hasFrontendKeywords)) {
    return {
      badge: 'AI/Data Explorer',
      tagline:
        'Focused on machine learning pipelines, data tooling, and applied AI workflows.',
      focusAreas: topStacks.length ? topStacks : ['Python', 'Data'],
      confidence,
    };
  }

  if (
    frontendShare >= 40 &&
    (backendShare >= 20 || hasBackendKeywords) &&
    languages.length >= 2
  ) {
    return {
      badge: 'Full-Stack Builder',
      tagline:
        'Ships end-to-end products bridging modern web interfaces with backend services.',
      focusAreas: topStacks,
      confidence,
    };
  }

  if (frontendShare >= 55 || (frontendShare >= 35 && hasFrontendKeywords)) {
    return {
      badge: 'Frontend Craftsman',
      tagline:
        'Specializes in interactive web interfaces, component architecture, and UX polish.',
      focusAreas: topStacks.length ? topStacks : ['TypeScript', 'UI'],
      confidence,
    };
  }

  if (systemsShare >= 45 || hasSystemsKeywords) {
    return {
      badge: 'Systems & Cloud Engineer',
      tagline:
        'Architects low-latency tooling, CLIs, infrastructure, and backend primitives.',
      focusAreas: topStacks,
      confidence,
    };
  }

  if (languages.length >= 4) {
    return {
      badge: 'Full-Stack Builder',
      tagline:
        'Versatile polyglot engineer shipping across multiple runtimes and problem domains.',
      focusAreas: topStacks,
      confidence,
    };
  }

  return {
    badge: originalRepos.length > 0 ? 'Product Engineer' : 'Emerging Builder',
    tagline:
      'Growing engineering portfolio building foundational repositories and stack depth.',
    focusAreas: topStacks.length ? topStacks : ['Software Engineering'],
    confidence,
  };
}

function buildAuditFindings(
  user: User,
  repos: Repo[],
  languages: LanguageStats[],
  metrics: AuditMetrics
): AuditFinding[] {
  const originalRepos = repos.filter((r) => !r.fork);
  const sample = originalRepos.length > 0 ? originalRepos : repos;
  const findings: AuditFinding[] = [];

  const missingDescRepos = sample.filter((r) => !hasClearDescription(r));
  const missingDemoRepos = [...sample]
    .filter((r) => !hasLiveHomepage(r))
    .sort((a, b) => b.stargazers_count - a.stargazers_count);
  const untaggedRepos = sample.filter((r) => !r.topics || r.topics.length === 0);

  // 1. Documentation Hygiene: Descriptions
  if (sample.length === 0) {
    findings.push({
      id: 'finding-no-repos',
      category: 'Documentation Hygiene',
      status: 'critical',
      title: 'No public original repositories found',
      summary:
        'Recruiters rely on public authored code to evaluate architecture and code quality.',
      advice:
        'Publish 3–5 original flagship repositories with clear READMEs and problem statements.',
      impactPoints: 18,
    });
  } else if (missingDescRepos.length === 0) {
    findings.push({
      id: 'finding-desc-pass',
      category: 'Documentation Hygiene',
      status: 'passed',
      title: '100% repository description coverage',
      summary: `All ${sample.length} original repositories carry clear one-line context.`,
      advice:
        'Keep pairing concise summaries with visual architecture diagrams in each README.',
      impactPoints: 0,
    });
  } else if (missingDescRepos.length <= 2 && metrics.descriptionRatio >= 75) {
    const names = missingDescRepos.map((r) => r.name).join(', ');
    findings.push({
      id: 'finding-desc-warn',
      category: 'Documentation Hygiene',
      status: 'warning',
      title: `${missingDescRepos.length} original ${missingDescRepos.length === 1 ? 'repository needs' : 'repositories need'} a description`,
      summary: `${metrics.descriptionRatio}% of original projects are documented, leaving minor blind spots.`,
      advice: `Add concise 1-sentence descriptions to: ${names}.`,
      impactPoints: Math.round((1 - metrics.descriptionRatio / 100) * 18),
    });
  } else {
    const preview = missingDescRepos
      .slice(0, 3)
      .map((r) => r.name)
      .join(', ');
    findings.push({
      id: 'finding-desc-crit',
      category: 'Documentation Hygiene',
      status: 'critical',
      title: `${missingDescRepos.length} original repositories are missing descriptions`,
      summary: `${missingDescRepos.length} original repositories are missing descriptions—recruiters skip repos without context.`,
      advice: `Prioritize writing clear value-prop descriptions for: ${preview}.`,
      impactPoints: Math.max(3, Math.round((1 - metrics.descriptionRatio / 100) * 18)),
    });
  }

  // 2. Documentation Hygiene: Live Demo / Homepage URLs
  if (sample.length > 0) {
    if (metrics.homepageRatio >= 50) {
      findings.push({
        id: 'finding-demo-pass',
        category: 'Documentation Hygiene',
        status: 'passed',
        title: 'Strong live demo coverage',
        summary: `${metrics.homepageRatio}% of original repositories link directly to deployed apps or docs.`,
        advice:
          'Verify deployed links remain healthy and match pinned portfolio projects.',
        impactPoints: 0,
      });
    } else {
      const topMissing = missingDemoRepos
        .slice(0, 3)
        .map((r) => r.name)
        .join(', ');
      findings.push({
        id: 'finding-demo-warn',
        category: 'Documentation Hygiene',
        status: metrics.homepageRatio === 0 ? 'critical' : 'warning',
        title:
          metrics.homepageRatio === 0
            ? 'Zero repositories link a live deployment'
            : 'Limited live deployment links on flagship work',
        summary: `Only ${metrics.homepageRatio}% of original repos provide a homepage or live demo URL.`,
        advice: topMissing
          ? `Add live deployment links to your top ${Math.min(3, missingDemoRepos.length)} projects (${topMissing}).`
          : 'Add live deployment links to your top 3 projects.',
        impactPoints: Math.max(2, Math.round((1 - metrics.homepageRatio / 60) * 12)),
      });
    }
  }

  // 3. Activity & Recency (90-day pulse)
  if (metrics.activeReposLast90Days >= 3) {
    findings.push({
      id: 'finding-activity-pass',
      category: 'Activity & Recency',
      status: 'passed',
      title: 'High 90-day shipping cadence',
      summary: `${metrics.activeReposLast90Days} repositories received pushes in the last 90 days.`,
      advice:
        'Highlight your most recently active flagship project in your pinned GitHub slots.',
      impactPoints: 0,
    });
  } else if (metrics.activeReposLast90Days >= 1) {
    findings.push({
      id: 'finding-activity-warn',
      category: 'Activity & Recency',
      status: 'warning',
      title: 'Moderate recent repository activity',
      summary: `Only ${metrics.activeReposLast90Days} repo${metrics.activeReposLast90Days === 1 ? '' : 's'} updated in the last 90 days.`,
      advice:
        'Ship incremental updates, test coverage, or docs polish across 2–3 flagship repos this quarter.',
      impactPoints: 6,
    });
  } else {
    findings.push({
      id: 'finding-activity-crit',
      category: 'Activity & Recency',
      status: 'critical',
      title: 'No commits pushed in the last 90 days',
      summary:
        'Zero public repositories were updated in the past 90 days, which weakens recency signals.',
      advice:
        'Push a clean feature, refactor, or documentation update to at least 2 public projects.',
      impactPoints: 14,
    });
  }

  // 4. Tech Stack Diversity
  if (languages.length >= 3) {
    findings.push({
      id: 'finding-stack-pass',
      category: 'Tech Stack Diversity',
      status: 'passed',
      title: 'Balanced multi-language stack constellation',
      summary: `${languages.length} unique primary languages detected (${languages
        .slice(0, 3)
        .map((l) => l.name)
        .join(', ')}).`,
      advice:
        'Keep your top 1–2 anchor languages prominent across pinned repositories.',
      impactPoints: 0,
    });
  } else if (languages.length === 2) {
    findings.push({
      id: 'finding-stack-warn',
      category: 'Tech Stack Diversity',
      status: 'warning',
      title: 'Focused 2-language stack footprint',
      summary: `Repositories span ${languages.map((l) => l.name).join(' and ')}.`,
      advice:
        'Consider adding a companion project showcasing infrastructure, scripting, or a secondary runtime.',
      impactPoints: 4,
    });
  } else {
    findings.push({
      id: 'finding-stack-crit',
      category: 'Tech Stack Diversity',
      status: 'critical',
      title: 'Narrow primary language diversity',
      summary:
        languages.length === 1
          ? `All detected original projects use ${languages[0].name}.`
          : 'No primary programming languages detected across repositories.',
      advice:
        'Build a multi-layer project combining frontend, backend API, or systems tooling.',
      impactPoints: 8,
    });
  }

  // 5. Community & Impact (Stars, Forks, Topics)
  if (metrics.topicTaggedRatio >= 60) {
    findings.push({
      id: 'finding-topics-pass',
      category: 'Community & Impact',
      status: 'passed',
      title: 'Strong repository topic tagging',
      summary: `${metrics.topicTaggedRatio}% of original repos use GitHub topic keywords for searchability.`,
      advice: 'Keep aligning repo topics with target job-description keywords.',
      impactPoints: 0,
    });
  } else {
    findings.push({
      id: 'finding-topics-warn',
      category: 'Community & Impact',
      status: metrics.topicTaggedRatio < 25 ? 'critical' : 'warning',
      title: `${untaggedRepos.length} original repos lack GitHub topic tags`,
      summary: `Only ${metrics.topicTaggedRatio}% of original projects include topic metadata.`,
      advice:
        'Add 3–5 stack topics (e.g., typescript, react, python, docker) to each flagship repo.',
      impactPoints: Math.max(2, Math.round((1 - metrics.topicTaggedRatio / 75) * 8)),
    });
  }

  if (metrics.totalStars >= 25 || metrics.totalForks >= 5) {
    findings.push({
      id: 'finding-impact-pass',
      category: 'Community & Impact',
      status: 'passed',
      title: 'Verified community star & fork traction',
      summary: `${metrics.totalStars.toLocaleString()} stars and ${metrics.totalForks.toLocaleString()} forks across public repositories.`,
      advice:
        'Feature your highest-traction repository first on your resume and GitHub pins.',
      impactPoints: 0,
    });
  } else {
    findings.push({
      id: 'finding-impact-warn',
      category: 'Community & Impact',
      status: metrics.totalStars === 0 ? 'warning' : 'warning',
      title: 'Early-stage community star & fork traction',
      summary: `Currently ${metrics.totalStars} stars and ${metrics.totalForks} forks across fetched repos.`,
      advice:
        'Package your flagship project with screenshots, quickstart commands, and share it with dev communities.',
      impactPoints: 5,
    });
  }

  // 6. Profile Signal (Bio & Portfolio URL)
  const hasBio = Boolean(user.bio && user.bio.trim().length >= 20);
  const hasBlog = Boolean(user.blog && user.blog.trim().length > 0);
  if (hasBio && hasBlog) {
    findings.push({
      id: 'finding-profile-pass',
      category: 'Profile Signal',
      status: 'passed',
      title: 'Complete recruiter profile header',
      summary: 'Bio and external portfolio/website URL are both configured.',
      advice: 'Ensure your linked portfolio highlights the same flagship repos.',
      impactPoints: 0,
    });
  } else {
    const missingParts = [
      !hasBio ? 'a concise engineering bio' : null,
      !hasBlog ? 'a portfolio/LinkedIn link' : null,
    ]
      .filter(Boolean)
      .join(' and ');
    findings.push({
      id: 'finding-profile-warn',
      category: 'Profile Signal',
      status: !hasBio && !hasBlog ? 'critical' : 'warning',
      title: 'Incomplete profile header context',
      summary: `Profile is missing ${missingParts}.`,
      advice: `Add ${missingParts} so recruiters can verify role fit within 10 seconds.`,
      impactPoints: !hasBio && !hasBlog ? 6 : 3,
    });
  }

  // 7. README Depth & Quality Audit (Rich vs. Thin/Missing)
  const scannedRepos = sample.filter((r) => r.readmeQuality !== undefined);
  if (scannedRepos.length > 0) {
    const richRepos = scannedRepos.filter(isRichReadme);
    const thinRepos = scannedRepos.filter((r) => !isRichReadme(r));

    if (thinRepos.length === 0) {
      findings.push({
        id: 'finding-readme-rich-pass',
        category: 'Documentation Hygiene',
        status: 'passed',
        title: `All ${richRepos.length} scanned original repos have rich READMEs`,
        summary: `Strong README structure detected across ${richRepos
          .slice(0, 3)
          .map((r) => r.name)
          .join(', ')}${richRepos.length > 3 ? `, +${richRepos.length - 3} more` : ''}.`,
        advice:
          'Keep pairing live demo links, tech stack sections, and screenshots at the top of each README.',
        impactPoints: 0,
      });
    } else {
      const richPreview = richRepos
        .slice(0, 2)
        .map((r) => r.name)
        .join(', ');
      const thinPreview = thinRepos
        .slice(0, 3)
        .map((r) => r.name)
        .join(', ');
      findings.push({
        id: 'finding-readme-depth',
        category: 'Documentation Hygiene',
        status: richRepos.length === 0 ? 'critical' : 'warning',
        title: `${thinRepos.length} original repo${thinRepos.length === 1 ? ' has a' : 's have'} thin or missing README${thinRepos.length === 1 ? '' : 's'}`,
        summary: richPreview
          ? `Rich READMEs found on ${richPreview}; thin or missing READMEs on ${thinPreview}.`
          : `Thin or missing READMEs detected on: ${thinPreview}.`,
        advice: `Expand ${thinPreview} with a live link, Tech Stack section, screenshots, and local setup steps.`,
        impactPoints: Math.min(6, Math.max(2, thinRepos.length)),
      });
    }
  }

  return findings;
}

export function analyzeGitHubProfile(user: User, repos: Repo[]): AuditReport {
  const languages = computeLanguageStats(repos);
  const metrics = computeMetrics(user, repos, languages);

  // 1. Documentation & READMEs (0–25 pts)
  const descPoints = Math.min(11, (metrics.descriptionRatio / 90) * 11);
  const readmeDepthPoints = Math.min(6, (metrics.richReadmeRatio / 75) * 6);
  const bioLen = user.bio?.trim().length ?? 0;
  const bioPoints = bioLen >= 30 ? 5 : bioLen > 0 ? 2.5 : 0;
  const licensePoints = Math.min(3, (metrics.licensedRepoRatio / 50) * 3);

  const documentationCategory = finalizeCategory(
    'documentation',
    'Documentation & READMEs',
    'Descriptions, rich README depth, bio & licensing',
    [
      makeCheck(
        'repo-descriptions',
        'Repository Descriptions',
        descPoints,
        11,
        `${metrics.descriptionRatio}% of original repos have clear summaries`
      ),
      makeCheck(
        'readme-depth',
        'README Depth & Structure',
        readmeDepthPoints,
        6,
        `${metrics.richReadmeCount} rich vs ${metrics.thinOrMissingReadmeCount} thin/missing READMEs`
      ),
      makeCheck(
        'profile-bio',
        'Profile Bio Signal',
        bioPoints,
        5,
        bioLen >= 30
          ? 'Detailed engineering bio configured'
          : 'Add a 30+ character bio describing stack & focus'
      ),
      makeCheck(
        'licenses',
        'Open Source Licensing',
        licensePoints,
        3,
        `${metrics.licensedRepoRatio}% of original repos declare a license`
      ),
    ]
  );

  // 2. Live Demos & Links (0–25 pts)
  const demoPoints = Math.min(17, (metrics.homepageRatio / 50) * 17);
  const hasBlog = Boolean(user.blog && user.blog.trim().length > 0);
  const blogPoints = hasBlog ? 8 : 0;

  const demosCategory = finalizeCategory(
    'demos',
    'Live Demos & Links',
    'Deployed project homepages & external portfolio URL',
    [
      makeCheck(
        'live-demos',
        'Live Demo / Homepage URLs',
        demoPoints,
        17,
        `${metrics.homepageRatio}% of original repos link a live homepage or demo`
      ),
      makeCheck(
        'portfolio-link',
        'Portfolio / Website Link',
        blogPoints,
        8,
        hasBlog ? `Linked: ${user.blog}` : 'No portfolio or LinkedIn URL set'
      ),
    ]
  );

  // 3. Code Consistency & Recency (0–25 pts)
  const recent90Points = Math.min(16, metrics.activeReposLast90Days * 4);
  const recent180Points = Math.min(5, metrics.activeReposLast180Days * 1);
  const activeRatio =
    repos.length > 0
      ? (repos.length - metrics.archivedRepoCount) / repos.length
      : 0;
  const activeHealthPoints = repos.length > 0 ? Math.min(4, activeRatio * 4) : 0;

  const activityCategory = finalizeCategory(
    'activity',
    'Code Consistency & Recency',
    '90-day commit pulse and maintained repositories',
    [
      makeCheck(
        'pulse-90',
        '90-Day Update Pulse',
        recent90Points,
        16,
        `${metrics.activeReposLast90Days} repo${metrics.activeReposLast90Days === 1 ? '' : 's'} pushed in last 90 days`
      ),
      makeCheck(
        'pulse-180',
        '6-Month Continuity',
        recent180Points,
        5,
        `${metrics.activeReposLast180Days} repo${metrics.activeReposLast180Days === 1 ? '' : 's'} updated in last 180 days`
      ),
      makeCheck(
        'active-ratio',
        'Active Portfolio Health',
        activeHealthPoints,
        4,
        `${repos.length - metrics.archivedRepoCount} active, ${metrics.archivedRepoCount} archived`
      ),
    ]
  );

  // 4. Tech Stack & Community Signal (0–25 pts)
  const langCount = languages.length;
  const diversityPoints =
    langCount >= 4
      ? 8
      : langCount === 3
        ? 7
        : langCount === 2
          ? 5
          : langCount === 1
            ? 2.5
            : 0;

  const starPoints =
    metrics.totalStars >= 150
      ? 7
      : metrics.totalStars >= 40
        ? 6
        : metrics.totalStars >= 10
          ? 4.5
          : metrics.totalStars > 0
            ? 2.5
            : 0;

  const forkPoints =
    metrics.totalForks >= 25
      ? 4
      : metrics.totalForks >= 6
        ? 3
        : metrics.totalForks > 0
          ? 1.5
          : 0;

  const topicPoints = Math.min(6, (metrics.topicTaggedRatio / 75) * 6);

  const communityCategory = finalizeCategory(
    'community',
    'Tech Stack & Community Signal',
    'Stack diversity, stars, forks, and topic discoverability',
    [
      makeCheck(
        'unique-languages',
        'Primary Language Spread',
        diversityPoints,
        8,
        langCount > 0
          ? `${langCount} unique language${langCount === 1 ? '' : 's'} across original repos`
          : 'No primary languages detected'
      ),
      makeCheck(
        'stars',
        'Star Traction',
        starPoints,
        7,
        `${metrics.totalStars.toLocaleString()} total stars earned`
      ),
      makeCheck(
        'forks',
        'Fork Adoption',
        forkPoints,
        4,
        `${metrics.totalForks.toLocaleString()} community forks`
      ),
      makeCheck(
        'topics',
        'Repository Topic Tags',
        topicPoints,
        6,
        `${metrics.topicTaggedRatio}% of original repos carry topic tags`
      ),
    ]
  );

  const categories = [
    documentationCategory,
    demosCategory,
    activityCategory,
    communityCategory,
  ];

  const overallScore = Math.min(
    100,
    Math.max(
      0,
      Math.round(categories.reduce((sum, cat) => sum + cat.score, 0))
    )
  );

  const { grade, label: readinessLabel } = scoreToGrade(overallScore);
  const status = scoreToStatus(overallScore);
  const archetype = classifyArchetype(user, repos, languages, metrics);
  const findings = buildAuditFindings(user, repos, languages, metrics);

  const strengths = findings
    .filter((f) => f.status === 'passed')
    .map((f) => `${f.title}: ${f.summary}`)
    .slice(0, 5);

  const criticalGaps = findings
    .filter((f) => f.status === 'critical')
    .map((f) => `${f.title}: ${f.summary}`)
    .slice(0, 5);

  const recommendations: AuditRecommendation[] = findings
    .filter((f) => f.status !== 'passed')
    .sort((a, b) => b.impactPoints - a.impactPoints)
    .slice(0, 6)
    .map((f) => ({
      id: `rec-${f.id}`,
      title: f.title,
      description: f.advice,
      impactPoints: f.impactPoints,
      priority: f.status === 'critical' ? 'critical' : 'warning',
      category: f.category,
    }));

  const summary =
    overallScore >= 78
      ? `@${user.login} (${archetype.badge}) presents a recruiter-ready portfolio with strong documentation hygiene, recent commits, and clear stack signal.`
      : overallScore >= 60
        ? `@${user.login} (${archetype.badge}) shows solid engineering foundations with targeted opportunities to sharpen live demos and repo metadata.`
        : `@${user.login} (${archetype.badge}) has high-leverage documentation and activity gaps that could hide strong engineering work from recruiters.`;

  return {
    overallScore,
    grade,
    readinessLabel,
    summary,
    status,
    archetype,
    languages,
    categories,
    findings,
    strengths,
    criticalGaps,
    recommendations,
    metrics,
    generatedAt: new Date().toISOString(),
  };
}

export function auditGitHubProfile(
  user: User,
  repos: Repo[],
  _languages?: LanguageStats[]
): AuditReport {
  return analyzeGitHubProfile(user, repos);
}
