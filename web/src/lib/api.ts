import type {
  Activity,
  Area,
  Branch,
  CodeStats,
  CommitDetail,
  CommitSummary,
  Contributor,
  GraphEdge,
  GraphRow,
  Overview,
  Project,
  ProgressReport,
  ReflogEntry,
  Tag,
  Task,
  TaskStatus,
  ToolEvent,
} from "./types";

export type { GraphEdge };

/** Erreur renvoyée par l'API, avec son message en français. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ApiError";
  }
}

const TIMEOUT_MS = 20_000;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
      signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ApiError(
      "Le serveur DevPulse ne répond pas. Lancez `pnpm dev` à la racine de DevPulse.",
      0,
      { cause: error },
    );
  }
  const body = (await response.json().catch(() => null)) as unknown;
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body ? String(body.error) : `Erreur ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return body as T;
}

const json = (body: unknown) => JSON.stringify(body);
const project = (id: string) => `/projects/${encodeURIComponent(id)}`;

export const api = {
  projects: () => request<Project[]>("/projects"),
  addProject: (path: string, name?: string) =>
    request<Project>("/projects", { method: "POST", body: json({ path, name }) }),
  updateProject: (id: string, update: { name?: string; areas?: Area[] }) =>
    request<Project>(project(id), { method: "PUT", body: json(update) }),
  removeProject: (id: string) => request<{ removed: string }>(project(id), { method: "DELETE" }),
  discover: (root?: string) =>
    request<{ root: string; repositories: string[] }>(`/discover${root ? `?root=${encodeURIComponent(root)}` : ""}`),

  fingerprint: (id: string) => request<{ value: string }>(`${project(id)}/fingerprint`),
  overview: (id: string) => request<Overview>(`${project(id)}/overview`),
  commits: (id: string, params: { limit?: number; offset?: number; q?: string; author?: string; area?: string }) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") search.set(key, String(value));
    }
    return request<{ total: number; items: CommitSummary[] }>(`${project(id)}/commits?${search}`);
  },
  commit: (id: string, hash: string) => request<CommitDetail>(`${project(id)}/commits/${hash}`),
  graph: (id: string, limit: number) =>
    request<{ rows: GraphRow[]; lanes: number }>(`${project(id)}/graph?limit=${limit}`),
  activity: (id: string) => request<Activity>(`${project(id)}/activity`),
  stats: (id: string) => request<CodeStats>(`${project(id)}/stats`),
  contributors: (id: string) => request<Contributor[]>(`${project(id)}/contributors`),
  branches: (id: string) => request<{ branches: Branch[]; tags: Tag[] }>(`${project(id)}/branches`),
  logs: (id: string) => request<{ events: ToolEvent[]; reflog: ReflogEntry[] }>(`${project(id)}/logs`),

  checklist: (id: string) => request<{ items: Task[]; progress: ProgressReport }>(`${project(id)}/checklist`),
  addTask: (id: string, task: { title: string; group: string; area?: string }) =>
    request<Task>(`${project(id)}/checklist`, { method: "POST", body: json(task) }),
  updateTask: (
    id: string,
    taskId: string,
    update: Partial<{ status: TaskStatus; area: string; note: string; title: string; group: string }>,
  ) =>
    request<Task>(`${project(id)}/checklist/${encodeURIComponent(taskId)}`, {
      method: "PUT",
      body: json(update),
    }),
  removeTask: (id: string, taskId: string) =>
    request<{ removed: string }>(`${project(id)}/checklist/${encodeURIComponent(taskId)}`, { method: "DELETE" }),
  importChecklist: (id: string, format: "json" | "markdown", content: string, replace: boolean) =>
    request<{ imported: number; total: number }>(`${project(id)}/checklist/import`, {
      method: "POST",
      body: json({ format, content, replace }),
    }),
};
