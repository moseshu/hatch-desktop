import { useMemo } from "react";
import type { Approval } from "../../api";
import { ChatItems } from "../../components/Chat";
import type { InboxData } from "../../components/Home";
import { useI18n } from "../../i18n";
import type { AppData, Artifact, ChatItem, SessionDetail } from "../../types";
import { ArtifactShelf } from "./ArtifactShelf";
import { DecisionCard, type DecisionFact, type DecisionItem } from "./DecisionCard";
import { RunningTaskCard } from "./RunningTaskCard";

interface Props {
  data: AppData;
  inbox: InboxData;
  online: boolean | null;
  mainDetail: SessionDetail;
  userName: string;
  onDecide: (sessionId: string, itemId: string, approvalId: string, ok: boolean) => Promise<void>;
  onSelectSession: (id: string) => void;
  onOpenArtifact: (artifact: Artifact) => void;
  onEditApproval: (item: Extract<ChatItem, { kind: "approval" }>) => void;
  onToast: (msg: string) => void;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function extractFacts(a: Approval, t: (k: string) => string): DecisionFact[] {
  const candidates: [string, string | undefined][] = [
    [t("inbox.account"), str(a.account) ?? str(a.from)],
    [t("inbox.recipient"), str(a.recipient) ?? str(a.to)],
    [t("inbox.amount"), a.amount != null ? String(a.amount) : undefined],
    [t("inbox.scope"), str(a.scope)],
    [t("inbox.expires"), str(a.expires_at) ?? str(a.expiry) ?? str(a.deadline)],
  ];
  return candidates
    .filter(([, v]) => Boolean(v))
    .map(([label, value]) => ({ label, value: value! }));
}

function isExpiringSoon(a: Approval): boolean {
  const e = str(a.expires_at) ?? str(a.expiry) ?? str(a.deadline);
  return e ? Date.parse(e) - Date.now() < 24 * 3600_000 : false;
}

/**
 * Unified "Today" desk merging Home + Inbox + Main Chat into one calm entry point.
 * High-risk approval cards appear strictly on-demand when pending; otherwise the desk
 * stays pure and focused on active work, delivered artifacts, and direct conversation.
 */
export function TodayView({
  data,
  inbox,
  online,
  mainDetail,
  userName,
  onDecide,
  onSelectSession,
  onOpenArtifact,
  onEditApproval,
  onToast,
}: Props) {
  const { t, locale } = useI18n();

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    const key = h < 12 ? "today.morning" : h < 18 ? "today.afternoon" : "today.evening";
    return t(key, { name: userName });
  }, [t, userName]);

  const dateLine = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale, {
        month: "long",
        day: "numeric",
        weekday: "long",
      }).format(new Date());
    } catch {
      return new Date().toLocaleDateString();
    }
  }, [locale]);

  const decisions = useMemo<DecisionItem[]>(() => {
    const out: DecisionItem[] = [];
    const seenIds = new Set<string>();

    for (const a of inbox.approvals) {
      seenIds.add(a.id);
      out.push({
        key: `daemon-${a.id}`,
        approvalId: a.id,
        title: str(a.title) ?? t("approval.needTitle"),
        summary:
          str(a.summary) ?? str(a.description) ?? str(a.preview) ?? t("approval.consequence"),
        facts: extractFacts(a, t),
        rawPayload: JSON.stringify(a.payload ?? a, null, 2),
        expiresSoon: isExpiringSoon(a),
      });
    }

    for (const [sid, det] of Object.entries(data.details)) {
      const sess = data.sessions.find((s) => s.id === sid);
      for (const it of det.items) {
        if (it.kind !== "approval" || it.decided) continue;
        if (it.approvalId && seenIds.has(it.approvalId)) continue;
        out.push({
          key: `local-${sid}-${it.id}`,
          approvalId: it.approvalId,
          sessionId: sid,
          itemId: it.id,
          source: sess?.title,
          title: it.title,
          summary: it.summary,
          facts: [],
          rawPayload: it.fullText,
        });
      }
    }

    return out;
  }, [inbox.approvals, data.details, data.sessions, t]);

  const running = useMemo(
    () =>
      data.sessions.filter(
        (s) => s.status === "run" && !s.archived && s.id !== data.mainSessionId,
      ),
    [data.sessions, data.mainSessionId],
  );

  const delivered = useMemo(
    () => data.artifacts.filter((a) => a.verified).slice(0, 4),
    [data.artifacts],
  );

  const briefText =
    decisions.length > 0
      ? t("today.briefPending", { n: decisions.length, delivered: delivered.length })
      : running.length > 0
        ? t("today.briefRunning", { n: running.length })
        : t("today.briefQuiet");

  return (
    <main className="chat today-stage">
      <div className="today-inner">
        <section className="desk-hero">
          <div className="desk-date">
            <span>{dateLine}</span>
            {online === false && <span className="desk-offline"> · {t("home.offlineNote")}</span>}
          </div>
          <h1 className="desk-greeting">{greeting}</h1>
          <p className="desk-brief">{briefText}</p>
        </section>

        {decisions.length > 0 && (
          <section className="today-block">
            {decisions.map((d, idx) => (
              <DecisionCard
                key={d.key}
                item={d}
                isPrimary={idx === 0}
                onDecide={(ok) => onDecide(d.sessionId ?? "", d.itemId ?? "", d.approvalId, ok)}
                onOpenSession={d.sessionId ? () => onSelectSession(d.sessionId!) : undefined}
              />
            ))}
          </section>
        )}

        {running.length > 0 && (
          <section className="today-block">
            <div className="desk-section-head">{t("today.running")}</div>
            <div className="today-stack">
              {running.map((s) => (
                <RunningTaskCard
                  key={s.id}
                  session={s}
                  plan={data.details[s.id]?.plan}
                  onSelect={() => onSelectSession(s.id)}
                />
              ))}
            </div>
          </section>
        )}

        {delivered.length > 0 && (
          <section className="today-block">
            <div className="desk-section-head">{t("today.delivered")}</div>
            <ArtifactShelf artifacts={delivered} onOpenArtifact={onOpenArtifact} />
          </section>
        )}

        {mainDetail.items.length > 0 && (
          <section className="today-chat-stream">
            <div className="desk-section-head">{t("sidebar.mainChat")}</div>
            <ChatItems
              items={mainDetail.items}
              artifacts={data.artifacts}
              onOpenArtifact={(id) => {
                const found = data.artifacts.find((a) => a.id === id);
                if (found) onOpenArtifact(found);
              }}
              onDecide={(itemId, approvalId, ok) =>
                void onDecide(data.mainSessionId, itemId, approvalId, ok)
              }
              onEditApproval={onEditApproval}
              onToast={onToast}
            />
          </section>
        )}
      </div>
    </main>
  );
}
