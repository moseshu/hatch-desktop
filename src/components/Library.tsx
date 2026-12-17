import { useState } from "react";
import { listShares, shareArtifact, shareUrl } from "../api";
import { useI18n } from "../i18n";
import type { AppData } from "../types";
import { Icon, IconChip } from "./icons";
import { ArtifactPreview } from "./RightPanel";

interface Props {
  data: AppData;
  onClose: () => void;
  onOpenSpace: (id: string) => void;
  onDeleteArtifact?: (id: string) => void;
}

const KIND_ICON: Record<string, string> = {
  md: "file",
  html: "panel",
  table: "clipboard",
  code: "name",
  image: "image",
  pdf: "file",
  file: "file",
};

/** Library (design §15.2): every artifact and space in one place,
 *  searchable, with in-page preview. Full-window like Settings. */
export function LibraryPage({ data, onClose, onOpenSpace, onDeleteArtifact }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("hatch_pinned_artifacts") ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  const togglePin = (id: string) => {
    const next = pinned.includes(id) ? pinned.filter((x) => x !== id) : [...pinned, id];
    setPinned(next);
    try {
      localStorage.setItem("hatch_pinned_artifacts", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const q = query.trim().toLowerCase();
  const artifacts = data.artifacts
    .filter((a) => !q || a.title.toLowerCase().includes(q))
    .sort((a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)));
  const spaces = data.spaces.filter(
    (s) => !q || s.name.toLowerCase().includes(q),
  );
  const selected = data.artifacts.find((a) => a.id === selectedId);

  return (
    <div className="settings-page">
      <nav className="set-nav">
        <button className="set-back" onClick={onClose}>
          ← {t("library.back")}
        </button>
        <div className="set-search">
          <Icon name="search" size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("library.search")}
          />
        </div>
        <div className="set-nav-group">{t("library.title")}</div>
        <button className="sel">
          <Icon name="box" size={16} /> {t("library.artifacts")}
        </button>
      </nav>

      <div className="set-body">
        <div className="set-inner lib-inner">
          {selected ? (
            <>
              <button className="set-back" onClick={() => setSelectedId(null)}>
                ← {t("library.back")}
              </button>
              <h3>{selected.title}</h3>
              <div className="preview-sub">
                {selected.kind.toUpperCase()} · {selected.size}
                {selected.verified ? ` · ${t("panel.verified")}` : ""}
              </div>
              <ArtifactPreview artifact={selected} />
            </>
          ) : (
            <>
              <h3>{t("library.title")}</h3>
              {spaces.length > 0 && (
                <>
                  <div className="lib-group">{t("library.spaces")}</div>
                  <div className="lib-grid">
                    {spaces.map((s) => (
                      <button
                        key={s.id}
                        className="lib-card"
                        onClick={() => onOpenSpace(s.id)}
                      >
                        <IconChip icon={s.icon} color={s.color} />
                        <span className="lib-card-title">{s.name}</span>
                        <span className="lib-card-sub">{t("library.spaces")}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="lib-group">{t("library.artifacts")}</div>
              {artifacts.length === 0 ? (
                <p className="notice">{t("library.empty")}</p>
              ) : (
                <div className="lib-grid">
                  {artifacts.map((a) => (
                    <div key={a.id} className="lib-card-wrap">
                    <button
                      className="lib-card"
                      onClick={() => setSelectedId(a.id)}
                    >
                      <span className="lib-kind">
                        <Icon name={KIND_ICON[a.kind] ?? "file"} size={18} />
                      </span>
                      <span className="lib-card-title">{a.title}</span>
                      <span className="lib-card-sub">
                        {pinned.includes(a.id) ? "📌 " : ""}
                        {a.kind.toUpperCase()} · {a.size}
                        {a.verified ? ` · ✓ ${t("panel.verified")}` : ""}
                      </span>
                    </button>
                    <button
                      className="icon-btn lib-menu-btn"
                      title="···"
                      onClick={() => setMenuId(menuId === a.id ? null : a.id)}
                    >
                      ···
                    </button>
                    {menuId === a.id && (
                      <div className="lib-menu">
                        <button onClick={() => { togglePin(a.id); setMenuId(null); }}>
                          {pinned.includes(a.id) ? t("library.unpin") : t("library.pin")}
                        </button>
                        <button
                          onClick={() => {
                            const blob = new Blob([a.content ?? ""], { type: "text/plain" });
                            const link = document.createElement("a");
                            link.href = URL.createObjectURL(blob);
                            link.download = a.title;
                            link.click();
                            URL.revokeObjectURL(link.href);
                            setMenuId(null);
                          }}
                        >
                          {t("library.download")}
                        </button>
                        <button
                          onClick={() => {
                            setMenuId(null);
                            void (async () => {
                              try {
                                const shares = await listShares(a.id);
                                const active = shares.find((x) => !x.revoked);
                                if (active) {
                                  await navigator.clipboard.writeText(await shareUrl(active.id));
                                } else {
                                  await shareArtifact(a.id);
                                  window.alert(t("library.sharePending"));
                                }
                              } catch {
                                window.alert(t("library.sharePending"));
                              }
                            })();
                          }}
                        >
                          {t("library.share")}
                        </button>
                        <button
                          className="danger"
                          onClick={() => { onDeleteArtifact?.(a.id); setMenuId(null); }}
                        >
                          {t("library.delete")}
                        </button>
                      </div>
                    )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
