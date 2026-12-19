import { useI18n } from "../../i18n";
import type { Plan, Session } from "../../types";

interface Props {
  session: Session;
  plan?: Plan;
  onSelect: () => void;
}

const CIRCUMFERENCE = 2 * Math.PI * 15; // 94.25

/** Background running task row with an optical-cobalt SVG progress ring. */
export function RunningTaskCard({ session, plan, onSelect }: Props) {
  const { t, fmtRelative } = useI18n();
  const done = plan?.steps.filter((s) => s.state === "done").length ?? 0;
  const total = plan?.steps.length ?? 0;
  const ratio = total > 0 ? Math.max(0.12, done / total) : 0.32;
  const dashOffset = CIRCUMFERENCE * (1 - ratio);
  const currentStep = plan?.steps.find((s) => s.state === "doing")?.text;

  return (
    <button type="button" className="run-card" onClick={onSelect}>
      <svg className="ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle className="bg" cx="18" cy="18" r="15" />
        <circle
          className="fg"
          cx="18"
          cy="18"
          r="15"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="run-meta">
        <div className="run-t">{session.title}</div>
        <div className="run-s">
          {total > 0
            ? `${t("plan.steps", { done, total })}${currentStep ? ` · ${currentStep}` : ""}`
            : t("task.stateRunning")}
        </div>
      </div>
      <span className="run-eta">{fmtRelative(session.updatedAt)}</span>
    </button>
  );
}
