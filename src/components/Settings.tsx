import { useState, type ReactNode } from "react";
import { AVAILABLE_LOCALES, useI18n, type LocalePref } from "../i18n";
import { listConnectors } from "../api";
import { Icon } from "./icons";

type Pane = "general" | "assistant" | "permissions" | "connection" | "privacy" | "about";

interface Props {
  online: boolean | null;
  apiBase: string;
  onSaveToken: (token: string) => void;
  onClose: () => void;
  onOpenMemory: () => void;
  onOpenConnectors: () => void;
  usage?: { calls: number; tokens: number; costYuan: number } | null;
}

function persisted<T>(key: string, fallback: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`hatch_setting_${key}`);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  });
  const set = (v: T) => {
    setValue(v);
    try {
      localStorage.setItem(`hatch_setting_${key}`, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  };
  return [value, set];
}

interface Row {
  title: string;
  hint?: string;
  control: ReactNode;
}

/**
 * Settings, Codex-style full page (design §11): the whole window
 * switches, left nav carries back + search + grouped categories,
 * right side is label + one-line hint + control on the right.
 * Search matches rows across every category.
 */
export function SettingsPage({ online, apiBase, onSaveToken, onClose, onOpenMemory, onOpenConnectors, usage }: Props) {
  const { t, pref, setPref } = useI18n();
  const [pane, setPane] = useState<Pane>("general");
  const [langPicker, setLangPicker] = useState(false);
  const [query, setQuery] = useState("");
  const [tokenInput, setTokenInput] = useState("");
  const [switches, setSwitches] = persisted("switches", { notify: true, proactive: true });
  const [approvalMode, setApprovalMode] = persisted<"ask" | "auto">("approvalMode", "auto");
  const [startup, setStartup] = persisted<"main" | "last">("startup", "main");
  const [replyLang, setReplyLang] = persisted("replyLang", "follow");
  const [reasoning, setReasoning] = persisted("reasoning", "low");
  const [assistantName, setAssistantName] = persisted("assistantName", "Hatch");
  const [editingName, setEditingName] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [connectors, setConnectors] = useState<string[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const nav: { id: Pane; icon: string; label: string }[] = [
    { id: "general", icon: "sliders", label: t("settings.general") },
    { id: "assistant", icon: "sparkles", label: t("settings.assistant") },
    { id: "permissions", icon: "shield", label: t("settings.permissions") },
    { id: "connection", icon: "link", label: t("settings.connection") },
    { id: "privacy", icon: "lock", label: t("settings.privacy") },
    { id: "about", icon: "info", label: t("settings.about") },
  ];

  function seg<T extends string>(
    value: T,
    set: (v: T) => void,
    options: { value: T; label: string }[],
  ) {
    return (
      <div className="seg">
        {options.map((o) => (
          <button
            key={o.value}
            className={value === o.value ? "sel" : ""}
            onClick={() => set(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  function toggle(key: keyof typeof switches) {
    return (
      <button
        className={`switch${switches[key] ? " on" : ""}`}
        aria-pressed={switches[key]}
        onClick={() => setSwitches({ ...switches, [key]: !switches[key] })}
      />
    );
  }

  const sections: Record<Pane, Row[]> = {
    general: [
      {
        title: t("settings.language"),
        hint: t("settings.languageHint"),
        control: (
          <button className="lang-entry" onClick={() => setLangPicker(true)}>
            {pref === "system"
              ? t("settings.followSystem")
              : (AVAILABLE_LOCALES.find((l) => l.tag === pref)?.name ?? pref)}
            <span className="chev">›</span>
          </button>
        ),
      },
      { title: t("settings.appearance"), hint: t("settings.appearanceHint"), control: <span className="val">{t("settings.light")}</span> },
      {
        title: t("settings.startup"),
        control: seg(startup, setStartup, [
          { value: "main", label: t("settings.startupMain") },
          { value: "last", label: t("settings.startupLast") },
        ]),
      },
      { title: t("settings.notify"), hint: t("settings.notifyHint"), control: toggle("notify") },
      { title: t("settings.quietHours"), hint: t("settings.quietHoursHint"), control: <span className="val">23:00 – 08:00</span> },
      { title: t("settings.shortcuts"), hint: t("settings.shortcutsHint"), control: null },
    ],
    assistant: [
      {
        title: t("settings.assistantName"),
        control: editingName ? (
          <span className="token-box">
            <input
              autoFocus
              defaultValue={assistantName}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setAssistantName((e.target as HTMLInputElement).value.trim() || "Hatch");
                  setEditingName(false);
                }
              }}
            />
            <button className="btn" onClick={() => setEditingName(false)}>
              {t("settings.save")}
            </button>
          </span>
        ) : (
          <>
            <span className="val">{assistantName}</span>
            <button className="btn" onClick={() => setEditingName(true)}>
              {t("settings.edit")}
            </button>
          </>
        ),
      },
      {
        title: t("settings.replyLanguage"),
        hint: t("settings.replyLanguageHint"),
        control: seg(replyLang, setReplyLang, [
          { value: "follow", label: t("settings.followQuestion") },
          ...AVAILABLE_LOCALES.map((l) => ({ value: l.tag, label: l.name })),
        ]),
      },
      { title: t("settings.proactive"), hint: t("settings.proactiveHint"), control: toggle("proactive") },
      {
        title: t("settings.digestTime"),
        control: <span className="val">{t("settings.digestDaily", { time: "10:00" })}</span>,
      },
      {
        title: t("settings.memoryEntry"),
        hint: t("settings.memoryEntryHint"),
        control: <button className="btn" onClick={onOpenMemory}>{t("settings.openMemory")}</button>,
      },
    ],
    permissions: [
      {
        title: t("settings.approvalMode"),
        hint: t("settings.approvalModeHint"),
        control: seg(approvalMode, setApprovalMode, [
          { value: "ask", label: t("settings.askAlways") },
          { value: "auto", label: t("settings.autoSafe") },
        ]),
      },
      {
        title: t("settings.folders"),
        hint: "~/workspace/hatch-desktop",
        control: <span className="pill">{t("settings.readWrite")}</span>,
      },
      { title: "", hint: "~/Documents", control: <span className="pill amber">{t("settings.readOnly")}</span> },
      { title: t("settings.budgetCap"), hint: t("settings.budgetCapHint"), control: <span className="val">$5</span> },
    ],
    connection: [
      {
        title: t("settings.engine"),
        hint: t("settings.engineHint"),
        control: (
          <>
            <span className="val mono">{apiBase}</span>
            <span className={`pill${online ? "" : " amber"}`}>
              {online ? t("settings.connected") : t("settings.disconnected")}
            </span>
          </>
        ),
      },
      {
        title: t("settings.token"),
        hint: t("settings.tokenHint"),
        control: (
          <span className="token-box">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="token"
            />
            <button
              className="btn"
              onClick={() => {
                onSaveToken(tokenInput.trim());
                setTokenInput("");
              }}
            >
              {t("settings.save")}
            </button>
          </span>
        ),
      },
      { title: t("settings.model"), hint: t("settings.modelHint"), control: <span className="val">—</span> },
      {
        title: t("settings.reasoning"),
        control: seg(reasoning, setReasoning, [
          { value: "low", label: t("settings.low") },
          { value: "medium", label: t("settings.medium") },
          { value: "high", label: t("settings.high") },
        ]),
      },
      {
        title: t("settings.mcp"),
        hint: connectors ? connectors.join("、") || "—" : t("settings.mcpHint"),
        control: (
          <button
            className="btn"
onClick={onOpenConnectors}
          >
            {t("settings.manage")}
          </button>
        ),
      },
    ],
    privacy: [
      { title: t("settings2.devices"), hint: t("settings2.devicesHint"), control: <span className="pill amber">{t("settings2.notReady")}</span> },
      { title: t("settings2.usageQuota"), hint: t("settings2.usageHint"),
        control: <span className="val">{usage ? `${usage.calls} · ${usage.tokens} tokens · ¥${usage.costYuan.toFixed(2)}` : "—"}</span> },
      { title: t("settings2.memoryFix"), hint: t("settings2.memoryFixHint"),
        control: <button className="btn" onClick={onOpenMemory}>{t("settings.openMemory")}</button> },
      { title: t("settings.dataLocation"), control: <span className="val mono">~/workspace</span> },
      {
        title: t("settings.export"),
        hint: t("settings.exportHint"),
        control: (
          <button
            className="btn"
            onClick={() => {
              const blob = new Blob(
                [localStorage.getItem("hatch_desktop_data_v1") ?? "{}"],
                { type: "application/json" },
              );
              const a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = "hatch-export.json";
              a.click();
              URL.revokeObjectURL(a.href);
              setNote(t("settings.exported"));
            }}
          >
            {t("settings.export")}
          </button>
        ),
      },
      {
        title: t("settings.diagnostics"),
        hint: t("settings.diagnosticsHint"),
        control: (
          <button className="btn" onClick={() => setNote(t("settings.logsEmpty"))}>
            {t("settings.view")}
          </button>
        ),
      },
      {
        title: t("settings.clearMemory"),
        hint: t("settings.clearMemoryHint"),
        control: (
          <button
            className="btn danger"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              localStorage.removeItem("hatch_desktop_data_v1");
              setConfirmClear(false);
              setNote(t("settings.clearMemory"));
            }}
          >
            {confirmClear ? t("dialog.delete") : t("settings.clear")}
          </button>
        ),
      },
    ],
    about: [
      {
        title: t("settings.version"),
        control: (
          <>
            <span className="val">0.1.0</span>
            <button className="btn" onClick={() => setNote(t("settings.upToDate"))}>{t("settings.checkUpdate")}</button>
          </>
        ),
      },
      {
        title: t("settings.licenses"),
        control: (
          <button className="btn" onClick={() => setNote(t("settings.licenses"))}>
            {t("settings.view")}
          </button>
        ),
      },
    ],
  };

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const visible: { pane: Pane; label: string; rows: Row[] }[] = searching
    ? nav
        .map((n) => ({
          pane: n.id,
          label: n.label,
          rows: sections[n.id].filter(
            (r) =>
              r.title.toLowerCase().includes(q) ||
              (r.hint ?? "").toLowerCase().includes(q) ||
              n.label.toLowerCase().includes(q),
          ),
        }))
        .filter((g) => g.rows.length > 0)
    : [{ pane, label: nav.find((n) => n.id === pane)?.label ?? "", rows: sections[pane] }];

  return (
    <div className="settings-page">
      <nav className="set-nav">
        <button className="set-back" onClick={onClose}>
          ← {t("settings.back")}
        </button>
        <div className="set-search">
          <Icon name="search" size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("settings.search")}
          />
        </div>
        <div className="set-nav-group">{t("settings.title")}</div>
        {nav.map((n) => (
          <button
            key={n.id}
            className={!searching && pane === n.id ? "sel" : ""}
            onClick={() => {
              setPane(n.id);
              setQuery("");
            }}
          >
            <Icon name={n.icon} size={16} /> {n.label}
          </button>
        ))}
      </nav>

      <div className="set-body">
        {langPicker ? (
          <div className="set-inner">
            <button className="set-back" onClick={() => setLangPicker(false)}>
              ← {t("settings.back")}
            </button>
            <h3>{t("settings.language")}</h3>
            <p className="set-s" style={{ marginBottom: 18 }}>
              {t("settings.languageHint")}
            </p>
            <div className="lang-list">
              {(
                [
                  { tag: "system" as LocalePref, name: t("settings.followSystem") },
                  ...AVAILABLE_LOCALES.map((l) => ({
                    tag: l.tag as LocalePref,
                    name: l.name,
                  })),
                ]
              ).map((o) => (
                <button
                  key={o.tag}
                  className="lang-row"
                  onClick={() => setPref(o.tag)}
                >
                  <span>{o.name}</span>
                  <span className={`radio${pref === o.tag ? " on" : ""}`} />
                </button>
              ))}
            </div>
          </div>
        ) : (
        <div className="set-inner">
          {visible.map((g) => (
            <section key={g.pane}>
              <h3>{g.label}</h3>
              {g.rows.map((r, i) => (
                <div className="set-row" key={`${g.pane}-${i}`}>
                  <div className="set-lab">
                    <div className="set-t">{r.title}</div>
                    {r.hint && <div className="set-s">{r.hint}</div>}
                  </div>
                  {r.control}
                </div>
              ))}
            </section>
          ))}
          {searching && visible.length === 0 && (
            <p className="notice">{t("palette.noResult")}</p>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
