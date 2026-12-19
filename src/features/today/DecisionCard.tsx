import { useEffect, useState } from "react";
import { useI18n } from "../../i18n";
import { Icon } from "../../components/icons";

export interface DecisionFact {
  label: string;
  value: string;
}

export interface DecisionItem {
  key: string;
  approvalId: string;
  sessionId?: string;
  itemId?: string;
  source?: string;
  title: string;
  summary: string;
  facts: DecisionFact[];
  rawPayload?: string;
  expiresSoon?: boolean;
}

interface Props {
  item: DecisionItem;
  isPrimary?: boolean;
  onDecide: (ok: boolean) => Promise<void>;
  onOpenSession?: () => void;
}

async function computeDigest12(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 12);
  } catch {
    return "n/a";
  }
}

/**
 * Generic on-demand high-risk action approval gate.
 * Data-driven from daemon approval payloads; exposes only real Approve / Reject
 * endpoints plus an expandable technical verification proof drawer.
 */
export function DecisionCard({ item, isPrimary, onDecide, onOpenSession }: Props) {
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const [proofOpen, setProofOpen] = useState(false);
  const [digest, setDigest] = useState<string>("…");

  useEffect(() => {
    if (!proofOpen) return;
    const raw = item.rawPayload || JSON.stringify({ title: item.title, summary: item.summary });
    void computeDigest12(raw).then(setDigest);
  }, [proofOpen, item.rawPayload, item.title, item.summary]);

  async function run(ok: boolean) {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onDecide(ok);
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (!isPrimary) return;
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key !== "Enter") return;
      const tag = (document.activeElement?.tagName ?? "").toLowerCase();
      if (tag === "textarea" || tag === "input") return;
      e.preventDefault();
      void run(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="decision-card">
      <div className="decision-eyebrow">
        <span className="decision-ic" aria-hidden="true">
          <Icon name="shield" size={15} />
        </span>
        <span className="decision-src">
          <b>{t("today.gateLabel")}</b>
          {item.source ? item.source : t("today.gateSourceFallback")}
        </span>
        <span className="urgent-tag">
          {item.expiresSoon ? t("home.expiresSoon") : t("today.needsDecision")}
        </span>
      </div>

      <div className="decision-title">{item.title}</div>
      <p className="decision-desc">{item.summary}</p>

      {item.facts.length > 0 && (
        <div className="decision-facts">
          {item.facts.slice(0, 3).map((f) => (
            <div key={f.label}>
              <span className="fact-k">{f.label}</span>
              <span className="fact-v">{f.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="decision-actions">
        <button
          type="button"
          className="btn-primary"
          disabled={submitting}
          onClick={() => void run(true)}
        >
          {submitting ? t("inbox.deciding") : t("approval.approve")}
          {isPrimary && !submitting && <span className="kbd-hint">⌘↵</span>}
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={submitting}
          onClick={() => void run(false)}
        >
          {t("approval.reject")}
        </button>
        {onOpenSession && (
          <button type="button" className="btn-link" onClick={onOpenSession}>
            {t("today.viewContext")}
          </button>
        )}
        <button
          type="button"
          className="decision-proof-btn"
          onClick={() => setProofOpen((o) => !o)}
        >
          {proofOpen ? `${t("today.hideProof")} ▾` : `${t("today.proof")} ▸`}
        </button>
      </div>

      {proofOpen && (
        <div className="tech-proof">
          <div>{t("inbox.localDigest", { hash: digest })}</div>
          {item.rawPayload && <pre>{item.rawPayload}</pre>}
        </div>
      )}
    </div>
  );
}
