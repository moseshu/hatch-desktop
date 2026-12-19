import type { Artifact } from "../types";

const MIME_BY_KIND: Record<Artifact["kind"], string> = {
  md: "text/markdown;charset=utf-8",
  html: "text/html;charset=utf-8",
  table: "text/markdown;charset=utf-8",
  code: "text/plain;charset=utf-8",
  image: "application/octet-stream",
  pdf: "application/pdf",
  file: "text/plain;charset=utf-8",
};

const EXT_BY_KIND: Record<Artifact["kind"], string> = {
  md: ".md",
  html: ".html",
  table: ".md",
  code: ".txt",
  image: ".png",
  pdf: ".pdf",
  file: ".txt",
};

export async function copyArtifactContent(artifact: Artifact): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(artifact.content ?? "");
    return true;
  } catch {
    return false;
  }
}

export function downloadArtifactFile(artifact: Artifact): void {
  const mime = MIME_BY_KIND[artifact.kind] ?? "text/plain;charset=utf-8";
  const ext = EXT_BY_KIND[artifact.kind] ?? ".txt";
  const hasExt = /\.[a-z0-9]{1,5}$/i.test(artifact.title);
  const filename = hasExt ? artifact.title : `${artifact.title}${ext}`;
  const blob = new Blob([artifact.content ?? ""], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(raw: string): string {
  return raw.replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] ?? ch),
  );
}

function markdownToPrintableHtml(title: string, md: string): string {
  const lines = md.split("\n");
  const html: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      html.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    if (line.startsWith("# ")) {
      closeList();
      html.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith("## ")) {
      closeList();
      html.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith("### ")) {
      closeList();
      html.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
    } else if (/^\s*[-*]\s+/.test(line)) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      const item = escapeHtml(line.replace(/^\s*[-*]\s+/, "")).replace(
        /\*\*(.+?)\*\*/g,
        "<strong>$1</strong>",
      );
      html.push(`<li>${item}</li>`);
    } else if (line.trim() === "") {
      closeList();
    } else {
      closeList();
      const para = escapeHtml(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      html.push(`<p>${para}</p>`);
    }
  }
  closeList();

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
  <style>
    body{font-family:-apple-system,"SF Pro Text","PingFang SC",sans-serif;color:#161922;max-width:720px;margin:36px auto;padding:0 24px;line-height:1.75;font-size:14px}
    h1{font-size:24px;margin:0 0 12px;letter-spacing:-0.02em}
    h2{font-size:17px;margin:22px 0 8px;padding-bottom:6px;border-bottom:1px solid #e5e7eb}
    h3{font-size:15px;margin:16px 0 6px}
    ul{padding-left:20px;margin:8px 0 14px}
    li{margin:5px 0}
    @media print{body{margin:0;max-width:none}}
  </style></head><body>${html.join("\n")}</body></html>`;
}

/** Triggers native print / Save-as-PDF via a hidden iframe (no popup blocker). */
export function exportArtifactPdf(artifact: Artifact): void {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  const content = artifact.content ?? "";
  const html =
    artifact.kind === "html"
      ? content
      : artifact.kind === "code"
        ? `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(artifact.title)}</title><style>pre{font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap}</style></head><body><pre>${escapeHtml(content)}</pre></body></html>`
        : markdownToPrintableHtml(artifact.title, content);

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 500);
  };

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  }, 120);
}
