/** Formes renvoyées par l'API Rust (`backend/src/api.rs`). */

export interface Area {
  id: string;
  label: string;
  prefixes: string[];
}

export interface Project {
  id: string;
  name: string;
  path: string;
  areas: Area[];
  addedAt: string;
}

export interface CommitSummary {
  hash: string;
  parents: string[];
  author: string;
  email: string;
  date: string;
  subject: string;
  refs: string[];
  additions: number;
  deletions: number;
  files: number;
  areas: string[];
  references: string[];
}

export interface CommitDetail {
  hash: string;
  parents: string[];
  author: string;
  email: string;
  date: string;
  committer: string;
  committedAt: string;
  subject: string;
  body: string;
  files: { path: string; additions: number; deletions: number; area: string }[];
}

export interface WorkingTree {
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: number;
  modified: number;
  untracked: number;
  conflicted: number;
  files: { path: string; code: string }[];
}

export interface Progress {
  key: string;
  total: number;
  done: number;
  doing: number;
  todo: number;
  percent: number;
}

export interface ProgressReport {
  global: Progress;
  areas: Progress[];
  groups: Progress[];
}

export interface Day {
  date: string;
  commits: number;
  additions: number;
  deletions: number;
  minutes: number;
  areas: Record<string, number>;
}

export interface ToolEvent {
  at: string;
  kind: "watch" | "commit" | "checkout" | "ref" | "sync" | "rewrite" | "worktree" | "task" | string;
  message: string;
  detail: string[];
}

export interface LanguageStat {
  name: string;
  files: number;
  lines: number;
}

export interface AreaStat {
  area: string;
  files: number;
  lines: number;
  languages: LanguageStat[];
}

export interface Overview {
  project: Project;
  fingerprint: string;
  remote: string | null;
  head: CommitSummary | null;
  workingTree: WorkingTree;
  totals: {
    commits: number;
    contributors: number;
    branches: number;
    remoteBranches: number;
    tags: number;
    files: number;
    lines: number;
    additions: number;
    deletions: number;
  };
  progress: ProgressReport;
  today: Day;
  week: { commits: number; additions: number; deletions: number; minutes: number };
  streak: number;
  longestStreak: number;
  activeDays: number;
  totalMinutes: number;
  firstCommit: string | null;
  lastCommit: string | null;
  recentCommits: CommitSummary[];
  recentEvents: ToolEvent[];
  codeAreas: AreaStat[];
  languages: LanguageStat[];
  days: Day[];
}

export interface Activity {
  days: Day[];
  punchcard: number[][];
  streak: number;
  longestStreak: number;
  activeDays: number;
  totalMinutes: number;
}

export interface CodeStats {
  files: number;
  lines: number;
  skippedFiles: number;
  languages: LanguageStat[];
  areas: AreaStat[];
  largestFiles: { path: string; lines: number; area: string }[];
  churn: { path: string; commits: number; additions: number; deletions: number }[];
  months: { month: string; commits: number; additions: number; deletions: number }[];
}

export interface Contributor {
  name: string;
  emails: string[];
  commits: number;
  additions: number;
  deletions: number;
  first: string;
  last: string;
  activeDays: number;
  minutes: number;
  areas: Record<string, number>;
  days: Record<string, number>;
}

export interface Branch {
  name: string;
  isRemote: boolean;
  isCurrent: boolean;
  hash: string;
  date: string;
  subject: string;
  author: string;
  upstream: string | null;
  ahead: number;
  behind: number;
}

export interface Tag {
  name: string;
  hash: string;
  date: string;
}

export interface GraphEdge {
  from: number;
  to: number;
  color: number;
}

export interface GraphRow {
  hash: string;
  subject: string;
  author: string;
  date: string;
  refs: string[];
  isMerge: boolean;
  lane: number;
  color: number;
  up: GraphEdge[];
  down: GraphEdge[];
}

export type TaskStatus = "todo" | "doing" | "done";

export interface Task {
  id: string;
  title: string;
  group: string;
  refs: string[];
  area: string;
  status: TaskStatus;
  note: string;
  updatedAt: string;
  commits: string[];
  commitCount: number;
  lastCommit: string | null;
}

export interface ReflogEntry {
  hash: string;
  selector: string;
  date: string;
  message: string;
}
