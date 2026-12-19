import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n";

/**
 * Lightweight frameless floating Spotlight bar launched via global shortcut
 * (⌥Space on macOS / Alt+Space on Windows) or previewable at `?quick=1`.
 */
export function QuickBarApp() {
  const { locale } = useI18n();
  const isZh = locale.toLowerCase().startsWith("zh");
  const [text, setText] = useState("");
  const [sentHint, setSentHint] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.body.classList.add("quickbar-body");
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void window.hatch?.closeQuickBar?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("quickbar-body");
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  async function submit() {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText("");
    if (window.hatch?.submitQuickPrompt) {
      await window.hatch.submitQuickPrompt(trimmed);
    } else {
      setSentHint(isZh ? `已提交给后台：「${trimmed}」` : `Queued: "${trimmed}"`);
      setTimeout(() => setSentHint(null), 2000);
    }
  }

  const shortcut = window.hatch?.platform === "darwin" ? "⌥Space" : "Alt+Space";

  return (
    <div className="quickbar-shell">
      <div className="quickbar-card">
        <div className="quickbar-row">
          <span className="quickbar-mark" aria-hidden="true">H</span>
          <input
            ref={inputRef}
            className="quickbar-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              isZh
                ? "随时交代 Hatch 一件事，回车后后台自动推进…"
                : "Tell Hatch what to handle in the background…"
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <button
            type="button"
            className="btn-primary quickbar-send"
            disabled={!text.trim()}
            onClick={() => void submit()}
          >
            {isZh ? "交代" : "Send"}
          </button>
        </div>
        <div className="quickbar-foot">
          {sentHint ? (
            <span className="quickbar-sent">{sentHint}</span>
          ) : (
            <>
              <span>{isZh ? `全局快捷键 ${shortcut}` : `Global shortcut ${shortcut}`}</span>
              <span>·</span>
              <span>{isZh ? "↵ 提交 · ESC 隐藏" : "↵ Send · ESC Hide"}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
