import { useCallback } from "react";
import {
  approveApproval,
  deleteSession,
  denyApproval,
  getSessionHistory,
  renameSession,
  setSessionTopic,
} from "../api";
import type { DialogSpec } from "../components/Dialog";
import type { InboxData } from "../components/Home";
import { uid } from "../store";
import type { AppData, ChatItem, SessionDetail } from "../types";

const EMPTY_DETAIL: SessionDetail = {
  items: [],
  acceptance: [],
  artifactIds: [],
  usedMemory: [],
};

type AppView =
  | "home"
  | "inbox"
  | "chat"
  | "settings"
  | "library"
  | "memory"
  | "discover"
  | "connectors";

interface UseSessionActionsOptions {
  data: AppData;
  activeId: string;
  online: boolean | null;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  setInbox: React.Dispatch<React.SetStateAction<InboxData>>;
  setActiveId: (id: string) => void;
  setActiveSpaceId: (id: string | null) => void;
  setView: (v: AppView) => void;
  setPanelTab: (tab: string | null) => void;
  setDialog: (spec: DialogSpec | null) => void;
  updateDetail: (sessionId: string, fn: (d: SessionDetail) => SessionDetail) => void;
  appendItem: (sessionId: string, item: ChatItem) => void;
}

/**
 * Encapsulates session lifecycle (select, lazy history fetch, create, rename,
 * pin, archive, delete, topic move), space creation, and approval decisions.
 */
