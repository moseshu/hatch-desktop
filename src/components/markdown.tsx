import { useState, type ReactNode } from "react";
import { useI18n } from "../i18n";

/**
 * Minimal Markdown renderer for the chat text stream (design §4.1/4.2):
 * headings, bold/italic, inline code, links, lists, blockquotes, small
 * tables, and fenced code rendered as a white code surface with copy.
 * No external dependency; swap for a full parser if coverage demands it.
 */

const KEYWORDS =
  /\b(import|from|def|return|for|in|if|else|elif|while|class|function|const|let|var|new|await|async|export|default|type|interface|fn|pub|struct|impl|match|use|mut|None|True|False|null|true|false)\b/g;

function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  const lines = code.split("\n");
  lines.forEach((line, li) => {
    const commentAt = line.search(/(#|\/\/)/);
    const codePart = commentAt >= 0 ? line.slice(0, commentAt) : line;
    const commentPart = commentAt >= 0 ? line.slice(commentAt) : "";
    const parts = codePart.split(/("[^"]*"|'[^']*')/g);
    parts.forEach((part, pi) => {
      if (/^["']/.test(part)) {
        out.push(
          <span key={`${li}-${pi}`} className="tok-str">
            {part}
          </span>,
        );
      } else {
        part.split(KEYWORDS).forEach((seg, si) => {
          if (!seg) return;
          const isKw = new RegExp(`^${KEYWORDS.source}$`).test(seg);
          out.push(
            isKw ? (
              <span key={`${li}-${pi}-${si}`} className="tok-kw">
                {seg}
              </span>
            ) : (
              <span key={`${li}-${pi}-${si}`}>{seg}</span>
            ),
          );
        });
      }
    });
    if (commentPart) {
      out.push(
        <span key={`${li}-c`} className="tok-com">
          {commentPart}
        </span>,
      );
    }
    if (li < lines.length - 1) out.push("\n");
  });
  return out;
}

export function CodeSurface({
  code,
  label,
}: {
  code: string;
  label?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }
  return (
    <div className="code-surface">
      <div className="code-head">
        <span className="code-label">{label ?? "code"}</span>
        <button className="copy-btn" onClick={() => void copy()}>
          {copied ? t("chat.copied") : t("chat.copy")}
        </button>
      </div>
      <pre className="code-body">{highlight(code)}</pre>
    </div>
  );
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${i++}`;
    if (tok.startsWith("**")) out.push(<strong key={key}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("`")) out.push(<code key={key} className="inline-code">{tok.slice(1, -1)}</code>);
    else if (tok.startsWith("*")) out.push(<em key={key}>{tok.slice(1, -1)}</em>);
    else {
      const link = /\[([^\]]+)\]\(([^)]+)\)/.exec(tok);
      if (link)
        out.push(
          <a key={key} href={link[2]} target="_blank" rel="noreferrer">
            {link[1]}
          </a>,
        );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, article = false }: { text: string; article?: boolean }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```(\S*)\s*(.*)$/.exec(line);
    if (fence) {
      const label = fence[2].trim() || fence[1] || "code";
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      blocks.push(<CodeSurface key={key++} code={buf.join("\n")} label={label} />);
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = inline(heading[2], `h${key}`);
      blocks.push(
        level === 1 ? (
          <h1 key={key++} className={article ? "md-h1-article" : "md-h1"}>{content}</h1>
        ) : level === 2 ? (
          <h2 key={key++} className="md-h2">{content}</h2>
        ) : (
          <h3 key={key++} className="md-h3">{content}</h3>
        ),
      );
      i++;
      continue;
    }
    if (/^\|.*\|$/.test(line.trim()) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const head = line.trim().slice(1, -1).split("|").map((c) => c.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
        rows.push(lines[i].trim().slice(1, -1).split("|").map((c) => c.trim()));
        i++;
      }
      blocks.push(
        <table key={key++} className="md-table">
          <thead>
            <tr>{head.map((c, ci) => <th key={ci}>{inline(c, `th${key}-${ci}`)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>{r.map((c, ci) => <td key={ci}>{inline(c, `td${key}-${ri}-${ci}`)}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={key++} className="md-list">
          {items.map((it, ii) => <li key={ii}>{inline(it, `li${key}-${ii}`)}</li>)}
        </ul>,
      );
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={key++} className="md-list">
          {items.map((it, ii) => <li key={ii}>{inline(it, `ol${key}-${ii}`)}</li>)}
        </ol>,
      );
      continue;
    }
    if (line.startsWith("> ")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) buf.push(lines[i++].slice(2));
      blocks.push(
        <blockquote key={key++} className="md-quote">
          {inline(buf.join(" "), `q${key}`)}
        </blockquote>,
      );
      continue;
    }
    const buf: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s|```|\s*[-*]\s|\s*\d+\.\s|> )/.test(lines[i]) &&
      !/^\|.*\|$/.test(lines[i].trim())
    ) {
      buf.push(lines[i++]);
    }
    blocks.push(
      <p key={key++} className="md-p">
        {inline(buf.join("\n"), `p${key}`)}
      </p>,
    );
  }
  return <div className={article ? "md article" : "md"} dir="auto">{blocks}</div>;
}
