import type { GitHubProfilePayload, Repo, User } from '../types/github';
import {
  analyzeReadmeQuality,
  extractAllLiveLinks,
  extractDescriptionFromReadme,
} from '../services/githubApi';
import { computeLanguageStats } from '../utils/auditor';

const SAMPLE_READMES: Record<string, string> = {
  'pulseboard-telemetry': `# PulseBoard Telemetry

Real-time WebSocket observability dashboard for distributed Node.js and Go worker fleets with sub-50ms chart streaming.

[Live App](https://pulseboard.mayalin.dev) • [Docs](https://docs.pulseboard.mayalin.dev)

![PulseBoard Dashboard Screenshot](https://pulseboard.mayalin.dev/preview-banner.webp)

## Tech Stack
- TypeScript, React 19, Tailwind CSS
- WebSockets, Go Worker Telemetry Agents, Redis Streams

## Getting Started
\`\`\`bash
npm install
npm run dev
\`\`\`
`,
  'vector-rag-router': `# Vector RAG Router

Hybrid semantic + BM25 query router for FastAPI and pgvector with deterministic citation verification.

Live Demo: https://rag-router.mayalin.dev

## Technologies
- Python 3.12, FastAPI, pgvector, PostgreSQL

## Setup
\`\`\`bash
pip install -r requirements.txt
uvicorn app.main:app --reload
\`\`\`
`,
  'edge-rate-guard': `# Edge Rate Guard

Zero-allocation sliding window rate limiter middleware in Go backed by Redis Lua scripts.

[Package Docs](https://pkg.go.dev/github.com/maya-lin-dev/edge-rate-guard)

## Architecture
Built with Go 1.23 and atomic Redis Lua scripts for sub-millisecond edge enforcement.

## Installation
\`\`\`bash
go get github.com/maya-lin-dev/edge-rate-guard
\`\`\`
`,
  'schema-craft-ui': `# SchemaCraft UI

Accessible JSON Schema form builder with live Zod validation and keyboard-first navigation.

[Live Playground](https://schemacraft.mayalin.dev)

## Tech Stack
- TypeScript, React, Zod, Vite

## Quick Start
\`\`\`bash
pnpm install && pnpm dev
\`\`\`
`,
  'css-grid-constellation': `# CSS Grid Constellation

Interactive playground demonstrating modern CSS subgrid, container queries, and glassmorphic design tokens.

[Live Demo](https://css-grid-constellation.vercel.app)

## Built With
- Modern CSS Subgrid, Container Queries, Custom Properties
`,
};

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

const SAMPLE_USER: User = {
  id: 88421094,
  login: 'maya-lin-dev',
  name: 'Maya Lin',
  avatar_url: 'https://avatars.githubusercontent.com/u/9919?v=4',
  html_url: 'https://github.com/maya-lin-dev',
  bio: 'Full-Stack & AI Systems Engineer building developer tooling, real-time telemetry UIs, and open-source TypeScript SDKs.',
  company: '@PulseLabsOSS',
  blog: 'https://mayalin.dev',
  location: 'San Francisco, CA',
  email: 'maya@mayalin.dev',
  twitter_username: 'mayalindev',
  hireable: true,
  public_repos: 18,
  public_gists: 6,
  followers: 342,
  following: 64,
  created_at: '2020-04-14T18:20:00Z',
  updated_at: isoDaysAgo(3),
  type: 'User',
};

