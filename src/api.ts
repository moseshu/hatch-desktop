/**
 * Client for the hatch product API (hatch daemon run --api).
 * Default base: http://127.0.0.1:8787. Auth: Authorization: Bearer <token>
 * (create one with `hatch daemon token create <name> [--scope read|write]`).
 * GET /v1/health is unauthenticated.
 */

declare global {
  interface Window {
    hatch?: {
      apiBase: () => Promise<string>;
      platform: string;
      locale?: () => Promise<string>;
      notify?: (payload: { title: string; body: string; sessionId?: string }) => Promise<boolean>;
      submitQuickPrompt?: (text: string) => Promise<void>;
      closeQuickBar?: () => Promise<void>;
      toggleQuickBar?: () => Promise<void>;
      onQuickPrompt?: (cb: (text: string) => void) => () => void;
      onFocusSession?: (cb: (sessionId: string) => void) => () => void;
    };
  }
}

const FALLBACK_BASE = "http://127.0.0.1:8787";

/**
 * Resolve the daemon API base URL.
 * - Electron: uses IPC `HATCH_API_BASE`.
 * - Web: uses `VITE_API_BASE` (set to `/` or empty string for same-origin
 *   reverse proxy like Nginx/Caddy `/v1/` -> `127.0.0.1:8787`).
 *   Falls back to `http://127.0.0.1:8787` when unset.
 */
function webApiBase(): string {
  const raw = import.meta.env.VITE_API_BASE;
  if (raw === undefined) return FALLBACK_BASE;
  const trimmed = raw.trim().replace(/\/+$/, "");
  return trimmed;
}

export async function apiBase(): Promise<string> {
  if (window.hatch?.apiBase) return window.hatch.apiBase();
  return webApiBase();
}

function token(): string | null {
  return localStorage.getItem("hatch_token");
}

export function setToken(t: string) {
  localStorage.setItem("hatch_token", t);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = await apiBase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`${base}${path}`, { ...init, headers });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export async function health(): Promise<boolean> {
  try {
    const base = await apiBase();
    const res = await fetch(`${base}/v1/health`);
    return res.ok;
  } catch {
    return false;
  }
}

export interface Session {
  id: string;
}

/** Approvals: GET /v1/approvals/{id} returns the exact payload that would run. */
export interface Approval {
  id: string;
  [key: string]: unknown;
}

export async function getApproval(id: string): Promise<Approval> {
  return request<Approval>(`/v1/approvals/${id}`);
}

export async function approveApproval(id: string): Promise<void> {
  await request(`/v1/approvals/${id}/approve`, { method: "POST", body: "{}" });
}

export async function denyApproval(id: string): Promise<void> {
  await request(`/v1/approvals/${id}/deny`, { method: "POST", body: "{}" });
}

export async function createSession(): Promise<Session> {
  return request<Session>("/v1/sessions", { method: "POST", body: "{}" });
}

export interface TurnEvent {
  event: string;
  data: unknown;
}

/** Send a message and stream the turn over SSE (message / tool_call / tool_result / approval_needed / done). */
export async function sendMessageStreaming(
  sessionId: string,
  text: string,
  clientMessageId: string,
  onEvent: (e: TurnEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const base = await apiBase();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream",
  };
  const t = token();
  if (t) headers.Authorization = `Bearer ${t}`;
  const res = await fetch(`${base}/v1/sessions/${sessionId}/messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({ text, client_message_id: clientMessageId }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const blocks = buf.split("\n\n");
    buf = blocks.pop() ?? "";
    for (const block of blocks) {
      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      try {
        onEvent({ event, data: JSON.parse(data) });
      } catch {
        onEvent({ event, data });
      }
    }
  }
}

export interface DaemonSession {
  topic?: string | null;
  id: string;
  title: string;
  created_at: string;
  messages: number;
}

export async function listSessions(limit = 50): Promise<DaemonSession[]> {
  const r = await request<{ sessions: DaemonSession[] }>(`/v1/sessions?limit=${limit}`);
  return r.sessions ?? [];
}

export interface DaemonHistoryMessage {
  seq: number;
  message: {
    role: string;
    content: Array<{ type?: string; text?: string }> | string;
  };
}

export async function getSessionHistory(
  id: string,
): Promise<{ summary: string | null; messages: DaemonHistoryMessage[] }> {
  return request(`/v1/sessions/${id}`);
}

export async function renameSession(id: string, title: string): Promise<void> {
  await request(`/v1/sessions/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function deleteSession(id: string): Promise<void> {
  await request(`/v1/sessions/${id}`, { method: "DELETE" });
}

export interface DaemonArtifact {
  id: string;
  title: string;
  kind: string;
  created_at: string;
  latest_version: number;
  shared: boolean;
  delivered: boolean;
  content?: string;
}

export async function listArtifacts(limit = 100): Promise<DaemonArtifact[]> {
  const r = await request<{ artifacts: DaemonArtifact[] }>(`/v1/artifacts?limit=${limit}`);
  return r.artifacts ?? [];
}

export async function getArtifact(id: string): Promise<DaemonArtifact> {
  return request<DaemonArtifact>(`/v1/artifacts/${id}`);
}

export async function listPendingApprovals(): Promise<Approval[]> {
  const r = await request<{ approvals: Approval[] }>("/v1/approvals");
  return r.approvals ?? [];
}

export interface UsageTotals {
  calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  estimated_cost?: number;
  currency?: string;
}

export async function getUsage(): Promise<UsageTotals> {
  return request<UsageTotals>("/v1/inference/usage");
}

export interface MemoryClaim {
  id?: string;
  subject?: string;
  text?: string;
  score?: number;
  [k: string]: unknown;
}

export async function searchMemory(q: string): Promise<MemoryClaim[]> {
  const r = await request<{ results: MemoryClaim[] }>(
    `/v1/memory/search?q=${encodeURIComponent(q)}&k=20`,
  );
  return r.results ?? [];
}

export async function listPeople(): Promise<unknown> {
  return request("/v1/memory/people");
}

export interface ConnectorInfo {
  name?: string;
  [k: string]: unknown;
}

export async function listConnectors(): Promise<ConnectorInfo[]> {
  const r = await request<{ connectors: ConnectorInfo[] }>("/v1/connectors");
  return r.connectors ?? [];
}

export async function deleteArtifact(id: string): Promise<void> {
  await request(`/v1/artifacts/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function setSessionTopic(id: string, topic: string | null): Promise<void> {
  await request(`/v1/sessions/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ topic }),
  });
}

