import { useEffect, useState } from "react";
import { listPeople, searchMemory, type MemoryClaim } from "../api";
import { useI18n } from "../i18n";
import { Icon } from "./icons";

/** Memory page (design §15.2): keyword search over daemon memory
 *  claims plus the people list. Honest empty state when offline. */
export function MemoryPage({
  online,
  onClose,
}: {
  online: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MemoryClaim[] | null>(null);
  const [people, setPeople] = useState<string[]>([]);

  useEffect(() => {
    if (!online) return;
    void listPeople()
      .then((r) => {
        const raw = r as { people?: unknown[] } | unknown[];
        const list = Array.isArray(raw) ? raw : (raw.people ?? []);
        setPeople(
          list.map((p) =>
            typeof p === "string"
              ? p
              : String(
                  (p as Record<string, unknown>).name ??
                    (p as Record<string, unknown>).email ??
                    "",
                ),
          ).filter(Boolean),
        );
      })
      .catch(() => undefined);
  }, [online]);

  const runSearch = () => {
    if (!query.trim() || !online) return;
    void searchMemory(query.trim())
      .then(setResults)
      .catch(() => setResults([]));
  };

  return (
    <div className="settings-page">
      <nav className="set-nav">
        <button className="set-back" onClick={onClose}>
          ← {t("memory.back")}
        </button>
        <div className="set-search">
          <Icon name="search" size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder={t("memory.search")}
          />
        </div>
        <div className="set-nav-group">{t("memory.title")}</div>
        <button className="sel">
          <Icon name="sparkles" size={16} /> {t("memory.title")}
        </button>
      </nav>
      <div className="set-body">
        <div className="set-inner">
          <h3>{t("memory.title")}</h3>
          {!online && <p className="notice">{t("memory.empty")}</p>}
          {online && results === null && people.length === 0 && (
            <p className="notice">{t("memory.search")}</p>
          )}
          {results !== null &&
            (results.length === 0 ? (
              <p className="notice">{t("memory.noResults")}</p>
            ) : (
              results.map((c, i) => (
                <div key={c.id ?? i} className="set-row">
                  <div className="set-row-text">
                    <div className="set-row-title">{c.subject ?? ""}</div>
                    <div className="set-row-hint">{c.text ?? ""}</div>
                  </div>
                </div>
              ))
            ))}
          {people.length > 0 && (
            <>
              <div className="lib-group">{t("memory.people")}</div>
              {people.map((name) => (
                <div key={name} className="set-row">
                  <div className="set-row-title">{name}</div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