const SAMPLE_REPOS: Repo[] = [
  {
    id: 1001,
    name: 'pulseboard-telemetry',
    full_name: 'maya-lin-dev/pulseboard-telemetry',
    html_url: 'https://github.com/maya-lin-dev/pulseboard-telemetry',
    description:
      'Real-time WebSocket observability dashboard for distributed Node and Go workers with sub-50ms chart streaming.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2024-02-10T10:00:00Z',
    updated_at: isoDaysAgo(4),
    pushed_at: isoDaysAgo(4),
    homepage: 'https://pulseboard.mayalin.dev',
    size: 4280,
    stargazers_count: 184,
    watchers_count: 184,
    forks_count: 27,
    open_issues_count: 5,
    language: 'TypeScript',
    topics: ['typescript', 'react', 'websockets', 'observability', 'tailwindcss'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: true,
  },
  {
    id: 1002,
    name: 'vector-rag-router',
    full_name: 'maya-lin-dev/vector-rag-router',
    html_url: 'https://github.com/maya-lin-dev/vector-rag-router',
    description:
      'Hybrid semantic + BM25 query router for FastAPI and pgvector with deterministic citation verification.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2024-08-19T14:30:00Z',
    updated_at: isoDaysAgo(11),
    pushed_at: isoDaysAgo(11),
    homepage: 'https://rag-router.mayalin.dev',
    size: 1960,
    stargazers_count: 96,
    watchers_count: 96,
    forks_count: 14,
    open_issues_count: 2,
    language: 'Python',
    topics: ['python', 'fastapi', 'pgvector', 'rag', 'llm'],
    license: {
      key: 'apache-2.0',
      name: 'Apache License 2.0',
      spdx_id: 'Apache-2.0',
      url: 'https://api.github.com/licenses/apache-2.0',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1003,
    name: 'edge-rate-guard',
    full_name: 'maya-lin-dev/edge-rate-guard',
    html_url: 'https://github.com/maya-lin-dev/edge-rate-guard',
    description:
      'Zero-allocation sliding window rate limiter middleware in Go backed by Redis Lua scripts.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2024-05-03T09:15:00Z',
    updated_at: isoDaysAgo(24),
    pushed_at: isoDaysAgo(24),
    homepage: 'https://pkg.go.dev/github.com/maya-lin-dev/edge-rate-guard',
    size: 840,
    stargazers_count: 68,
    watchers_count: 68,
    forks_count: 9,
    open_issues_count: 1,
    language: 'Go',
    topics: ['golang', 'redis', 'rate-limiter', 'middleware'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1004,
    name: 'schema-craft-ui',
    full_name: 'maya-lin-dev/schema-craft-ui',
    html_url: 'https://github.com/maya-lin-dev/schema-craft-ui',
    description:
      'Accessible JSON Schema form builder with live Zod validation and keyboard-first navigation.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2023-11-12T16:40:00Z',
    updated_at: isoDaysAgo(38),
    pushed_at: isoDaysAgo(38),
    homepage: 'https://schemacraft.mayalin.dev',
    size: 2350,
    stargazers_count: 54,
    watchers_count: 54,
    forks_count: 6,
    open_issues_count: 3,
    language: 'TypeScript',
    topics: ['typescript', 'zod', 'forms', 'accessibility', 'vite'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: true,
  },
  {
    id: 1005,
    name: 'cargo-diff-bench',
    full_name: 'maya-lin-dev/cargo-diff-bench',
    html_url: 'https://github.com/maya-lin-dev/cargo-diff-bench',
    description:
      'CLI utility that compares Criterion microbenchmarks across Git commits and posts PR markdown tables.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2024-01-22T11:00:00Z',
    updated_at: isoDaysAgo(63),
    pushed_at: isoDaysAgo(63),
    homepage: null,
    size: 620,
    stargazers_count: 37,
    watchers_count: 37,
    forks_count: 4,
    open_issues_count: 0,
    language: 'Rust',
    topics: ['rust', 'cli', 'benchmarking', 'github-actions'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1006,
    name: 'sqlite-trace-viewer',
    full_name: 'maya-lin-dev/sqlite-trace-viewer',
    html_url: 'https://github.com/maya-lin-dev/sqlite-trace-viewer',
    description:
      'Browser-based WASM SQLite query profiler with flamegraph breakdowns for local Electron apps.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2023-07-08T19:00:00Z',
    updated_at: isoDaysAgo(95),
    pushed_at: isoDaysAgo(95),
    homepage: 'https://traceviewer.mayalin.dev',
    size: 1450,
    stargazers_count: 29,
    watchers_count: 29,
    forks_count: 3,
    open_issues_count: 1,
    language: 'TypeScript',
    topics: ['sqlite', 'wasm', 'devtools', 'profiler'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1007,
    name: 'eval-harness-py',
    full_name: 'maya-lin-dev/eval-harness-py',
    html_url: 'https://github.com/maya-lin-dev/eval-harness-py',
    description:
      'Lightweight pytest plugin for running deterministic prompt regression suites in CI.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2024-06-14T12:10:00Z',
    updated_at: isoDaysAgo(132),
    pushed_at: isoDaysAgo(132),
    homepage: null,
    size: 410,
    stargazers_count: 19,
    watchers_count: 19,
    forks_count: 2,
    open_issues_count: 0,
    language: 'Python',
    topics: ['pytest', 'evaluation', 'ci-cd'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1008,
    name: 'dotfiles-cosmos',
    full_name: 'maya-lin-dev/dotfiles-cosmos',
    html_url: 'https://github.com/maya-lin-dev/dotfiles-cosmos',
    description: null,
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2022-09-01T08:00:00Z',
    updated_at: isoDaysAgo(155),
    pushed_at: isoDaysAgo(155),
    homepage: null,
    size: 210,
    stargazers_count: 8,
    watchers_count: 8,
    forks_count: 1,
    open_issues_count: 0,
    language: 'Shell',
    topics: [],
    license: null,
    default_branch: 'main',
    has_issues: false,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1009,
    name: 'css-grid-constellation',
    full_name: 'maya-lin-dev/css-grid-constellation',
    html_url: 'https://github.com/maya-lin-dev/css-grid-constellation',
    description:
      'Interactive playground demonstrating modern CSS subgrid, container queries, and glassmorphic tokens.',
    fork: false,
    archived: false,
    disabled: false,
    created_at: '2023-03-19T17:20:00Z',
    updated_at: isoDaysAgo(210),
    pushed_at: isoDaysAgo(210),
    homepage: null,
    size: 320,
    stargazers_count: 14,
    watchers_count: 14,
    forks_count: 2,
    open_issues_count: 0,
    language: 'CSS',
    topics: ['css', 'subgrid', 'design-tokens'],
    license: {
      key: 'mit',
      name: 'MIT License',
      spdx_id: 'MIT',
      url: 'https://api.github.com/licenses/mit',
    },
    default_branch: 'main',
    has_issues: true,
    has_wiki: false,
    has_pages: false,
  },
  {
    id: 1010,
    name: 'tanstack-table-fork',
    full_name: 'maya-lin-dev/tanstack-table-fork',
    html_url: 'https://github.com/maya-lin-dev/tanstack-table-fork',
    description: 'Fork for upstream keyboard-navigation PRs on headless tables.',
    fork: true,
    archived: false,
    disabled: false,
    created_at: '2023-10-04T12:00:00Z',
    updated_at: isoDaysAgo(180),
    pushed_at: isoDaysAgo(180),
    homepage: null,
    size: 3800,
    stargazers_count: 3,
    watchers_count: 3,
    forks_count: 0,
    open_issues_count: 0,
    language: 'TypeScript',
    topics: [],
    license: null,
    default_branch: 'main',
    has_issues: false,
    has_wiki: false,
    has_pages: false,
  },
];

export function getMockGitHubProfile(): GitHubProfilePayload {
  const enrichedRepos = SAMPLE_REPOS.map((repo) => {
    const readmeText =
      SAMPLE_READMES[repo.name] ??
      (repo.description
        ? `# ${repo.name}\n\n${repo.description}\n`
        : null);
    const allLiveLinks = extractAllLiveLinks(repo.homepage, readmeText);
    const primaryLiveUrl = allLiveLinks[0]?.url ?? repo.homepage ?? null;
    const readmeQuality = analyzeReadmeQuality(readmeText, allLiveLinks);
    const effectiveDescription =
      repo.description?.trim() ||
      (readmeText ? extractDescriptionFromReadme(readmeText) : null);

    return {
      ...repo,
      readmeText,
      primaryLiveUrl,
      allLiveLinks,
      readmeQuality,
      effectiveHomepage: primaryLiveUrl,
      effectiveDescription,
      demoSource: repo.homepage
        ? ('homepage' as const)
        : primaryLiveUrl
          ? ('readme' as const)
          : null,
      descriptionSource: repo.description
        ? ('github' as const)
        : effectiveDescription
          ? ('readme' as const)
          : null,
    };
  });

  return {
    user: SAMPLE_USER,
    repos: enrichedRepos,
    languages: computeLanguageStats(enrichedRepos),
    rateLimit: null,
    isSample: true,
  };
}
