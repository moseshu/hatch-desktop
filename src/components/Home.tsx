import { useEffect, useState } from "react";
import type { Approval, FeedInfo, GoalInfo, QuestionInfo, TaskInfo } from "../api";
import { useI18n } from "../i18n";
import type { AppData } from "../types";
import { IconChip } from "./icons";

export interface InboxData {
  approvals: Approval[];
  questions: QuestionInfo[];
  tasks: TaskInfo[];
  goals: GoalInfo[];
  feed: FeedInfo[];
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const expiry = (a: Approval) =>
  str(a.expires_at) ?? str(a.expiry) ?? str(a.deadline);
const soon = (a: Approval) => {
  const e = expiry(a);
  return e ? Date.parse(e) - Date.now() < 24 * 3600_000 : false;
};

async function digest12(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
  } catch {
    return "n/a";
  }
}

function useIgnored() {
  const [ignored, setIgnored] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("hatch_ignored_suggestions") ?? "[]"); }
    catch { return []; }
  });
  const ignore = (id: string) => {
    const next = [...ignored, id];
    setIgnored(next);
    localStorage.setItem("hatch_ignored_suggestions", JSON.stringify(next));
  };
  return { ignored, ignore };
}

interface HomeProps {
  data: AppData;
  inbox: InboxData;
  online: boolean | null;
  onOpenInbox: () => void;
  onSelectSession: (id: string) => void;
  onSelectSpace: (id: string) => void;
}

