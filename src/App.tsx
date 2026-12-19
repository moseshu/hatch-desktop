import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteArtifact, setToken } from "./api";
import { ChatItems } from "./components/Chat";
import { Composer } from "./components/Composer";
import { Dialog, type DialogSpec } from "./components/Dialog";
import { DiscoverPage } from "./components/Discover";
import { InboxPage, Onboarding } from "./components/Home";
import { Icon } from "./components/icons";
import { LibraryPage } from "./components/Library";
import { MemoryPage } from "./components/Memory";
import { OfflineBanner } from "./components/OfflineBanner";
import { Palette, type PaletteAction } from "./components/Palette";
import { RightPanel } from "./components/RightPanel";
import { SettingsPage } from "./components/Settings";
import { Sidebar, type PendingItem } from "./components/Sidebar";
import { Toast, useToast } from "./components/Toast";
import { TodayView } from "./features/today/TodayView";
import { useChatStream } from "./hooks/useChatStream";
import { useDaemonSync } from "./hooks/useDaemonSync";
import { useLayoutGuard } from "./hooks/useLayoutGuard";
import { useSessionActions } from "./hooks/useSessionActions";
import { useShortcuts } from "./hooks/useShortcuts";
import { useI18n } from "./i18n";
import { loadData, saveData } from "./store";
import type { AppData, ChatItem, SessionDetail } from "./types";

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

export default function App() {
  const { t } = useI18n();
  const [data, setData] = useState<AppData>(() => loadData());
  const [activeId, setActiveId] = useState<string>(
    () => localStorage.getItem("hatch_active_session") ?? "s-weekly",
  );
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [view, setView] = useState<AppView>("home");
  const [panelTab, setPanelTab] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [onboard, setOnboard] = useState(() => !localStorage.getItem("hatch_onboarded"));

  const layout = useLayoutGuard();
  const toast = useToast();
  const bottomRef = useRef<HTMLDivElement>(null);
  const platform = window.hatch?.platform ?? "web";

  useEffect(() => saveData(data), [data]);
  useEffect(() => localStorage.setItem("hatch_active_session", activeId), [activeId]);

  const { online, base, usage, inbox, setInbox, checkHealth } = useDaemonSync({
    view,
    t,
    setData,
  });

  const activeSession = data.sessions.find((s) => s.id === activeId) ?? data.sessions[0];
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

  const { selectSession, newChat, newSpace, sessionAction, decide } = useSessionActions({
    data,
    activeId: activeSession.id,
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
  });

  const { busy, send, stop } = useChatStream({
    data,
    online,
    t,
    setData,
    updateDetail,
    appendItem,
    onToast: toast.show,
  });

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

  useEffect(() => {
    const offQuick = window.hatch?.onQuickPrompt?.((text) => {
      setActiveSpaceId(null);
      setView("home");
      void send(data.mainSessionId, text);
    });
    const offFocus = window.hatch?.onFocusSession?.((sid) => {
      if (sid === data.mainSessionId) {
        setActiveSpaceId(null);
        setView("home");
      } else {
        selectSession(sid);
      }
    });
    return () => {
      offQuick?.();
      offFocus?.();
    };
  }, [data.mainSessionId, selectSession, send]);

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
              onOpenHome={() => {
                setActiveSpaceId(null);
                setView("home");
              }}
              onOpenInbox={() => {
                setActiveSpaceId(null);
                setView("inbox");
              }}
              view={view}
              onSessionAction={sessionAction}
            />
          )}

          <div className="center">
            <header className="topbar">
              <button className="icon-btn" title="⌘\" onClick={layout.toggleSidebar}>
                <Icon name="sidebar" size={17} />
              </button>
              <div className="topbar-title">
                {view === "home"
                  ? t("today.nav")
                  : view === "inbox"
                    ? t("nav.inbox")
                    : activeSpace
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
              <InboxPage
                inbox={inbox}
                localApprovals={Object.entries(data.details).flatMap(([sid, d]) =>
                  d.items.flatMap((i) =>
                    i.kind === "approval" &&
                    !i.decided &&
                    !inbox.approvals.some((a) => a.id === i.approvalId)
                      ? [
                          {
                            sessionId: sid,
                            itemId: i.id,
                            approvalId: i.approvalId,
                            title: i.title,
                            summary: i.summary,
                          },
                        ]
                      : [],
                  ),
                )}
                onDecide={async (sid, itemId, approvalId, ok) => {
                  await decide(itemId, approvalId, ok, sid || undefined);
                }}
                onSelectSession={selectSession}
              />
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
                  {online === false && <OfflineBanner onReconnect={checkHealth} />}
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
        <button className={view === "home" ? "sel" : ""} onClick={() => setView("home")}>
          {t("today.nav")}
        </button>
        <button
          className={view === "chat" ? "sel" : ""}
          onClick={() => selectSession(data.mainSessionId)}
        >
          {t("nav.chat")}
        </button>
        <button className={view === "inbox" ? "sel" : ""} onClick={() => setView("inbox")}>
          {t("nav.tasks")}
          {pending.length > 0 ? ` · ${pending.length}` : ""}
        </button>
        <button className={view === "settings" ? "sel" : ""} onClick={() => setView("settings")}>
          {t("nav.me")}
        </button>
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