export function useSessionActions({
  data,
  activeId,
  online,
  t,
  setData,
  setInbox,
  setActiveId,
  setActiveSpaceId,
  setView,
  setPanelTab,
  setDialog,
  updateDetail,
  appendItem,
}: UseSessionActionsOptions) {
  const selectSession = useCallback(
    (id: string) => {
      setActiveId(id);
      setActiveSpaceId(null);
      setView("chat");
      setPanelTab(null);
      const s = data.sessions.find((x) => x.id === id);
      const det = data.details[id];
      if (online && s?.daemonSessionId && (!det || det.items.length === 0)) {
        void getSessionHistory(s.daemonSessionId)
          .then((h) => {
            const items: ChatItem[] = [];
            for (const m of h.messages) {
              const role = m.message.role;
              if (role !== "user" && role !== "assistant") continue;
              const text =
                typeof m.message.content === "string"
                  ? m.message.content
                  : m.message.content
                      .map((c) => c.text ?? "")
                      .filter(Boolean)
                      .join("\n");
              if (!text.trim()) continue;
              items.push({
                kind: role === "user" ? "user" : "assistant",
                id: `h-${m.seq}`,
                text,
              });
            }
            if (items.length) {
              updateDetail(id, (d) => (d.items.length ? d : { ...d, items }));
            }
          })
          .catch(() => undefined);
      }
    },
    [data.details, data.sessions, online, setActiveId, setActiveSpaceId, setPanelTab, setView, updateDetail],
  );

  const newChat = useCallback(() => {
    const id = uid("s");
    setData((prev) => ({
      ...prev,
      sessions: [
        {
          id,
          title: t("sidebar.untitled"),
          topicId: null,
          status: "run" as const,
          updatedAt: Date.now(),
        },
        ...prev.sessions,
      ],
      details: { ...prev.details, [id]: { ...EMPTY_DETAIL, items: [] } },
    }));
    selectSession(id);
  }, [selectSession, setData, t]);

  const newSpace = useCallback(() => {
    setDialog({
      title: t("sidebar.newSpace"),
      initial: "",
      onSubmit: (name) => {
        if (!name) return;
        const id = uid("sp");
        setData((prev) => ({
          ...prev,
          spaces: [...prev.spaces, { id, name, color: "#3b66f5", icon: "box" as const }],
        }));
        setActiveSpaceId(id);
        setView("chat");
      },
    });
  }, [setActiveSpaceId, setData, setDialog, setView, t]);

  const sessionAction = useCallback(
    (id: string, action: "pin" | "rename" | "archive" | "delete" | `topic:${string}`) => {
      if (action.startsWith("topic:")) {
        const topicId = action.slice("topic:".length);
        const s = data.sessions.find((x) => x.id === id);
        const topic = data.topics.find((tp) => tp.id === topicId);
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((x) => (x.id === id ? { ...x, topicId } : x)),
        }));
        if (s?.daemonSessionId && topic) {
          void setSessionTopic(s.daemonSessionId, topic.name).catch(() => undefined);
        }
        return;
      }
      if (action === "rename") {
        const s = data.sessions.find((x) => x.id === id);
        setDialog({
          title: t("sidebar.rename"),
          initial: s?.title ?? "",
          onSubmit: (name) => {
            if (!name) return;
            setData((prev) => ({
              ...prev,
              sessions: prev.sessions.map((x) => (x.id === id ? { ...x, title: name } : x)),
            }));
            if (s?.daemonSessionId) {
              void renameSession(s.daemonSessionId, name).catch(() => undefined);
            }
          },
        });
        return;
      }
      if (action === "delete") {
        setDialog({
          title: t("sidebar.deleteConfirm"),
          confirmLabel: t("dialog.delete"),
          danger: true,
          onSubmit: () => sessionAction(id, "delete-confirmed" as never),
        });
        return;
      }
      if ((action as string) === "delete-confirmed") {
        const s = data.sessions.find((x) => x.id === id);
        if (s?.daemonSessionId) {
          void deleteSession(s.daemonSessionId).catch(() => undefined);
        }
      }
      setData((prev) => ({
        ...prev,
        sessions:
          (action as string) === "delete-confirmed"
            ? prev.sessions.filter((x) => x.id !== id)
            : prev.sessions.map((x) =>
                x.id === id
                  ? action === "pin"
                    ? { ...x, pinned: !x.pinned }
                    : { ...x, archived: true }
                  : x,
              ),
      }));
      if (((action as string) === "delete-confirmed" || action === "archive") && activeId === id) {
        selectSession(data.mainSessionId);
      }
    },
    [activeId, data.mainSessionId, data.sessions, data.topics, selectSession, setData, setDialog, t],
  );

  const decide = useCallback(
    async (itemId: string, approvalId: string, ok: boolean, fromSession?: string) => {
      const sessionId = fromSession ?? activeId;
      try {
        if (approvalId) {
          if (ok) await approveApproval(approvalId);
          else await denyApproval(approvalId);
        }
        updateDetail(sessionId, (det) => ({
          ...det,
          items: det.items.map((it) =>
            it.id === itemId && it.kind === "approval"
              ? { ...it, decided: ok ? ("approved" as const) : ("denied" as const) }
              : it,
          ),
          plan: det.plan
            ? {
                ...det.plan,
                waitingApproval: false,
                steps: det.plan.steps.map((s) =>
                  s.state === "doing"
                    ? { ...s, state: ok ? ("done" as const) : ("todo" as const) }
                    : s,
                ),
              }
            : det.plan,
          acceptance: det.acceptance.map((a) =>
            a.state === "wait"
              ? {
                  ...a,
                  state: ok ? ("pass" as const) : ("fail" as const),
                  evidence: ok ? t("approval.approved") : t("approval.rejected"),
                }
              : a,
          ),
        }));
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((x) =>
            x.id === sessionId ? { ...x, status: "done" as const } : x,
          ),
        }));
        setInbox((prev) => ({
          ...prev,
          approvals: prev.approvals.filter((a) => a.id !== approvalId),
        }));
      } catch (err) {
        appendItem(sessionId, {
          kind: "notice",
          id: uid("n"),
          text: t("chat.approvalFailed", { error: String(err) }),
        });
      }
    },
    [activeId, appendItem, setData, setInbox, t, updateDetail],
  );

  return { selectSession, newChat, newSpace, sessionAction, decide };
}
