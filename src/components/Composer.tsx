import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { Plan } from "../types";
import { Icon } from "./icons";

interface Props {
  plan?: Plan;
  busy: boolean;
  onSend: (text: string) => void;
  onStop?: () => void;
}

/** PlanDock fused to the composer + auto-growing optical composer with Stop control. */
export function Composer({ plan, busy, onSend, onStop }: Props) {
  const { t } = useI18n();
  const [input, setInput] = useState("");
  const [planOpen, setPlanOpen] = useState(false);
  const [attachment, setAttachment] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const done = plan?.steps.filter((s) => s.state === "done").length ?? 0;
  const total = plan?.steps.length ?? 0;
  const current = plan?.steps.find((s) => s.state === "doing");
  const planComplete = plan && total > 0 && done === total;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  function submit() {
    if (busy) {
      onStop?.();
      return;
    }
    const text = input.trim();
    if (!text) return;
    setInput("");
    setAttachment(null);
    onSend(text);
  }

  return (
    <footer className="composer">
      {plan && total > 0 && (
        <div className={`plan-dock${planComplete ? " complete" : ""}`}>
          <button className="plan-head" onClick={() => setPlanOpen((o) => !o)}>
            <span className="plan-label">
              {planComplete ? t("plan.done") : t("plan.label")}
            </span>
            <span className="plan-current">
              {current
                ? `${current.text}${plan.waitingApproval ? t("plan.waiting") : ""}`
                : plan.steps[total - 1]?.text}
            </span>
            <span className="plan-meter">
              <i style={{ width: `${(done / total) * 100}%` }} />
            </span>
            <span className="plan-count">{t("plan.steps", { done, total })}</span>
            <span className="chev">{planOpen ? "▾" : "▸"}</span>
          </button>
          {planOpen && (
            <div className="plan-steps">
              {plan.steps.map((s, i) => (
                <div key={i} className={`plan-step ${s.state}`}>
                  <span className="plan-step-mark">
                    {s.state === "done" ? "✓" : s.state === "doing" ? "●" : "○"}
                  </span>
                  <span>{s.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className={`composer-card${plan && total > 0 ? " docked" : ""}${busy ? " thinking" : ""}`}>
        <textarea
          ref={textareaRef}
          value={input}
          placeholder={t("chat.placeholder")}
          rows={1}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (!busy) submit();
            }
          }}
        />
        <div className="composer-bar">
          <button className="icon-btn" title={t("chat.attach")} onClick={() => fileRef.current?.click()}>
            <Icon name="paperclip" size={16} />
          </button>
          <button className="icon-btn" title={t("chat.image")} onClick={() => fileRef.current?.click()}>
            <Icon name="image" size={16} />
          </button>
          <button
            className="icon-btn"
            title={t("chat.voice")}
            onClick={() => {
              const Rec =
                (window as unknown as Record<string, unknown>).SpeechRecognition ??
                (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
              if (!Rec) {
                setAttachment(t("chat.voiceUnsupported"));
                return;
              }
              const rec = new (Rec as new () => {
                lang: string;
                onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
                start: () => void;
              })();
              rec.lang = document.documentElement.lang || "zh-CN";
              rec.onresult = (e) => {
                const text = e.results[0][0].transcript;
                setInput((v) => (v ? `${v}${text}` : text));
              };
              rec.start();
            }}
          >
            <Icon name="mic" size={16} />
          </button>
          <button
            className="icon-btn at-btn"
            title={t("chat.reference")}
            onClick={() => setInput((v) => (v ? `${v} @` : "@"))}
          >
            @
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            onChange={(e) => {
              setAttachment(e.target.files?.[0]?.name ?? null);
              e.target.value = "";
            }}
          />
          <span className="bar-sep" />
          <span className="mode-chip">
            <span className="mc-dot" />
            {t("panel.verified")}
          </span>
          {attachment && (
            <span className="attach-chip">
              <span>{attachment}</span>
              <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
                ×
              </button>
            </span>
          )}
          {busy && (
            <span className="thinking-pill">
              <span className="thinking-dot" />
              <span>{t("chat.thinking")}</span>
            </span>
          )}
          <button
            className={`send-round${busy ? " stop" : ""}`}
            disabled={!busy && !input.trim()}
            onClick={submit}
            title={busy ? "停止生成" : t("chat.send")}
          >
            {busy ? "■" : "↑"}
          </button>
        </div>
      </div>
    </footer>
  );
}
