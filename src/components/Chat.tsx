import { useState } from "react";
import { useI18n } from "../i18n";
import type { Artifact, ChatItem } from "../types";
import { Icon } from "./icons";
import { Markdown } from "./markdown";

interface Props {
  items: ChatItem[];
  artifacts: Artifact[];
  onOpenArtifact: (id: string) => void;
  onDecide: (itemId: string, approvalId: string, ok: boolean) => void;
  onEditApproval: (item: Extract<ChatItem, { kind: "approval" }>) => void;
}

/** Chat stream: only text, code surfaces, decision cards, artifact cards,
 *  and the verified line (design §4). */
export function ChatItems({ items, artifacts, onOpenArtifact, onDecide, onEditApproval }: Props) {
  const { t } = useI18n();
  return (
    <>
      {items.map((it) => {
        switch (it.kind) {
          case "user":
            return (
              <div key={it.id} className="row user">
                <div className="bubble-user" dir="auto">{it.text}</div>
              </div>
            );
          case "assistant":
            return (
              <div key={it.id} className="row">
                <div className="assistant-text">
                  <Markdown text={it.text || "…"} />
                </div>
              </div>
            );
          case "verified":
            return <VerifiedLine key={it.id} item={it} />;
          case "artifact": {
            const a = artifacts.find((x) => x.id === it.artifactId);
            if (!a) return null;
            return (
              <button key={it.id} className="artifact-card" onClick={() => onOpenArtifact(a.id)}>
                <span className="artifact-ic">
                  <Icon name={a.kind === "html" ? "chart" : "file"} size={18} />
                </span>
                <span className="artifact-meta">
                  <span className="artifact-title">{a.title}</span>
                  <span className="artifact-sub">
                    {a.kind.toUpperCase()} · {a.size}
                    {a.verified ? ` · ${t("panel.verified")}` : ""}
                  </span>
                </span>
                <span className="artifact-arrow">▸</span>
              </button>
            );
          }
          case "approval":
            return (
              <div key={it.id} className="approval-card">
                <div className="approval-title">{it.title}</div>
                <div className="approval-consequence">{t("approval.consequence")}</div>
                <div className="approval-summary">{it.summary}</div>
                {it.decided ? (
                  <div className={`approval-decided ${it.decided}`}>
                    {it.decided === "approved" ? t("approval.approved") : t("approval.rejected")}
                  </div>
                ) : (
                  <div className="approval-actions">
                    <button className="btn-primary" onClick={() => onDecide(it.id, it.approvalId, true)}>
                      {t("approval.approve")}
                    </button>
                    <button className="btn-ghost" onClick={() => onDecide(it.id, it.approvalId, false)}>
                      {t("approval.reject")}
                    </button>
                    <button className="btn-link" onClick={() => onEditApproval(it)}>
                      {it.artifactId ? t("approval.viewFull") : t("approval.edit")}
                    </button>
                  </div>
                )}
              </div>
            );
          case "notice":
            return (
              <div key={it.id} className="row">
                <div className="notice">{it.text}</div>
              </div>
            );
        }
      })}
    </>
  );
}

function VerifiedLine({ item }: { item: Extract<ChatItem, { kind: "verified" }> }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const allDone = item.steps.every((s) => s.status === "done");
  return (
    <div className="verified">
      <button className="verified-head" onClick={() => setOpen((o) => !o)} title={t("verified.expand")}>
        <span className={allDone ? "verified-check" : "verified-check warn"}>
          {allDone ? "✓" : "…"}
        </span>
        <span>
          {item.summary}
          {allDone ? ` — ${t("verified.all")}` : ""}
        </span>
        <span className="chev">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="verified-detail">
          {item.steps.map((s, i) => (
            <div key={i} className="tool-step">
              <div className="tool-step-head">
                <span className="tool-name">{s.name}</span>
                <span className={`tool-status ${s.status}`}>
                  {s.status === "running"
                    ? t("verified.running")
                    : s.status === "done"
                      ? t("verified.done")
                      : t("verified.failed")}
                </span>
              </div>
              {s.args && <pre>{s.args}</pre>}
              {s.result && <pre>{s.result}</pre>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