export interface GoalInfo { id: string; title: string; status: string; attention?: string }
export interface FeedInfo { id: string; title: string; content: string; created_at?: string }
export interface IdeaInfo { id: string; text: string; source?: string; status?: string }

export async function listGoals(): Promise<GoalInfo[]> {
  const r = await request<{ goals: GoalInfo[] }>("/v1/goals?all=true");
  return r.goals ?? [];
}
export async function createGoal(title: string): Promise<GoalInfo> {
  return request<GoalInfo>("/v1/goals", { method: "POST", body: JSON.stringify({ title }) });
}
export async function listFeed(): Promise<FeedInfo[]> {
  const r = await request<{ feed: FeedInfo[] }>("/v1/feed?limit=20");
  return r.feed ?? [];
}
export async function listIdeas(): Promise<IdeaInfo[]> {
  const r = await request<{ ideas: IdeaInfo[] }>("/v1/ideas?limit=20");
  return r.ideas ?? [];
}

export async function shareArtifact(id: string): Promise<{ shared?: boolean; approval_id?: string }> {
  return request(`/v1/artifacts/${encodeURIComponent(id)}/share`, { method: "POST", body: "{}" });
}
export async function listShares(id: string): Promise<{ id: string; revoked: boolean }[]> {
  const r = await request<{ shares: { id: string; revoked: boolean }[] }>(
    `/v1/artifacts/${encodeURIComponent(id)}/shares`,
  );
  return r.shares ?? [];
}
export async function shareUrl(shareId: string): Promise<string> {
  return `${await apiBase()}/v1/shared/${shareId}`;
}

export interface JobInfo {
  id: string; name: string; kind: string; schedule: string; enabled: boolean;
  next_run_at?: string | null; [k: string]: unknown;
}
export async function listJobs(): Promise<JobInfo[]> {
  const r = await request<{ jobs: JobInfo[] }>("/v1/jobs");
  return r.jobs ?? [];
}
export async function patchJob(id: string, patch: Record<string, unknown>): Promise<void> {
  await request(`/v1/jobs/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
}
export async function runJob(id: string): Promise<void> {
  await request(`/v1/jobs/${encodeURIComponent(id)}/run`, { method: "POST", body: "{}" });
}
export async function deleteJob(id: string): Promise<void> {
  await request(`/v1/jobs/${encodeURIComponent(id)}`, { method: "DELETE" });
}
export interface JobRunInfo {
  id: string; trigger: string; started_at: string;
  finished_at?: string | null; status: string; summary?: string; error?: string;
}
export async function listJobRuns(id: string): Promise<JobRunInfo[]> {
  const r = await request<{ runs: JobRunInfo[] }>(
    `/v1/jobs/${encodeURIComponent(id)}/runs?limit=10`,
  );
  return r.runs ?? [];
}

export interface QuestionInfo { id: string; [k: string]: unknown }
/** Probe: questions endpoint may not exist yet; caller catches. */
export async function listQuestions(): Promise<QuestionInfo[]> {
  const r = await request<{ questions: QuestionInfo[] }>("/v1/questions");
  return r.questions ?? [];
}
export interface TaskInfo { id: string; status?: string; blocked_kind?: string; [k: string]: unknown }
export async function listTasks(): Promise<TaskInfo[]> {
  const r = await request<{ tasks: TaskInfo[] }>("/v1/tasks?limit=50");
  return r.tasks ?? [];
}
