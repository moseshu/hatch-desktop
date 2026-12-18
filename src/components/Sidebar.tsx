import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { AppData, Session } from "../types";
import { Icon, IconChip } from "./icons";

/** Sessions shown per topic before the in-group "show earlier" fold. */
const VISIBLE_PER_TOPIC = 3;

export interface PendingItem {
  sessionId: string;
  title: string;
  source: string;
}

interface Props {
  data: AppData;
  activeId: string;
  activeSpaceId: string | null;
  pending: PendingItem[];
  online: boolean | null;
  userName: string;
  onSelectSession: (id: string) => void;
  onSelectSpace: (id: string) => void;
  onNewChat: () => void;
  onNewSpace: () => void;
  onOpenPalette: () => void;
  onOpenSettings: () => void;
  onOpenArtifacts: () => void;
  onOpenMemory: () => void;
  onOpenDiscover: () => void;
  onOpenHome: () => void;
  onOpenInbox: () => void;
  view: string;
  onSessionAction: (id: string, action: "pin" | "rename" | "archive" | "delete" | `topic:${string}`) => void;
}

export function Sidebar(p: Props) {
  const { t, fmtRelative } = useI18n();
  const [closedTopics, setClosedTopics] = useState<Record<string, boolean>>({});
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const main = p.data.sessions.find((s) => s.id === p.data.mainSessionId);
  const mainPending = p.pending.length > 0;

  function sessionRow(s: Session) {
    const active = s.id === p.activeId && !p.activeSpaceId;
    return (
      <div key={s.id} className="session-item">
        <div
          className={`session-row${active ? " active" : ""}`}
          onClick={() => p.onSelectSession(s.id)}
        >
          {s.pinned && <Icon name="pin" size={13} className="pin-mark" />}
          <span className={`sdot ${s.status}`} />
          <span className="ttl">{s.title}</span>
          <span className="when">{fmtRelative(s.updatedAt)}</span>
          <button
            className="dots"
            title={t("sidebar.more")}
            onClick={(e) => {
              e.stopPropagation();
              setMenuFor(menuFor === s.id ? null : s.id);
            }}
          >
            ···
          </button>
        </div>
        {menuFor === s.id && (
          <div className="ctx-menu" ref={menuRef}>
            <button onClick={() => { setMenuFor(null); p.onSessionAction(s.id, "pin"); }}>
              <Icon name="pin" size={14} /> {s.pinned ? t("sidebar.unpin") : t("sidebar.pin")}
            </button>
            <button onClick={() => { setMenuFor(null); p.onSessionAction(s.id, "rename"); }}>
              <Icon name="pen" size={14} /> {t("sidebar.rename")}
            </button>
            {p.data.topics
              .filter((topic) => topic.id !== s.topicId)
              .map((topic) => (
                <button
                  key={topic.id}
                  onClick={() => { setMenuFor(null); p.onSessionAction(s.id, `topic:${topic.id}`); }}
                >
                  <Icon name={topic.icon} size={14} /> {t("sidebar.moveTo", { topic: topic.name })}
                </button>
              ))}
            <button onClick={() => { setMenuFor(null); p.onSessionAction(s.id, "archive"); }}>
              <Icon name="archive" size={14} /> {t("sidebar.archive")}
            </button>
            <button
              className="danger"
              onClick={() => { setMenuFor(null); p.onSessionAction(s.id, "delete"); }}
            >
              <Icon name="trash" size={14} /> {t("sidebar.delete")}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <aside className="sidebar">
      <div className="brand-row">
        <div className="brand">Hatch</div>
        <button className="plus-btn" title={t("sidebar.newChat")} onClick={p.onNewChat}>
          ＋
        </button>
      </div>

      <button className="cmdk" onClick={p.onOpenPalette}>
        <Icon name="search" size={15} />
        <span>{t("sidebar.search")}</span>
        <kbd>⌘K</kbd>
      </button>

      <button className={`main-chat${p.view === "home" ? " active" : ""}`} onClick={p.onOpenHome}>
        <Icon name="box" size={16} /><span>{t("nav.home")}</span>
      </button>
      <button className={`main-chat${p.view === "inbox" ? " active" : ""}`} onClick={p.onOpenInbox}>
        <Icon name="clipboard" size={16} /><span>{t("nav.inbox")}</span>
        {p.pending.length > 0 && <span className="amber-dot" />}
      </button>

      {p.pending.length > 0 && (
        <div className="needs">
          <div className="side-title">{t("sidebar.needsYou")}</div>
          {p.pending.map((item) => (
            <button
              key={item.sessionId + item.title}
              className="needs-item"
              onClick={() => p.onSelectSession(item.sessionId)}
            >
              <span className="needs-t">{item.title}</span>
              <span className="needs-s">
                {t("sidebar.waitingApproval")} · {item.source}
              </span>
            </button>
          ))}
        </div>
      )}

      {main && (
        <button
          className={`main-chat${p.activeId === main.id && !p.activeSpaceId ? " active" : ""}`}
          onClick={() => p.onSelectSession(main.id)}
        >
          <Icon name="chat" size={16} />
          <span>{t("sidebar.mainChat")}</span>
          {mainPending && <span className="amber-dot" />}
        </button>
      )}

      <div className="sessions">
        {p.data.sessions
          .filter((s) => !s.topicId && s.id !== p.data.mainSessionId && !s.archived)
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .map(sessionRow)}
        {p.data.topics.map((topic) => {
          const list = p.data.sessions
            .filter((s) => s.topicId === topic.id && !s.archived)
            .sort((a, b) =>
              a.pinned === b.pinned ? b.updatedAt - a.updatedAt : a.pinned ? -1 : 1,
            );
          if (list.length === 0) return null;
          const closed = closedTopics[topic.id];
          const expanded = expandedTopics[topic.id];
          const visible = expanded ? list : list.slice(0, VISIBLE_PER_TOPIC);
          const hidden = list.length - VISIBLE_PER_TOPIC;
          return (
            <div key={topic.id} className={`topic${closed ? " closed" : ""}`}>
              <button
                className="topic-head"
                onClick={() =>
                  setClosedTopics((prev) => ({ ...prev, [topic.id]: !prev[topic.id] }))
                }
              >
                <IconChip icon={topic.icon} color={topic.color} />
                <span>{topic.name}</span>
                <span className="cnt">{list.length}</span>
                <span className="chev">▾</span>
              </button>
              {!closed && (
                <div className="topic-body">
                  {visible.map(sessionRow)}
                  {hidden > 0 && (
                    <button
                      className="more-btn"
                      onClick={() =>
                        setExpandedTopics((prev) => ({
                          ...prev,
                          [topic.id]: !prev[topic.id],
                        }))
                      }
                    >
                      {expanded
                        ? `${t("sidebar.showLess")} ▾`
                        : `${t("sidebar.showEarlier", { n: hidden })} ▸`}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <div className="spaces">
          <div className="side-title spaces-title">
            <span>{t("sidebar.spaces")}</span>
            <button className="plus-btn small" title={t("sidebar.newSpace")} onClick={p.onNewSpace}>
              ＋
            </button>
          </div>
          {p.data.spaces.map((sp) => (
            <button
              key={sp.id}
              className={`space-row${p.activeSpaceId === sp.id ? " active" : ""}`}
              onClick={() => p.onSelectSpace(sp.id)}
            >
              <IconChip icon={sp.icon} color={sp.color} />
              <span className="ttl">{sp.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="side-foot">
        <div className={`avatar${p.online ? " online" : ""}`}>M</div>
        <div className="user-name">{p.userName}</div>
        <div className="side-icons">
          <button className="icon-btn" title={t("sidebar.artifacts")} onClick={p.onOpenArtifacts}>
            <Icon name="box" size={17} />
          </button>
          <button className="icon-btn" title={t("sidebar.discover")} onClick={p.onOpenDiscover}>
            <Icon name="megaphone" size={17} />
          </button>
          <button className="icon-btn" title={t("sidebar.memory")} onClick={p.onOpenMemory}>
            <Icon name="book" size={17} />
          </button>
          <button className="icon-btn" title={t("sidebar.settings")} onClick={p.onOpenSettings}>
            <Icon name="sliders" size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
