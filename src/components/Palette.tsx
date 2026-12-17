import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { AppData } from "../types";

export type PaletteAction =
  | { type: "session"; id: string }
  | { type: "artifact"; id: string; sessionId: string }
  | { type: "space"; id: string }
  | { type: "command"; id: "new-chat" | "panel" | "settings" };

interface Entry {
  group: string;
  title: string;
  sub: string;
  action: PaletteAction;
}

interface Props {
  data: AppData;
  onClose: () => void;
  onAction: (a: PaletteAction) => void;
}

/** ⌘K command palette: search sessions, artifacts, spaces, commands.
 *  Archived sessions remain findable here (design §3). */
export function Palette({ data, onClose, onAction }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const topicName = (id: string | null) =>
      data.topics.find((x) => x.id === id)?.name ?? "";
    const all: Entry[] = [
      ...data.sessions.map((s) => ({
        group: t("palette.sessions"),
        title: s.id === data.mainSessionId ? t("sidebar.mainChat") : s.title,
        sub: topicName(s.topicId),
        action: { type: "session", id: s.id } as PaletteAction,
      })),
      ...data.artifacts.map((a) => ({
        group: t("palette.artifacts"),
        title: a.title,
        sub: `${a.kind.toUpperCase()} · ${a.size}${a.verified ? ` · ${t("panel.verified")}` : ""}`,
        action: { type: "artifact", id: a.id, sessionId: a.sessionId } as PaletteAction,
      })),
      ...data.spaces.map((sp) => ({
        group: t("palette.spaces"),
        title: sp.name,
        sub: "",
        action: { type: "space", id: sp.id } as PaletteAction,
      })),
      { group: t("palette.commands"), title: t("palette.newChat"), sub: "⌘N", action: { type: "command", id: "new-chat" } },
      { group: t("palette.commands"), title: t("palette.openPanel"), sub: "⌘.", action: { type: "command", id: "panel" } },
      { group: t("palette.commands"), title: t("palette.openSettings"), sub: "", action: { type: "command", id: "settings" } },
    ];
    const q = query.trim().toLowerCase();
    return q
      ? all.filter((e) => `${e.title} ${e.sub} ${e.group}`.toLowerCase().includes(q))
      : all;
  }, [data, query, t]);

  useEffect(() => setSel(0), [query]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, entries.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter" && entries[sel]) {
      onAction(entries[sel].action);
    }
  }

  let lastGroup = "";
  return (
    <div className="palette-mask" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette">
        <input
          ref={inputRef}
          value={query}
          placeholder={t("palette.placeholder")}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKey}
        />
        <div className="palette-results">
          {entries.length === 0 && <div className="pal-group">{t("palette.noResult")}</div>}
          {entries.map((e, i) => {
            const head = e.group !== lastGroup ? e.group : null;
            lastGroup = e.group;
            return (
              <div key={i}>
                {head && <div className="pal-group">{head}</div>}
                <button
                  className={`pal-item${i === sel ? " sel" : ""}`}
                  onMouseEnter={() => setSel(i)}
                  onClick={() => onAction(e.action)}
                >
                  <span className="pal-title">{e.title}</span>
                  <span className="pal-sub">{e.sub}</span>
                </button>
              </div>
            );
          })}
        </div>
        <div className="palette-foot">{t("palette.hint")}</div>
      </div>
    </div>
  );
}
