import { useState } from "react";
import { useI18n } from "../i18n";
import type { Artifact, Session, SessionDetail } from "../types";
import {
  copyArtifactContent,
  downloadArtifactFile,
  exportArtifactPdf,
} from "../utils/artifactExport";
import { Icon } from "./icons";
import { CodeSurface, Markdown } from "./markdown";

interface Props {
  session: Session;
  detail: SessionDetail;
  artifacts: Artifact[];
  /** null = task detail tab, otherwise artifact id */
  tab: string | null;
  onTab: (tab: string | null) => void;
  onClose: () => void;
  /** real totals from daemon /v1/inference/usage, when connected */
  usage?: { calls: number; tokens: number; costYuan: number } | null;
  width?: number;
  dragging?: boolean;
  onResizeStart?: () => void;
  onToast?: (msg: string) => void;
}

/** Right panel: resizable artifact reading canvas + task delivery overview. */
export function RightPanel({
  session,
  detail,
  artifacts,
  tab,
  onTab,
  onClose,
  usage,
  width = 460,
  dragging = false,
  onResizeStart,
  onToast,
}: Props) {
  const { t, fmtNumber } = useI18n();
  const [fullscreen, setFullscreen] = useState(false);
  const sessionArtifacts = artifacts.filter((a) => detail.artifactIds.includes(a.id));
  const active = tab ? artifacts.find((a) => a.id === tab) : undefined;
  const done = detail.plan?.steps.filter((s) => s.state === "done").length ?? 0;
  const total = detail.plan?.steps.length ?? 0;

  async function copyArtifact(a: Artifact) {
    const ok = await copyArtifactContent(a);
    onToast?.(ok ? t("chat.copied") : t("chat.copy"));
  }

  function downloadArtifact(a: Artifact) {
    downloadArtifactFile(a);
    onToast?.(t("panel.download"));
  }

  return (
    <>
      {!fullscreen && onResizeStart && (
        <div
          className={`canvas-resizer${dragging ? " dragging" : ""}`}
          onMouseDown={onResizeStart}
          role="separator"
          aria-orientation="vertical"
        />
      )}
      <aside
        className={`right-panel${fullscreen ? " fullscreen" : ""}${dragging ? " dragging" : ""}`}
        style={fullscreen ? undefined : { width }}
      >
        <div className="panel-tabs">
          <button
            className={`panel-tab${tab === null ? " sel" : ""}`}
            onClick={() => onTab(null)}
          >
            {t("panel.taskDetail")}
          </button>
          {sessionArtifacts.map((a) => (
            <button
              key={a.id}
              className={`panel-tab${tab === a.id ? " sel" : ""}`}
              onClick={() => onTab(a.id)}
              title={a.title}
            >
              {a.title}
            </button>
          ))}
          <button
            className="icon-btn"
            title={fullscreen ? t("panel.exitFullscreen") : t("panel.fullscreen")}
            onClick={() => setFullscreen((f) => !f)}
          >
            {fullscreen ? "⤡" : "⤢"}
          </button>
          <button className="icon-btn panel-close" title={t("panel.close")} onClick={onClose}>
            ✕
          </button>
        </div>

        {active ? (
          <div className="panel-body">
            <button className="btn-link back-link" onClick={() => onTab(null)}>
              {t("panel.backToDetail")}
            </button>
            <div className="preview-title">{active.title}</div>
            <div className="preview-sub">
              {active.kind.toUpperCase()} · {active.size}
              {active.verified ? ` · ${t("panel.verified")}` : ""}
            </div>
            <div className="preview-toolbar">
              <button className="btn" onClick={() => void copyArtifact(active)}>
                {t("panel.copyAll")}
              </button>
              <button className="btn" onClick={() => downloadArtifact(active)}>
                {t("panel.download")}
              </button>
              {active.kind !== "image" && (
                <button className="btn" onClick={() => exportArtifactPdf(active)}>
                  PDF
                </button>
              )}
            </div>
            <ArtifactPreview artifact={active} />
          </div>
        ) : (
          <div className="panel-body">
            <div className="preview-title">{session.title}</div>
            <div className="task-meta">
              <div><span>{t("task.goal")}</span><b>{detail.goal ?? session.title}</b></div>
              <div><span>{t("panel.taskDetail")}</span><b>{t("task.planVersion", { n: detail.planVersion ?? 1 })}</b></div>
              <div><span>{t("task.doneNext")}</span><b>{done}/{total}
                {detail.plan?.steps.find((x) => x.state !== "done")
                  ? ` · ${t("task.next", { text: detail.plan.steps.find((x) => x.state !== "done")!.text })}` : ""}</b></div>
              <div><span>{t("task.blocked")}</span><b>{detail.unknownResult ? t("task.unknown")
                : detail.blockedKind ? t(`task.blocked${detail.blockedKind === "missing_info" ? "Missing" : detail.blockedKind[0].toUpperCase() + detail.blockedKind.slice(1)}`)
                : detail.plan?.waitingApproval ? t("task.blockedApproval") : t("task.none")}</b></div>
            </div>
            <div className="task-states">
              <span className={session.status === "done" ? "on" : ""}>{t("task.ended")}</span>
              <span className={detail.acceptance.length > 0 && detail.acceptance.every((a) => a.state === "pass") ? "on" : ""}>{t("task.verified")}</span>
              <span className={sessionArtifacts.some((a) => a.verified) ? "on" : ""}>{t("task.deliveredState")}</span>
            </div>
            <div className="partial-box">
              <div className="card-title">{t("task.partialFailure")}</div>
              <div className="muted-note">{detail.partialFailure ?? t("task.partialHint")}</div>
            </div>
            {total > 0 && (
              <>
                <div className="preview-sub">{t("panel.stepsDone", { done, total })}</div>
                <div className="panel-meter">
                  <i style={{ width: `${(done / total) * 100}%` }} />
                </div>
              </>
            )}

            {detail.acceptance.length > 0 && (
              <div className="acceptance-card">
                <div className="card-title">{t("panel.acceptance")}</div>
                {detail.acceptance.map((a, i) => (
                  <div key={i} className="acceptance-row">
                    <span className={`acceptance-state ${a.state}`}>
                      {a.state === "pass"
                        ? t("panel.pass")
                        : a.state === "wait"
                          ? t("panel.wait")
                          : t("panel.fail")}
                    </span>
                    <span className="acceptance-text">{a.text}</span>
                    <span className="acceptance-evidence">{a.evidence}</span>
                  </div>
                ))}
              </div>
            )}

            {sessionArtifacts.length > 0 && (
              <>
                <div className="card-title section">{t("panel.artifacts")}</div>
                {sessionArtifacts.map((a) => (
                  <button key={a.id} className="artifact-card small" onClick={() => onTab(a.id)}>
                    <span className="artifact-ic">
                      <Icon name={a.kind === "html" ? "chart" : "file"} size={16} />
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
                ))}
              </>
            )}

            <div className="quiet-zone">
              {detail.usedMemory.length > 0 && (
                <div>{t("panel.usedMemory", { items: detail.usedMemory.join("、") })}</div>
              )}
              {(usage ?? detail.usage) && (
                <div>
                  {t("panel.usage", {
                    calls: (usage ?? detail.usage)!.calls,
                    tokens: fmtNumber((usage ?? detail.usage)!.tokens),
                    cost: (usage ?? detail.usage)!.costYuan.toFixed(2),
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}

export function ArtifactPreview({ artifact }: { artifact: Artifact }) {
  const content = artifact.content ?? "";
  switch (artifact.kind) {
    case "md":
      return <Markdown text={content} article />;
    case "html":
      return (
        <iframe
          className="html-preview"
          title={artifact.title}
          sandbox="allow-scripts"
          srcDoc={content}
        />
      );
    case "code":
      return <CodeSurface code={content} label={artifact.title} />;
    case "table":
      return <Markdown text={content} />;
    case "image":
      return content ? <img className="image-preview" src={content} alt={artifact.title} /> : null;
    default:
      return <pre className="plain-preview">{content}</pre>;
  }
}
