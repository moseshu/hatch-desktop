import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  apiBase,
  approveApproval,
  createSession,
  deleteArtifact,
  deleteSession,
  denyApproval,
  getApproval,
  getArtifact,
  getSessionHistory,
  health,
  listArtifacts,
  listPendingApprovals,
  getUsage,
  listSessions,
  listQuestions,
  listTasks,
  listGoals,
  listFeed,
  renameSession,
  setSessionTopic,
  sendMessageStreaming,
  setToken,
} from "./api";
import { ChatItems } from "./components/Chat";
import { LibraryPage } from "./components/Library";
import { Dialog, type DialogSpec } from "./components/Dialog";
import { MemoryPage } from "./components/Memory";
import { DiscoverPage } from "./components/Discover";
import { HomePage, InboxPage, Onboarding, type InboxData } from "./components/Home";
import { Composer } from "./components/Composer";
import { Icon } from "./components/icons";
import { Palette, type PaletteAction } from "./components/Palette";
import { RightPanel } from "./components/RightPanel";
import { SettingsPage } from "./components/Settings";
import { Sidebar, type PendingItem } from "./components/Sidebar";
import { useI18n } from "./i18n";
import { loadData, saveData, uid } from "./store";
import type { AppData, ArtifactKind, ChatItem, PlanStep, SessionDetail, ToolStep } from "./types";

const EMPTY_DETAIL: SessionDetail = {
  items: [],
  acceptance: [],
  artifactIds: [],
  usedMemory: [],
};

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

/** daemon artifact kind -> UI kind */
function uiArtifactKind(kind: string): ArtifactKind {
  if (kind === "web" || kind === "html" || kind === "space") return "html";
  if (kind === "table" || kind === "spreadsheet") return "table";
  if (kind === "code") return "code";
  if (kind === "image") return "image";
  if (kind === "pdf") return "pdf";
  return "md";
}

/** Parse the daemon's rendered todo list (✓ done / ▶ doing / ○ pending). */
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

