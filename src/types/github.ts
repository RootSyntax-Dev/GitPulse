export interface User {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  html_url: string;
  bio: string | null;
  company: string | null;
  blog: string | null;
  location: string | null;
  email: string | null;
  twitter_username: string | null;
  hireable: boolean | null;
  public_repos: number;
  public_gists: number;
  followers: number;
  following: number;
  created_at: string;
  updated_at: string;
  type: string;
}

export interface RepoLicense {
  key: string;
  name: string;
  spdx_id: string | null;
  url: string | null;
}

export interface LiveLink {
  label: string;
  url: string;
  source: 'homepage' | 'readme';
}

export interface ReadmeQualitySignals {
  hasReadme: boolean;
  hasLiveLink: boolean;
  hasTechStackSection: boolean;
  hasScreenshots: boolean;
  hasSetupInstructions: boolean;
  wordCount: number;
}

export interface Repo {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  fork: boolean;
  archived: boolean;
  disabled: boolean;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  homepage: string | null;
  size: number;
  stargazers_count: number;
  watchers_count: number;
  forks_count: number;
  open_issues_count: number;
  language: string | null;
  topics: string[];
  license: RepoLicense | null;
  default_branch: string;
  has_issues: boolean;
  has_wiki: boolean;
  has_pages: boolean;
  readmeText?: string | null;
  primaryLiveUrl?: string | null;
  allLiveLinks?: LiveLink[];
  readmeQuality?: ReadmeQualitySignals;
  effectiveHomepage?: string | null;
  effectiveDescription?: string | null;
  demoSource?: 'homepage' | 'readme' | null;
  descriptionSource?: 'github' | 'readme' | null;
}

export interface LanguageStats {
  name: string;
  repoCount: number;
  percentage: number;
  stars: number;
  totalSizeKb: number;
  color: string;
}

export type AuditStatus = 'high' | 'warning' | 'critical';

export type FindingStatus = 'passed' | 'warning' | 'critical';

export type AuditGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface AuditCheck {
  id: string;
  label: string;
  passed: boolean;
  partial?: boolean;
  points: number;
  maxPoints: number;
  detail: string;
  status: AuditStatus;
}

export interface AuditCategory {
  id: string;
  title: string;
  subtitle: string;
  weight: number;
  score: number;
  maxScore: number;
  percentage: number;
  status: AuditStatus;
  checks: AuditCheck[];
}

export interface AuditFinding {
  id: string;
  category:
    | 'Documentation Hygiene'
    | 'Activity & Recency'
    | 'Tech Stack Diversity'
    | 'Community & Impact'
    | 'Profile Signal';
  status: FindingStatus;
  title: string;
  summary: string;
  advice: string;
  impactPoints: number;
}

export interface DeveloperArchetype {
  badge: string;
  tagline: string;
  focusAreas: string[];
  confidence: 'High' | 'Medium' | 'Emerging';
}

export interface AuditRecommendation {
  id: string;
  title: string;
  description: string;
  impactPoints: number;
  priority: 'critical' | 'warning' | 'polish';
  category: string;
}

export interface AuditMetrics {
  originalRepoCount: number;
  forkedRepoCount: number;
  archivedRepoCount: number;
  totalStars: number;
  totalForks: number;
  activeReposLast90Days: number;
  activeReposLast180Days: number;
  uniqueLanguageCount: number;
  documentedRepoRatio: number;
  descriptionRatio: number;
  homepageRatio: number;
  richReadmeCount: number;
  thinOrMissingReadmeCount: number;
  richReadmeRatio: number;
  topicTaggedRatio: number;
  licensedRepoRatio: number;
  accountAgeYears: number;
  avgRepoStars: number;
  topRepoName: string | null;
  topRepoStars: number;
}

export interface AuditReport {
  overallScore: number;
  grade: AuditGrade;
  readinessLabel: string;
  summary: string;
  status: AuditStatus;
  archetype: DeveloperArchetype;
  languages: LanguageStats[];
  categories: AuditCategory[];
  findings: AuditFinding[];
  strengths: string[];
  criticalGaps: string[];
  recommendations: AuditRecommendation[];
  metrics: AuditMetrics;
  generatedAt: string;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: Date | null;
  authenticated: boolean;
}

export interface GitHubProfilePayload {
  user: User;
  repos: Repo[];
  languages: LanguageStats[];
  rateLimit: RateLimitInfo | null;
  isSample?: boolean;
}