export function HomePage(p: HomeProps) {
  const { t } = useI18n();
  const { ignored, ignore } = useIgnored();
  const localPending = Object.entries(p.data.details).flatMap(([sid, d]) =>
    d.items.filter((i) => i.kind === "approval" && !i.decided)
      .map((i) => ({ sid, title: (i as { title: string }).title })),
  );
  const approvals = [...p.inbox.approvals].sort(
    (a, b) => Number(soon(b)) - Number(soon(a)),
  );
  const running = p.data.sessions.filter((s) => s.status === "run" && !s.archived);
  const delivered = p.data.artifacts.filter((a) => a.verified).slice(0, 6);
  const suggestions = [
    ...p.inbox.goals.filter((g) => g.status !== "done").slice(0, 2).map((g) => ({
      id: `goal-${g.id}`, title: g.title, basis: t("home.basisGoal", { title: g.title }),
    })),
    ...p.inbox.feed.slice(0, 1).map((f) => ({
      id: `feed-${f.id}`, title: f.title, basis: t("home.basisFeed"),
    })),
  ].filter((s) => !ignored.includes(s.id));

  return (
    <main className="page-scroll home-page">
      <h1 className="page-title">{t("home.title")}</h1>
      {p.online === false && <p className="muted-note">{t("home.offlineNote")}</p>}

      <section className="home-section">
        <h2>{t("home.today")}</h2>
        {approvals.length === 0 && localPending.length === 0 && p.inbox.questions.length === 0 && (
          <p className="muted-note">{t("home.emptyToday")}</p>
        )}
        {approvals.map((a) => (
          <button key={a.id} className="home-card" onClick={p.onOpenInbox}>
            <span className="home-card-t">
              {str(a.title) ?? t("approval.needTitle")}
              {soon(a) && <span className="pill amber">{t("home.expiresSoon")}</span>}
            </span>
            <span className="home-card-s">{t("home.basisApproval")}</span>
          </button>
        ))}
        {localPending.map((x, i) => (
          <button key={i} className="home-card" onClick={() => p.onSelectSession(x.sid)}>
            <span className="home-card-t">{x.title}</span>
            <span className="home-card-s">{t("home.basisApproval")}</span>
          </button>
        ))}
        {p.inbox.questions.map((q) => (
          <button key={q.id} className="home-card" onClick={p.onOpenInbox}>
            <span className="home-card-t">{str(q.text) ?? str(q.question) ?? q.id}</span>
            <span className="home-card-s">{t("home.basisQuestion")}</span>
          </button>
        ))}
        {suggestions.map((s) => (
          <div key={s.id} className="home-card static">
            <span className="home-card-t">{t("home.suggestion")}：{s.title}</span>
            <span className="home-card-s">{s.basis}</span>
            <button className="btn-link" onClick={() => ignore(s.id)}>{t("home.ignore")}</button>
          </div>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("home.running")}</h2>
        {running.length === 0 && <p className="muted-note">{t("home.emptyRunning")}</p>}
        {running.map((s) => (
          <button key={s.id} className="home-card" onClick={() => p.onSelectSession(s.id)}>
            <span className="home-card-t"><span className="sdot run" /> {s.title}</span>
            <span className="home-card-s">{t("task.stateRunning")}</span>
          </button>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("home.delivered")}</h2>
        {delivered.length === 0 && <p className="muted-note">{t("home.emptyDelivered")}</p>}
        {delivered.map((a) => (
          <button key={a.id} className="home-card" onClick={() => p.onSelectSession(a.sessionId)}>
            <span className="home-card-t">{a.title}</span>
            <span className="home-card-s">{a.kind.toUpperCase()} · {a.size} · {t("panel.verified")}</span>
          </button>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("home.pinnedSpaces")}</h2>
        <div className="home-spaces">
          {p.data.spaces.slice(0, 4).map((sp) => (
            <button key={sp.id} className="home-space" onClick={() => p.onSelectSpace(sp.id)}>
              <IconChip icon={sp.icon} color={sp.color} />
              <span>{sp.name}</span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

interface InboxProps {
  inbox: InboxData;
  localApprovals: { sessionId: string; itemId: string; approvalId: string; title: string; summary: string }[];
  onDecide: (sessionId: string, itemId: string, approvalId: string, ok: boolean) => Promise<void>;
  onSelectSession: (id: string) => void;
}

export function InboxPage(p: InboxProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [digests, setDigests] = useState<Record<string, string>>({});
  const login = p.inbox.tasks.filter((x) => x.blocked_kind === "login");
  const review = p.inbox.tasks.filter(
    (x) => x.blocked_kind === "verification" || x.status === "unknown",
  );

  useEffect(() => {
    for (const a of p.inbox.approvals) {
      void digest12(JSON.stringify(a)).then((h) =>
        setDigests((d) => ({ ...d, [a.id]: h })),
      );
    }
  }, [p.inbox.approvals]);

  async function decide(key: string, fn: () => Promise<void>) {
    if (busy[key]) return; // idempotent: ignore double clicks
    setBusy((b) => ({ ...b, [key]: true }));
    try { await fn(); } finally { setBusy((b) => ({ ...b, [key]: false })); }
  }

  const fields = (a: Approval) =>
    ([
      [t("inbox.account"), str(a.account) ?? str(a.from)],
      [t("inbox.recipient"), str(a.recipient) ?? str(a.to)],
      [t("inbox.amount"), a.amount != null ? String(a.amount) : undefined],
      [t("inbox.scope"), str(a.scope)],
      [t("inbox.expires"), expiry(a)],
    ] as [string, string | undefined][]).filter(([, v]) => v);

  return (
    <main className="page-scroll home-page">
      <h1 className="page-title">{t("inbox.title")}</h1>

      <section className="home-section">
        <h2>{t("inbox.approvals")}</h2>
        {p.inbox.approvals.length === 0 && p.localApprovals.length === 0 && (
          <p className="muted-note">{t("inbox.empty")}</p>
        )}
        {p.inbox.approvals.map((a) => (
          <div key={a.id} className="home-card static">
            <span className="home-card-t">
              {str(a.title) ?? t("approval.needTitle")}
              {soon(a) && <span className="pill amber">{t("home.expiresSoon")}</span>}
            </span>
            {fields(a).map(([k, v]) => (
              <span key={k} className="home-card-s">{k}：{v}</span>
            ))}
            <span className="home-card-s mono">
              {t("inbox.localDigest", { hash: digests[a.id] ?? "…" })}
            </span>
            <span className="inbox-actions">
              <button className="btn-primary" disabled={busy[a.id]}
                onClick={() => void decide(a.id, () => p.onDecide("", "", a.id, true))}>
                {busy[a.id] ? t("inbox.deciding") : t("approval.approve")}
              </button>
              <button className="btn" disabled={busy[a.id]}
                onClick={() => void decide(a.id, () => p.onDecide("", "", a.id, false))}>
                {t("approval.reject")}
              </button>
            </span>
          </div>
        ))}
        {p.localApprovals.map((x) => (
          <div key={x.itemId} className="home-card static">
            <span className="home-card-t">{x.title}</span>
            <span className="home-card-s">{x.summary}</span>
            <span className="inbox-actions">
              <button className="btn-primary" disabled={busy[x.itemId]}
                onClick={() => void decide(x.itemId, () => p.onDecide(x.sessionId, x.itemId, x.approvalId, true))}>
                {t("approval.approve")}
              </button>
              <button className="btn" disabled={busy[x.itemId]}
                onClick={() => void decide(x.itemId, () => p.onDecide(x.sessionId, x.itemId, x.approvalId, false))}>
                {t("approval.reject")}
              </button>
              <button className="btn-link" onClick={() => p.onSelectSession(x.sessionId)}>
                {t("nav.chat")}
              </button>
            </span>
          </div>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("inbox.questions")}</h2>
        {p.inbox.questions.length === 0 && <p className="muted-note">{t("inbox.empty")}</p>}
        {p.inbox.questions.map((q) => (
          <div key={q.id} className="home-card static">
            <span className="home-card-t">{str(q.text) ?? str(q.question) ?? q.id}</span>
            <span className="home-card-s">{t("inbox.answerHint")}</span>
          </div>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("inbox.login")}</h2>
        {login.length === 0 && <p className="muted-note">{t("inbox.empty")}</p>}
        {login.map((x) => (
          <div key={x.id} className="home-card static">
            <span className="home-card-t">{str(x.title) ?? x.id}</span>
            <span className="home-card-s">{t("inbox.loginHint")}</span>
          </div>
        ))}
      </section>

      <section className="home-section">
        <h2>{t("inbox.review")}</h2>
        {review.length === 0 && <p className="muted-note">{t("inbox.empty")}</p>}
        {review.map((x) => (
          <div key={x.id} className="home-card static">
            <span className="home-card-t">{str(x.title) ?? x.id}</span>
            <span className="home-card-s">{t("inbox.unknownFrozen")}</span>
          </div>
        ))}
      </section>
    </main>
  );
}

export function Onboarding({ online, onDone }: { online: boolean | null; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(
    () => localStorage.getItem("hatch_setting_assistantName")?.replace(/"/g, "") ?? "Hatch",
  );
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  function finish() {
    localStorage.setItem("hatch_onboarded", "1");
    localStorage.setItem("hatch_setting_assistantName", JSON.stringify(name || "Hatch"));
    onDone();
  }
  return (
    <div className="dialog-backdrop">
      <div className="dialog-card onboard">
        <div className="dialog-title">{t("onboard.title")}</div>
        <div className="onboard-rows">
          <div><span>{t("onboard.timezone")}</span><b>{tz}</b></div>
          <div>
            <span>{t("onboard.assistant")}</span>
            <input className="dialog-input onboard-input" value={name}
              onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <span>{t("onboard.capability")}</span>
            <b>{online ? t("onboard.online") : t("onboard.offline")}</b>
          </div>
        </div>
        <p className="muted-note">{t("onboard.dataNote")}</p>
        <div className="dialog-actions">
          <button className="btn" onClick={finish}>{t("onboard.skip")}</button>
          <button className="btn-primary" onClick={finish}>{t("onboard.start")}</button>
        </div>
      </div>
    </div>
  );
}
