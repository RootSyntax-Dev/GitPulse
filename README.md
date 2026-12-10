# GitPulse — GitHub Constellation & Recruiter Readiness Auditor

GitPulse is a client-side React + TypeScript analytics dashboard that maps any public GitHub profile into an interactive repository constellation and scores recruiter readiness across four weighted engineering pillars.

## Live View

- **Live Deployment:** [Launch GitPulse Live](https://gitpulse.onrender.com)

> Replace `https://gitpulse.onrender.com` with your exact Render Static Site URL after deploying.

## Features

- **Recruiter Readiness Engine (0–100)**: Evaluates **Documentation Hygiene** (30%), **Activity & Recency** (25%), **Tech Stack Diversity** (20%), and **Community & Impact** (25%).
- **Developer Archetype Classification**: Automatically identifies engineering focus badges (`Full-Stack Builder`, `Frontend Craftsman`, `AI/Data Explorer`, `Systems & Cloud Engineer`, `Open-Source Contributor`, etc.).
- **Interactive Constellation Map**: HTML5 Canvas deep-space starfield + vector SVG repository explorer clustering nodes by programming language, scaling by stars + codebase size, dimming forks with an `Original Only` vs. `All Repos` toggle, real-time search/language filtering, floating hover tooltips, and a slide-over detail drawer.
- **Actionable Audit Checklist**: Separates findings into **Strengths** and **High-Impact Fixes** with one-click item copy and full Markdown checklist export.
- **Compare Two Profiles**: Side-by-side benchmarking matrix comparing Readiness Score, Original Repo Count, Tech Stack Breadth, Recent Activity (90d), Description Coverage, and Community Stars.
- **LinkedIn PNG Scorecard Export**: Renders and downloads a high-resolution (`2400×1260` @2x) dark-mode PNG summary card via HTML5 Canvas (`Download Scorecard (PNG)`).
- **Offline Sample Profile & PAT Support**: Includes an instant offline dataset (`src/data/mockProfile.ts`) and optional in-memory GitHub Personal Access Token support (5,000 req/hr).

## Architecture

```text
src/
├── components/
│   ├── AuditChecklist.tsx     # Strengths & High-Impact Fixes with Markdown copy
│   ├── CompareView.tsx        # Dual-handle visual comparison matrix
│   ├── ConstellationMap.tsx   # Canvas starfield + interactive SVG constellation & drawer
│   ├── DashboardSkeleton.tsx  # Shimmer loading skeleton states
│   ├── EmptyState.tsx         # Landing launchpad with offline sample & live handles
│   ├── OverviewBento.tsx      # Profile card, radial readiness gauge, stacked language bar
│   ├── RepoMatrix.tsx         # Filterable repository hygiene grid
│   └── SearchHero.tsx         # Hero header, mode toggle, PAT drawer, PNG export trigger
├── data/
│   └── mockProfile.ts         # Built-in offline sample profile dataset
├── services/
│   └── githubApi.ts           # GitHub REST API v3 client & rate-limit/404 handling
├── types/
│   └── github.ts              # User, Repo, LanguageStats, AuditReport, AuditFinding models
├── utils/
│   ├── auditor.ts             # analyzeGitHubProfile() scoring, findings & archetype engine
│   └── scorecardExporter.ts   # HTML5 Canvas PNG scorecard renderer
├── App.tsx
├── index.css                  # Tailwind CSS v4 + deep space obsidian glass theme
└── main.tsx
```

## Local Development

```bash
npm install
npm run dev
```

Run type-checking and production bundle verification:

```bash
npm run lint
npm run build
```

## Deploying to Render (Static Site)

1. Push this repository to GitHub or GitLab.
2. In the **Render Dashboard**, select **New + → Static Site** and connect the repository.
3. Configure the build settings:
   - **Build Command**: `npm run build`
   - **Publish Directory**: `dist`
4. Click **Create Static Site**.

> **Note**: GitPulse runs 100% client-side and communicates directly with `https://api.github.com`. No backend server or environment variables are required.