export default function App() {
  const { t } = useI18n();
  const [data, setData] = useState<AppData>(() => loadData());
  const [activeId, setActiveId] = useState<string>(
    () => localStorage.getItem("hatch_active_session") ?? "s-weekly",
  );
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [view, setView] = useState<"home" | "inbox" | "chat" | "settings" | "library" | "memory" | "discover" | "connectors">("home");
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 760);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [base, setBase] = useState("http://127.0.0.1:8787");
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<{ calls: number; tokens: number; costYuan: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [inbox, setInbox] = useState<InboxData>({ approvals: [], questions: [], tasks: [], goals: [], feed: [] });
  const [onboard, setOnboard] = useState(() => !localStorage.getItem("hatch_onboarded"));
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => saveData(data), [data]);
  useEffect(() => localStorage.setItem("hatch_active_session", activeId), [activeId]);

  const checkHealth = useCallback(() => {
    void health().then(setOnline);
  }, []);

  useEffect(() => {
    void apiBase().then(setBase);
    checkHealth();
    const timer = setInterval(checkHealth, 5000);
    return () => clearInterval(timer);
  }, [checkHealth]);

  const syncedRef = useRef(false);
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
          const known = new Set(
            prev.sessions.flatMap((x) => [x.id, x.daemonSessionId ?? ""]),
          );
          const fresh = sessions
            .filter((ds) => !known.has(ds.id))
            .map((ds) => ({
              id: ds.id,
              title: ds.title,
              topicId:
                prev.topics.find((tp) => tp.name === ds.topic)?.id ?? null,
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
              color: "#bf5b34",
              icon: "box" as const,
            }));
          const mainDetail = prev.details[prev.mainSessionId] ?? EMPTY_DETAIL;
          const knownApprovals = new Set(
            mainDetail.items.flatMap((it) =>
              it.kind === "approval" ? [it.approvalId] : [],
            ),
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
  }, [online]);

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

  const activeSession =
    data.sessions.find((s) => s.id === activeId) ?? data.sessions[0];
  const detail = data.details[activeSession.id] ?? EMPTY_DETAIL;
  const activeSpace = data.spaces.find((s) => s.id === activeSpaceId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [detail.items.length, activeId]);

  const pending = useMemo<PendingItem[]>(() => {
    const out: PendingItem[] = [];
    for (const s of data.sessions) {
      const d = data.details[s.id];
      if (!d) continue;
      for (const it of d.items) {
        if (it.kind === "approval" && !it.decided) {
          out.push({ sessionId: s.id, title: it.title, source: s.title });
        }
      }
    }
    return out;
  }, [data]);

  const updateDetail = useCallback(
    (sessionId: string, fn: (d: SessionDetail) => SessionDetail) => {
      setData((prev) => ({
        ...prev,
        details: {
          ...prev.details,
          [sessionId]: fn(prev.details[sessionId] ?? EMPTY_DETAIL),
        },
      }));
    },
    [],
  );

  const appendItem = useCallback(
    (sessionId: string, item: ChatItem) => {
      updateDetail(sessionId, (d) => ({ ...d, items: [...d.items, item] }));
    },
    [updateDetail],
  );

  function selectSession(id: string) {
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
            updateDetail(id, (d) =>
              d.items.length ? d : { ...d, items },
            );
          }
        })
        .catch(() => undefined);
    }
  }

  function newChat() {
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
  }

  function newSpace() {
    setDialog({
      title: t("sidebar.newSpace"),
      initial: "",
      onSubmit: (name) => {
        if (!name) return;
        const id = uid("sp");
        setData((prev) => ({
          ...prev,
          spaces: [
            ...prev.spaces,
            { id, name, color: "#bf5b34", icon: "box" as const },
          ],
        }));
        setActiveSpaceId(id);
        setView("chat");
      },
    });
  }

  function sessionAction(
    id: string,
    action: "pin" | "rename" | "archive" | "delete" | `topic:${string}`,
  ) {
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
  }

  async function ensureDaemonSession(sessionId: string): Promise<string> {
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
  }

  async function send(text: string) {
    const sessionId = activeSession.id;
    appendItem(sessionId, { kind: "user", id: uid("u"), text });
    setData((prev) => ({
      ...prev,
      sessions: prev.sessions.map((x) =>
        x.id === sessionId
          ? {
              ...x,
              status: "run" as const,
              updatedAt: Date.now(),
              title:
                x.title === t("sidebar.untitled") ? text.slice(0, 24) : x.title,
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

    setBusy(true);
    const assistantId = uid("a");
    const verifiedId = uid("v");
    const steps: ToolStep[] = [];
    let assistantText = "";
    try {
      const daemonId = await ensureDaemonSession(sessionId);
      await sendMessageStreaming(daemonId, text, uid("cm"), (e) => {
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
          appendItem(sessionId, {
            kind: "approval",
            id: itemId,
            approvalId,
            title: String(d.title ?? t("approval.needTitle")),
            summary: pretty(d.summary ?? d.description ?? d.payload ?? e.data),
          });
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
      });
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.map((x) =>
          x.id === sessionId ? { ...x, status: "done" as const, updatedAt: Date.now() } : x,
        ),
      }));
    } catch (err) {
      appendItem(sessionId, {
        kind: "notice",
        id: uid("n"),
        text: `${t("chat.requestFailed", { error: String(err) })} ${t("chat2.checkBeforeRetry")}`,
      });
    } finally {
      setBusy(false);
    }
  }

  function syncVerified(sessionId: string, verifiedId: string, steps: ToolStep[]) {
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
  }

  async function decide(itemId: string, approvalId: string, ok: boolean, fromSession?: string) {
    const sessionId = fromSession ?? activeSession.id;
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
            ? { ...a, state: ok ? ("pass" as const) : ("fail" as const), evidence: ok ? t("approval.approved") : t("approval.rejected") }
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
  }

  function openArtifact(id: string) {
    setPanelTab(id);
    setPanelOpen(true);
  }

  function paletteAction(a: PaletteAction) {
    setPaletteOpen(false);
    if (a.type === "session") selectSession(a.id);
    else if (a.type === "space") {
      setActiveSpaceId(a.id);
      setView("chat");
    } else if (a.type === "artifact") {
      selectSession(a.sessionId);
      openArtifact(a.id);
    } else if (a.id === "new-chat") newChat();
    else if (a.id === "panel") setPanelOpen((o) => !o);
    else if (a.id === "settings") setView("settings");
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && paletteOpen) {
        setPaletteOpen(false);
        return;
      }
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (k === "n") {
        e.preventDefault();
        newChat();
      } else if (k === "\\") {
        e.preventDefault();
        setSidebarOpen((o) => !o);
      } else if (k === ".") {
        e.preventDefault();
        setPanelOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function copyCmd() {
    try {
      await navigator.clipboard.writeText("hatch daemon run --api");
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="app">
      {view === "discover" || view === "connectors" ? (
        <DiscoverPage
          online={online === true}
          initialTab={view === "connectors" ? "connectors" : "feed"}
          onClose={() => setView("chat")}
        />
      ) : view === "memory" ? (
        <MemoryPage online={online === true} onClose={() => setView("chat")} />
      ) : view === "library" ? (
        <LibraryPage
          data={data}
          onClose={() => setView("chat")}
          onOpenSpace={(id) => {
            setActiveSpaceId(id);
            setView("chat");
          }}
          onDeleteArtifact={(id) => {
            setData((prev) => ({
              ...prev,
              artifacts: prev.artifacts.filter((a) => a.id !== id),
            }));
            void deleteArtifact(id).catch(() => undefined);
          }}
        />
      ) : view === "settings" ? (
        <SettingsPage
          online={online}
          apiBase={base}
          onSaveToken={(token) => {
            setToken(token);
            checkHealth();
          }}
          onClose={() => setView("chat")}
          onOpenMemory={() => setView("memory")}
          onOpenConnectors={() => setView("connectors")}
          usage={usage}
        />
      ) : (
        <>
      {sidebarOpen && (
        <Sidebar
          data={data}
          activeId={activeSession.id}
          activeSpaceId={activeSpaceId}
          pending={pending}
          online={online}
          userName="moses"
          onSelectSession={selectSession}
          onSelectSpace={(id) => {
            setActiveSpaceId(id);
            setView("chat");
          }}
          onNewChat={newChat}
          onNewSpace={newSpace}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenSettings={() => setView("settings")}
          onOpenArtifacts={() => setView("library")}
          onOpenMemory={() => setView("memory")}
          onOpenDiscover={() => setView("discover")}
          onOpenHome={() => { setActiveSpaceId(null); setView("home"); }}
          onOpenInbox={() => { setActiveSpaceId(null); setView("inbox"); }}
          view={view}
          onSessionAction={sessionAction}
        />
      )}

      <div className="center">
        <header className="topbar">
          <button
            className="icon-btn"
            title="⌘\"
            onClick={() => setSidebarOpen((o) => !o)}
          >
            <Icon name="sidebar" size={17} />
          </button>
          <div className="topbar-title">
            {view === "home" ? t("nav.home") : view === "inbox" ? t("nav.inbox") : activeSpace
                ? activeSpace.name
                : activeSession.id === data.mainSessionId
                  ? t("sidebar.mainChat")
                  : activeSession.title}
          </div>
          <button
            className={`icon-btn${panelOpen ? " active" : ""}`}
            title={`${t("panel.open")} ⌘.`}
            onClick={() => setPanelOpen((o) => !o)}
          >
            <Icon name="panel" size={17} />
          </button>
        </header>
        {busy && <div className="thinking-bar" />}

        {view === "home" ? (
          <HomePage data={data} inbox={inbox} online={online}
            onOpenInbox={() => setView("inbox")}
            onSelectSession={selectSession}
            onSelectSpace={(id) => { setActiveSpaceId(id); setView("chat"); }} />
        ) : view === "inbox" ? (
          <InboxPage inbox={inbox}
            localApprovals={Object.entries(data.details).flatMap(([sid, d]) =>
              d.items.flatMap((i) => i.kind === "approval" && !i.decided && !inbox.approvals.some((a) => a.id === i.approvalId)
                ? [{ sessionId: sid, itemId: i.id, approvalId: i.approvalId, title: i.title, summary: i.summary }] : []))}
            onDecide={async (sid, itemId, approvalId, ok) => { await decide(itemId, approvalId, ok, sid || undefined); }}
            onSelectSession={selectSession} />
        ) : activeSpace ? (
          <main className="space-view">
            {activeSpace.html ? (
              <iframe
                className="html-preview full"
                title={activeSpace.name}
                sandbox="allow-scripts"
                srcDoc={activeSpace.html}
              />
            ) : (
              <div className="empty">
                <h1>{activeSpace.name}</h1>
                <p className="empty-sub">{t("space.placeholder")}</p>
              </div>
            )}
          </main>
        ) : (
          <>
            <main className="chat">
              {online === false && (
                <div className="offline-banner">
                  <span>
                    {t("chat.offline")}。{t("chat.offlineHint")}
                  </span>
                  <code>hatch daemon run --api</code>
                  <button className="copy-btn" onClick={() => void copyCmd()}>
                    {copied ? t("chat.copied") : t("chat.copy")}
                  </button>
                  <button className="copy-btn" onClick={checkHealth}>
                    {t("chat.reconnect")}
                  </button>
                </div>
              )}
              {detail.items.length === 0 && (
                <div className="empty">
                  <h1>{t("chat.emptyTitle")}</h1>
                  <p className="empty-sub">{t("chat.emptySub")}</p>
                </div>
              )}
              <ChatItems
                items={detail.items}
                artifacts={data.artifacts}
                onOpenArtifact={openArtifact}
                onDecide={(itemId, approvalId, ok) => void decide(itemId, approvalId, ok)}
                onEditApproval={(item) => {
                  if (item.artifactId) openArtifact(item.artifactId);
                  else setPanelOpen(true);
                }}
              />
              <div ref={bottomRef} />
            </main>
            <Composer plan={detail.plan} busy={busy} onSend={(text) => void send(text)} />
          </>
        )}
      </div>

      {panelOpen && view === "chat" && !activeSpace && (
        <RightPanel
          session={activeSession}
          detail={detail}
          artifacts={data.artifacts}
          tab={panelTab}
          onTab={setPanelTab}
          onClose={() => setPanelOpen(false)}
          usage={usage}
        />
      )}

        </>
      )}

      <nav className="bottom-nav">
        <button className={view === "home" ? "sel" : ""} onClick={() => setView("home")}>{t("nav.home")}</button>
        <button className={view === "chat" ? "sel" : ""} onClick={() => selectSession(data.mainSessionId)}>{t("nav.chat")}</button>
        <button className={view === "inbox" ? "sel" : ""} onClick={() => setView("inbox")}>{t("nav.tasks")}{pending.length > 0 ? ` · ${pending.length}` : ""}</button>
        <button className={view === "settings" ? "sel" : ""} onClick={() => setView("settings")}>{t("nav.me")}</button>
      </nav>
      {onboard && <Onboarding online={online} onDone={() => setOnboard(false)} />}
      {dialog && <Dialog spec={dialog} onClose={() => setDialog(null)} />}
      {paletteOpen && (
        <Palette data={data} onClose={() => setPaletteOpen(false)} onAction={paletteAction} />
      )}
    </div>
  );
}
