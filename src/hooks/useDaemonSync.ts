import { useCallback, useEffect, useRef, useState } from "react";
import {
  apiBase,
  getArtifact,
  getUsage,
  health,
  listArtifacts,
  listFeed,
  listGoals,
  listPendingApprovals,
  listQuestions,
  listSessions,
  listTasks,
} from "../api";
import type { InboxData } from "../components/Home";
import { uid } from "../store";
import type { AppData, ArtifactKind, ChatItem, SessionDetail } from "../types";

const EMPTY_DETAIL: SessionDetail = {
  items: [],
  acceptance: [],
  artifactIds: [],
  usedMemory: [],
};

function pretty(data: unknown): string {
  if (typeof data === "string") return data;
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

function uiArtifactKind(kind: string): ArtifactKind {
  if (kind === "web" || kind === "html" || kind === "space") return "html";
  if (kind === "table" || kind === "spreadsheet") return "table";
  if (kind === "code") return "code";
  if (kind === "image") return "image";
  if (kind === "pdf") return "pdf";
  return "md";
}

interface UseDaemonSyncOptions {
  view: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}

/**
 * Manages daemon health polling, initial session/artifact/approval hydration,
 * usage totals, and periodic inbox refresh.
 */
export function useDaemonSync({ view, t, setData }: UseDaemonSyncOptions) {
  const [online, setOnline] = useState<boolean | null>(null);
  const [base, setBase] = useState("http://127.0.0.1:8787");
  const [usage, setUsage] = useState<{ calls: number; tokens: number; costYuan: number } | null>(
    null,
  );
  const [inbox, setInbox] = useState<InboxData>({
    approvals: [],
    questions: [],
    tasks: [],
    goals: [],
    feed: [],
  });
  const syncedRef = useRef(false);

  const checkHealth = useCallback(() => {
    void health().then(setOnline);
  }, []);

  useEffect(() => {
    void apiBase().then(setBase);
    checkHealth();
    const timer = setInterval(checkHealth, 5000);
    return () => clearInterval(timer);
  }, [checkHealth]);

  useEffect(() => {
    if (!online || syncedRef.current) return;
    syncedRef.current = true;
    void (async () => {
      try {
        const [sessions, artifacts, approvals] = await Promise.all([
          listSessions(),
          listArtifacts(),
          listPendingApprovals(),
        ]);
        void getUsage()
          .then((u) =>
            setUsage({
              calls: u.calls,
              tokens: u.prompt_tokens + u.completion_tokens,
              costYuan: u.estimated_cost ?? 0,
            }),
          )
          .catch(() => undefined);

        const withContent = await Promise.all(
          artifacts.slice(0, 20).map(async (a) => {
            try {
              const full = await getArtifact(a.id);
              return { ...a, content: full.content };
            } catch {
              return a;
            }
          }),
        );

        setData((prev) => {
          const known = new Set(prev.sessions.flatMap((x) => [x.id, x.daemonSessionId ?? ""]));
          const fresh = sessions
            .filter((ds) => !known.has(ds.id))
            .map((ds) => ({
              id: ds.id,
              title: ds.title,
              topicId: prev.topics.find((tp) => tp.name === ds.topic)?.id ?? null,
              status: "done" as const,
              updatedAt: Date.parse(ds.created_at) || Date.now(),
              daemonSessionId: ds.id,
            }));

          const knownArt = new Set(prev.artifacts.map((a) => a.id));
          const freshArt = withContent
            .filter((a) => !knownArt.has(a.id))
            .map((a) => ({
              id: a.id,
              title: a.title,
              kind: uiArtifactKind(a.kind),
              size: `v${a.latest_version}`,
              verified: a.delivered,
              sessionId: prev.mainSessionId,
              content: a.content,
            }));

          const knownSpaces = new Set(prev.spaces.map((x) => x.id));
          const freshSpaces = withContent
            .filter((a) => (a.kind === "space" || a.kind === "web") && !knownSpaces.has(a.id))
            .map((a) => ({
              id: a.id,
              name: a.title,
              color: "#3b66f5",
              icon: "box" as const,
            }));

          const mainDetail = prev.details[prev.mainSessionId] ?? EMPTY_DETAIL;
          const knownApprovals = new Set(
            mainDetail.items.flatMap((it) => (it.kind === "approval" ? [it.approvalId] : [])),
          );
          const freshApprovals: ChatItem[] = approvals
            .filter((a) => !knownApprovals.has(a.id))
            .map((a) => ({
              kind: "approval" as const,
              id: uid("ap"),
              approvalId: a.id,
              title: String(a.title ?? t("approval.needTitle")),
              summary: pretty(a.preview ?? a.payload ?? a),
              fullText: pretty(a.payload ?? a),
            }));

          return {
            ...prev,
            sessions: [...fresh, ...prev.sessions],
            artifacts: [...freshArt, ...prev.artifacts],
            spaces: [...freshSpaces, ...prev.spaces],
            details: {
              ...prev.details,
              [prev.mainSessionId]: {
                ...mainDetail,
                items: [...mainDetail.items, ...freshApprovals],
              },
            },
          };
        });
      } catch {
        syncedRef.current = false;
      }
    })();
  }, [online, setData, t]);

  useEffect(() => {
    if (!online) return;
    void (async () => {
      const [approvals, questions, tasks, goals, feed] = await Promise.all([
        listPendingApprovals().catch(() => []),
        listQuestions().catch(() => []),
        listTasks().catch(() => []),
        listGoals().catch(() => []),
        listFeed().catch(() => []),
      ]);
      setInbox({ approvals, questions, tasks, goals, feed });
    })();
  }, [online, view]);

  return { online, base, usage, inbox, setInbox, checkHealth };
}
