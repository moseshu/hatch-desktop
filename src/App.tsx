import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  apiBase,
  approveApproval,
  deleteArtifact,
  deleteSession,
  denyApproval,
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
  setToken,
} from "./api";
import { ChatItems } from "./components/Chat";
import { LibraryPage } from "./components/Library";
import { Dialog, type DialogSpec } from "./components/Dialog";
import { MemoryPage } from "./components/Memory";
import { DiscoverPage } from "./components/Discover";
import { InboxPage, Onboarding, type InboxData } from "./components/Home";
import { TodayView } from "./features/today/TodayView";
import { Composer } from "./components/Composer";
import { Icon } from "./components/icons";
import { Palette, type PaletteAction } from "./components/Palette";
import { RightPanel } from "./components/RightPanel";
import { SettingsPage } from "./components/Settings";
import { Sidebar, type PendingItem } from "./components/Sidebar";
import { Toast, useToast } from "./components/Toast";
import { useChatStream } from "./hooks/useChatStream";
import { useLayoutGuard } from "./hooks/useLayoutGuard";
import { useShortcuts } from "./hooks/useShortcuts";
import { useI18n } from "./i18n";
import { loadData, saveData, uid } from "./store";
import type { AppData, ArtifactKind, ChatItem, SessionDetail } from "./types";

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

/** daemon artifact kind -> UI kind */
function uiArtifactKind(kind: string): ArtifactKind {
  if (kind === "web" || kind === "html" || kind === "space") return "html";
  if (kind === "table" || kind === "spreadsheet") return "table";
  if (kind === "code") return "code";
  if (kind === "image") return "image";
  if (kind === "pdf") return "pdf";
  return "md";
}

export default function App() {
  const { t } = useI18n();
  const [data, setData] = useState<AppData>(() => loadData());
  const [activeId, setActiveId] = useState<string>(
    () => localStorage.getItem("hatch_active_session") ?? "s-weekly",
  );
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [view, setView] = useState<"home" | "inbox" | "chat" | "settings" | "library" | "memory" | "discover" | "connectors">("home");
  const layout = useLayoutGuard();
  const [panelTab, setPanelTab] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [base, setBase] = useState("http://127.0.0.1:8787");
  const [usage, setUsage] = useState<{ calls: number; tokens: number; costYuan: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [inbox, setInbox] = useState<InboxData>({ approvals: [], questions: [], tasks: [], goals: [], feed: [] });
  const [onboard, setOnboard] = useState(() => !localStorage.getItem("hatch_onboarded"));
  const toast = useToast();
  const bottomRef = useRef<HTMLDivElement>(null);
  const platform = window.hatch?.platform ?? "web";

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

  const { busy, send, stop } = useChatStream({
    data,
    online,
    t,
    setData,
    updateDetail,
    appendItem,
    onToast: toast.show,
  });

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
    layout.openPanel();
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
    else if (a.id === "panel") layout.togglePanel();
    else if (a.id === "settings") setView("settings");
  }

  useShortcuts({
    paletteOpen,
    onClosePalette: () => setPaletteOpen(false),
    onTogglePalette: () => setPaletteOpen((o) => !o),
    onNewChat: newChat,
    onToggleSidebar: layout.toggleSidebar,
    onTogglePanel: layout.togglePanel,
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

  const appClass = [
    "app",
    platform === "darwin" ? "is-mac" : platform === "win32" ? "is-win" : "",
    !layout.sidebarOpen ? "side-closed" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={appClass}>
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
      {layout.sidebarOpen && (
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
            onClick={layout.toggleSidebar}
          >
            <Icon name="sidebar" size={17} />
          </button>
          <div className="topbar-title">
            {view === "home" ? t("today.nav") : view === "inbox" ? t("nav.inbox") : activeSpace
                ? activeSpace.name
                : activeSession.id === data.mainSessionId
                  ? t("today.nav")
                  : activeSession.title}
          </div>
          <button
            className={`icon-btn${layout.panelOpen ? " active" : ""}`}
            title={`${t("panel.open")} ⌘.`}
            onClick={layout.togglePanel}
          >
            <Icon name="panel" size={17} />
          </button>
        </header>

        {view === "home" ? (
          <>
            <TodayView
              data={data}
              inbox={inbox}
              online={online}
              mainDetail={data.details[data.mainSessionId] ?? EMPTY_DETAIL}
              userName="Moses"
              onDecide={async (sid, itemId, approvalId, ok) => {
                await decide(itemId, approvalId, ok, sid || undefined);
              }}
              onSelectSession={selectSession}
              onOpenArtifact={(artifact) => {
                setActiveId(artifact.sessionId);
                openArtifact(artifact.id);
              }}
              onEditApproval={(item) => {
                if (item.artifactId) openArtifact(item.artifactId);
                else layout.openPanel();
              }}
              onToast={toast.show}
            />
            <Composer
              plan={(data.details[data.mainSessionId] ?? EMPTY_DETAIL).plan}
              busy={busy}
              onSend={(text) => void send(data.mainSessionId, text)}
              onStop={stop}
            />
          </>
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
                  else layout.openPanel();
                }}
                onToast={toast.show}
              />
              <div ref={bottomRef} />
            </main>
            <Composer
              plan={detail.plan}
              busy={busy}
              onSend={(text) => void send(activeSession.id, text)}
              onStop={stop}
            />
          </>
        )}
      </div>

      {layout.panelOpen && (view === "chat" || view === "home") && !activeSpace && (
        <RightPanel
          session={activeSession}
          detail={detail}
          artifacts={data.artifacts}
          tab={panelTab}
          onTab={setPanelTab}
          onClose={() => layout.setPanelOpen(false)}
          usage={usage}
          width={layout.panelWidth}
          dragging={layout.dragging}
          onResizeStart={layout.startResize}
          onToast={toast.show}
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
      <Toast message={toast.message} />
    </div>
  );
}
