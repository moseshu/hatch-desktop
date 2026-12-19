import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { Artifact } from "../types";
import {
  copyArtifactContent,
  downloadArtifactFile,
  exportArtifactPdf,
} from "../utils/artifactExport";
import { Icon } from "./icons";
import { Markdown } from "./markdown";

interface Props {
  artifact: Artifact;
  onOpen: () => void;
  onToast?: (msg: string) => void;
}

const BADGE_LABEL: Record<Artifact["kind"], string> = {
  md: "MD",
  html: "HTML",
  table: "TBL",
  code: "CODE",
  image: "IMG",
  pdf: "PDF",
  file: "FILE",
};

function downloadLabel(kind: Artifact["kind"], isZh: boolean): string {
  if (kind === "md") return isZh ? "下载为 Markdown" : "Download as Markdown";
  if (kind === "html") return isZh ? "下载为 HTML" : "Download as HTML";
  if (kind === "code") return isZh ? "下载代码文件" : "Download Code";
  return isZh ? "下载文件" : "Download File";
}

/**
 * Inline rich artifact card for the chat stream:
 * renders a live clipped preview (Markdown, sandboxed HTML, code, or image)
 * above a crisp file-badge footer with a floating Copy / Download / PDF menu.
 */
export function ArtifactPreviewCard({ artifact, onOpen, onToast }: Props) {
  const { t, locale } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const hasPreview = Boolean(artifact.content && artifact.content.trim().length > 0);
  const badge = BADGE_LABEL[artifact.kind] ?? artifact.kind.toUpperCase();
  const isZh = locale.toLowerCase().startsWith("zh");

  useEffect(() => {
    if (!menuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function handleCopy() {
    setMenuOpen(false);
    const ok = await copyArtifactContent(artifact);
    onToast?.(ok ? t("chat.copied") : t("chat.copy"));
  }

  function handleDownload() {
    setMenuOpen(false);
    downloadArtifactFile(artifact);
    onToast?.(isZh ? `已下载 ${artifact.title}` : `Downloaded ${artifact.title}`);
  }

  function handlePdf() {
    setMenuOpen(false);
    exportArtifactPdf(artifact);
  }

  if (!hasPreview) {
    return (
      <button className="artifact-card" onClick={onOpen}>
        <span className="artifact-ic">
          <Icon name={artifact.kind === "html" ? "chart" : "file"} size={18} />
        </span>
        <span className="artifact-meta">
          <span className="artifact-title">{artifact.title}</span>
          <span className="artifact-sub">
            {badge} · {artifact.size}
            {artifact.verified ? ` · ${t("panel.verified")}` : ""}
          </span>
        </span>
        <span className="artifact-arrow">▸</span>
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      className="artifact-rich"
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="artifact-rich-stage">
        <div className="artifact-rich-sheet">
          {artifact.kind === "html" ? (
            <iframe
              className="artifact-rich-iframe"
              title={artifact.title}
              sandbox="allow-scripts"
              tabIndex={-1}
              srcDoc={artifact.content}
            />
          ) : artifact.kind === "image" ? (
            <img className="artifact-rich-img" src={artifact.content} alt={artifact.title} />
          ) : artifact.kind === "code" ? (
            <pre className="artifact-rich-code">{artifact.content}</pre>
          ) : (
            <div className="artifact-rich-md">
              <Markdown text={artifact.content ?? ""} />
            </div>
          )}
        </div>
        <div className="artifact-rich-fade" aria-hidden="true" />
      </div>

      <div className="artifact-rich-foot">
        <span className={`doc-badge kind-${artifact.kind}`} aria-hidden="true">
          <span className="doc-badge-fold" />
          <span className="doc-badge-ext">{badge}</span>
        </span>
        <span className="artifact-meta">
          <span className="artifact-title">{artifact.title}</span>
          <span className="artifact-sub">
            {badge} · {artifact.size}
            {artifact.verified ? ` · ✓ ${t("panel.verified")}` : ""}
          </span>
        </span>

        <div
          className="artifact-rich-actions"
          ref={menuRef}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="artifact-more-btn"
            title={t("sidebar.more")}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            ···
          </button>

          {menuOpen && (
            <div className="artifact-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => void handleCopy()}>
                <Icon name="clipboard" size={15} />
                <span>{isZh ? "复制全文" : "Copy"}</span>
              </button>
              <div className="artifact-menu-sep" />
              <button type="button" role="menuitem" onClick={handleDownload}>
                <Icon name="file" size={15} />
                <span>{downloadLabel(artifact.kind, isZh)}</span>
              </button>
              {artifact.kind !== "image" && (
                <button type="button" role="menuitem" onClick={handlePdf}>
                  <Icon name="book" size={15} />
                  <span>{isZh ? "导出为 PDF" : "Download as PDF"}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
