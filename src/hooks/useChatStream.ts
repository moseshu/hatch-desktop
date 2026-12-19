import { useCallback, useRef, useState } from "react";
import { createSession, getApproval, sendMessageStreaming } from "../api";
import { uid } from "../store";
import type { AppData, ChatItem, PlanStep, SessionDetail, ToolStep } from "../types";

function asRecord(data: unknown): Record<string, unknown> {
  return data && typeof data === "object" ? (data as Record<string, unknown>) : {};
}

function pretty(data: unknown): string {
  if (typeof data === "string") return data;
  try {
    return JSON.stringify(data, null, 2);
  } catch {
    return String(data);
  }
}

function parseTodo(detail: string): PlanStep[] {
  const steps: PlanStep[] = [];
  for (const line of detail.split("\n")) {
    const m = line.match(/^\s*([✓✔▶●○])\s+(.+)$/);
    if (!m) continue;
    steps.push({
      text: m[2].trim(),
      state: m[1] === "✓" || m[1] === "✔" ? "done" : m[1] === "○" ? "todo" : "doing",
    });
  }
  return steps;
}

interface UseChatStreamOptions {
  data: AppData;
  online: boolean | null;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  updateDetail: (sessionId: string, fn: (d: SessionDetail) => SessionDetail) => void;
  appendItem: (sessionId: string, item: ChatItem) => void;
  onToast: (msg: string) => void;
}

export function useChatStream({
  data,
  online,
  t,
  setData,
  updateDetail,
  appendItem,
  onToast,
}: UseChatStreamOptions) {
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const syncVerified = useCallback(
    (sessionId: string, verifiedId: string, steps: ToolStep[]) => {
      const snapshot = steps.map((s) => ({ ...s }));
      updateDetail(sessionId, (det) => {
        const items = [...det.items];
        const idx = items.findIndex((it) => it.id === verifiedId);
        const item: ChatItem = {
          kind: "verified",
          id: verifiedId,
          summary: snapshot.map((s) => s.name).join(" · "),
          steps: snapshot,
        };
        if (idx >= 0) items[idx] = item;
        else items.push(item);
        return { ...det, items };
      });
    },
    [updateDetail],
  );

  const ensureDaemonSession = useCallback(
    async (sessionId: string): Promise<string> => {
      const existing = data.sessions.find((s) => s.id === sessionId)?.daemonSessionId;
      if (existing) return existing;
      const s = await createSession();
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.map((x) =>
          x.id === sessionId ? { ...x, daemonSessionId: s.id } : x,
        ),
      }));
      return s.id;
    },
    [data.sessions, setData],
  );

  const stop = useCallback(() => {
    if (!abortRef.current) return;
    abortRef.current.abort();
    abortRef.current = null;
    setBusy(false);
    onToast("已停止生成");
  }, [onToast]);

  const send = useCallback(
    async (sessionId: string, text: string) => {
      appendItem(sessionId, { kind: "user", id: uid("u"), text });
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.map((x) =>
          x.id === sessionId
            ? {
                ...x,
                status: "run" as const,
                updatedAt: Date.now(),
                title: x.title === t("sidebar.untitled") ? text.slice(0, 24) : x.title,
              }
            : x,
        ),
      }));

      if (!online) {
        appendItem(sessionId, {
          kind: "notice",
          id: uid("n"),
          text: `${t("chat.offline")}。${t("chat.offlineHint")}`,
        });
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);

      const assistantId = uid("a");
      const verifiedId = uid("v");
      const steps: ToolStep[] = [];
      let assistantText = "";

      try {
        const daemonId = await ensureDaemonSession(sessionId);
        await sendMessageStreaming(
          daemonId,
          text,
          uid("cm"),
          (e) => {
            const d = asRecord(e.data);
            if (e.event === "message") {
              assistantText += typeof e.data === "string" ? e.data : String(d.delta ?? d.text ?? "");
              const snapshot = assistantText;
              updateDetail(sessionId, (det) => {
                const items = [...det.items];
                const idx = items.findIndex((it) => it.id === assistantId);
                const item: ChatItem = { kind: "assistant", id: assistantId, text: snapshot };
                if (idx >= 0) items[idx] = item;
                else items.push(item);
                return { ...det, items };
              });
            } else if (e.event === "tool_call") {
              steps.push({
                name: String(d.name ?? d.tool ?? d.tool_name ?? d.detail ?? "tool"),
                args: pretty(d.args ?? d.input ?? d.arguments ?? ""),
                status: "running",
              });
              syncVerified(sessionId, verifiedId, steps);
            } else if (e.event === "tool_result") {
              const failed = Boolean(d.error) || d.ok === false;
              const step = [...steps].reverse().find((s) => s.status === "running");
              if (step) {
                step.status = failed ? "error" : "done";
                step.result = pretty(d.result ?? d.output ?? d.error ?? e.data);
              }
              syncVerified(sessionId, verifiedId, steps);
            } else if (e.event === "todo") {
              const planSteps = parseTodo(String(d.detail ?? ""));
              if (planSteps.length) {
                updateDetail(sessionId, (det) => ({
                  ...det,
                  plan: { steps: planSteps, waitingApproval: det.plan?.waitingApproval },
                }));
              }
            } else if (e.event === "approval_needed") {
              const ids = Array.isArray(d.approval_ids) ? d.approval_ids : [];
              const approvalId = String(d.id ?? d.approval_id ?? ids[0] ?? "");
              const itemId = uid("ap");
              const approvalTitle = String(d.title ?? t("approval.needTitle"));
              const approvalSummary = pretty(d.summary ?? d.description ?? d.payload ?? e.data);
              appendItem(sessionId, {
                kind: "approval",
                id: itemId,
                approvalId,
                title: approvalTitle,
                summary: approvalSummary,
              });
              if (document.hidden) {
                void window.hatch?.notify?.({
                  title: approvalTitle,
                  body: approvalSummary.slice(0, 120),
                  sessionId,
                });
              }
              if (approvalId) {
                void getApproval(approvalId)
                  .then((a) => {
                    updateDetail(sessionId, (det) => ({
                      ...det,
                      items: det.items.map((it) =>
                        it.id === itemId && it.kind === "approval"
                          ? {
                              ...it,
                              summary: pretty(a.summary ?? a.description ?? a.payload ?? a),
                              fullText: pretty(a.payload ?? a),
                            }
                          : it,
                      ),
                    }));
                  })
                  .catch(() => undefined);
              }
            } else if (e.event === "done") {
              const answer = typeof d.answer === "string" ? d.answer : "";
              if (answer && !assistantText) {
                appendItem(sessionId, { kind: "assistant", id: assistantId, text: answer });
              }
            }
          },
          controller.signal,
        );
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((x) =>
            x.id === sessionId ? { ...x, status: "done" as const, updatedAt: Date.now() } : x,
          ),
        }));
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setData((prev) => ({
            ...prev,
            sessions: prev.sessions.map((x) =>
              x.id === sessionId ? { ...x, status: "done" as const, updatedAt: Date.now() } : x,
            ),
          }));
        } else {
          appendItem(sessionId, {
            kind: "notice",
            id: uid("n"),
            text: `${t("chat.requestFailed", { error: String(err) })} ${t("chat2.checkBeforeRetry")}`,
          });
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setBusy(false);
      }
    },
    [appendItem, ensureDaemonSession, online, setData, syncVerified, t, updateDetail],
  );

  return { busy, send, stop };
}
