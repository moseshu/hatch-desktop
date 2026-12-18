/** Shared UI data model. Mirrors docs/UI-DESIGN.md §10 capability mapping. */

export type SessionStatus = "wait" | "run" | "done";

export interface Topic {
  id: string;
  name: string;
  color: string;
  icon: TopicIcon;
}

export type TopicIcon =
  | "shield"
  | "megaphone"
  | "monitor"
  | "book"
  | "heart"
  | "clipboard"
  | "chart"
  | "headphones"
  | "box";

export interface Session {
  id: string;
  title: string;
  topicId: string | null;
  status: SessionStatus;
  pinned?: boolean;
  archived?: boolean;
  updatedAt: number;
  /** daemon-side session id, created lazily on first send */
  daemonSessionId?: string;
}

export interface Space {
  id: string;
  name: string;
  color: string;
  icon: TopicIcon;
  /** html spaces render in a sandboxed iframe; text is a placeholder page */
  html?: string;
}

export type ArtifactKind = "md" | "html" | "table" | "code" | "image" | "pdf" | "file";

export interface Artifact {
  id: string;
  title: string;
  kind: ArtifactKind;
  size: string;
  verified: boolean;
  sessionId: string;
  /** inline content for md/html/table/code preview */
  content?: string;
  language?: string;
}

export interface PlanStep {
  text: string;
  state: "done" | "doing" | "todo";
}

export interface Plan {
  steps: PlanStep[];
  waitingApproval?: boolean;
}

export interface AcceptanceItem {
  text: string;
  state: "pass" | "wait" | "fail";
  evidence: string;
}

export interface ToolStep {
  name: string;
  args?: string;
  result?: string;
  status: "running" | "done" | "error";
}

export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "assistant"; id: string; text: string }
  | { kind: "verified"; id: string; summary: string; steps: ToolStep[] }
  | {
      kind: "approval";
      id: string;
      approvalId: string;
      title: string;
      summary: string;
      fullText?: string;
      artifactId?: string;
      decided?: "approved" | "denied";
    }
  | { kind: "artifact"; id: string; artifactId: string }
  | { kind: "notice"; id: string; text: string };

export type BlockedKind = "approval" | "login" | "missing_info" | "paused" | "children" | "verification";
export type TaskState = "queued" | "running" | "waiting" | "blocked" | "done" | "failed" | "cancelled";

export interface SessionDetail {
  goal?: string;
  planVersion?: number;
  taskState?: TaskState;
  blockedKind?: BlockedKind;
  partialFailure?: string;
  unknownResult?: boolean;
  items: ChatItem[];
  plan?: Plan;
  acceptance: AcceptanceItem[];
  artifactIds: string[];
  usedMemory: string[];
  usage?: { calls: number; tokens: number; costYuan: number };
}

export interface AppData {
  topics: Topic[];
  sessions: Session[];
  spaces: Space[];
  artifacts: Artifact[];
  details: Record<string, SessionDetail>;
  mainSessionId: string;
}
