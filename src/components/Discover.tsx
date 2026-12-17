import { useEffect, useState } from "react";
import {
  createGoal,
  listConnectors,
  listFeed,
  listGoals,
  listIdeas,
  listJobs,
  patchJob,
  runJob,
  deleteJob,
  listJobRuns,
  type JobInfo,
  type JobRunInfo,
  type ConnectorInfo,
  type FeedInfo,
  type GoalInfo,
  type IdeaInfo,
} from "../api";
import { useI18n } from "../i18n";
import { Icon } from "./icons";
import { Markdown } from "./markdown";

type Tab = "feed" | "ideas" | "goals" | "jobs" | "connectors";

/** Updates page (design §15.2): feed, ideas, goals, connectors —
 *  all read from daemon; honest empty state when offline. */
export function DiscoverPage({
  online,
  initialTab,
  onClose,
}: {
  online: boolean;
  initialTab: Tab;
  onClose: () => void;
}) {
  const { t, fmtDate } = useI18n();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [feed, setFeed] = useState<FeedInfo[]>([]);
  const [ideas, setIdeas] = useState<IdeaInfo[]>([]);
  const [goals, setGoals] = useState<GoalInfo[]>([]);
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([]);
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [runs, setRuns] = useState<Record<string, JobRunInfo[]>>({});
  const [openRuns, setOpenRuns] = useState<string | null>(null);
  const [jobNotice, setJobNotice] = useState("");
  const [goalTitle, setGoalTitle] = useState("");

  useEffect(() => {
    if (!online) return;
    void listFeed().then(setFeed).catch(() => undefined);
    void listIdeas().then(setIdeas).catch(() => undefined);
    void listGoals().then(setGoals).catch(() => undefined);
    void listConnectors().then(setConnectors).catch(() => undefined);
    void listJobs().then(setJobs).catch(() => undefined);
  }, [online]);

  const tabs: { id: Tab; icon: string; label: string }[] = [
    { id: "feed", icon: "megaphone", label: t("discover.feed") },
    { id: "ideas", icon: "sparkles", label: t("discover.ideas") },
    { id: "goals", icon: "shield", label: t("discover.goals") },
    { id: "jobs", icon: "clipboard", label: t("discover.jobs") },
    { id: "connectors", icon: "link", label: t("discover.connectors") },
  ];

  return (
    <div className="settings-page">
      <nav className="set-nav">
        <button className="set-back" onClick={onClose}>
          ← {t("discover.back")}
        </button>
        <div className="set-nav-group">{t("discover.title")}</div>
        {tabs.map((x) => (
          <button
            key={x.id}
            className={tab === x.id ? "sel" : ""}
            onClick={() => setTab(x.id)}
          >
            <Icon name={x.icon} size={16} /> {x.label}
          </button>
        ))}
      </nav>
      <div className="set-body">
        <div className="set-inner">
          <h3>{tabs.find((x) => x.id === tab)?.label}</h3>
          {!online && tab === "jobs" && <p className="notice">{t("discover.jobsHint")}</p>}
          {!online && <p className="notice">{t("discover.empty")}</p>}
          {online && tab === "feed" &&
            (feed.length === 0 ? (
              <p className="notice">{t("discover.empty")}</p>
            ) : (
              feed.map((f) => (
                <div key={f.id} className="set-row">
                  <div className="set-row-text">
                    <div className="set-row-title">{f.title}</div>
                    <Markdown text={f.content} />
                  </div>
                </div>
              ))
            ))}
          {online && tab === "ideas" &&
            (ideas.length === 0 ? (
              <p className="notice">{t("discover.empty")}</p>
            ) : (
              ideas.map((i) => (
                <div key={i.id} className="set-row">
                  <div className="set-row-text">
                    <div className="set-row-title">{i.text}</div>
                    <div className="set-row-hint">{i.source ?? ""}</div>
                  </div>
                </div>
              ))
            ))}
          {online && tab === "goals" && (
            <>
              <div className="token-box" style={{ marginBottom: 16 }}>
                <input
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder={t("discover.goalPlaceholder")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && goalTitle.trim()) {
                      void createGoal(goalTitle.trim()).then((g) => {
                        setGoals((prev) => [g, ...prev]);
                        setGoalTitle("");
                      });
                    }
                  }}
                />
                <button
                  className="btn"
                  onClick={() => {
                    if (!goalTitle.trim()) return;
                    void createGoal(goalTitle.trim()).then((g) => {
                      setGoals((prev) => [g, ...prev]);
                      setGoalTitle("");
                    });
                  }}
                >
                  {t("discover.addGoal")}
                </button>
              </div>
              {goals.length === 0 ? (
                <p className="notice">{t("discover.empty")}</p>
              ) : (
                goals.map((g) => (
                  <div key={g.id} className="set-row">
                    <div className="set-row-text">
                      <div className="set-row-title">{g.title}</div>
                      <div className="set-row-hint">{g.status}</div>
                    </div>
                    {g.attention && <span className="pill">{g.attention}</span>}
                  </div>
                ))
              )}
            </>
          )}
          {online && tab === "jobs" && (
            <>
              <p className="notice">{t("discover.jobsHint")}</p>
              {jobNotice && <p className="notice">{jobNotice}</p>}
              {jobs.length === 0 ? (
                <p className="notice">{t("discover.empty")}</p>
              ) : (
                jobs.map((j) => (
                  <div key={j.id}>
                    <div className="set-row">
                      <div className="set-row-text">
                        <div className="set-row-title">{j.name}</div>
                        <div className="set-row-hint">
                          {j.schedule} · {j.kind}
                          {j.next_run_at
                            ? ` · ${t("discover.nextRun", { time: fmtDate(Date.parse(j.next_run_at)) })}`
                            : ""}
                        </div>
                      </div>
                      <button
                        className={`switch${j.enabled ? " on" : ""}`}
                        onClick={() => {
                          void patchJob(j.id, { enabled: !j.enabled })
                            .then(() =>
                              setJobs((prev) =>
                                prev.map((x) => (x.id === j.id ? { ...x, enabled: !x.enabled } : x)),
                              ),
                            )
                            .catch((e) => setJobNotice(t("chat.requestFailed", { error: String(e) })));
                        }}
                      >
                        <span />
                      </button>
                      <button
                        className="btn"
                        onClick={() => {
                          void runJob(j.id)
                            .then(async () => {
                              setJobNotice(`${j.name} · ${t("verified.done")}`);
                              const r = await listJobRuns(j.id);
                              setRuns((prev) => ({ ...prev, [j.id]: r }));
                              setJobs(await listJobs());
                            })
                            .catch((e) => setJobNotice(t("chat.requestFailed", { error: String(e) })));
                        }}
                      >
                        {t("discover.runNow")}
                      </button>
                      <button
                        className="btn"
                        onClick={() => {
                          if (openRuns === j.id) {
                            setOpenRuns(null);
                            return;
                          }
                          setOpenRuns(j.id);
                          void listJobRuns(j.id)
                            .then((r) => setRuns((prev) => ({ ...prev, [j.id]: r })))
                            .catch((e) => setJobNotice(t("chat.requestFailed", { error: String(e) })));
                        }}
                      >
                        {t("discover.history")}
                      </button>
                      <button
                        className="btn danger"
                        onClick={() => {
                          if (!window.confirm(t("discover.deleteJobConfirm", { name: j.name }))) return;
                          void deleteJob(j.id)
                            .then(() => setJobs((prev) => prev.filter((x) => x.id !== j.id)))
                            .catch((e) => setJobNotice(t("chat.requestFailed", { error: String(e) })));
                        }}
                      >
                        {t("library.delete")}
                      </button>
                    </div>
                    {openRuns === j.id &&
                      ((runs[j.id] ?? []).length === 0 ? (
                        <p className="notice">{t("discover.noRuns")}</p>
                      ) : (
                        (runs[j.id] ?? []).map((r) => (
                          <div key={r.id} className="set-row">
                            <div className="set-row-text">
                              <div className="set-row-title">
                                {fmtDate(Date.parse(r.started_at))} · {r.status}
                              </div>
                              {(r.summary || r.error) && (
                                <div className="set-row-hint">{r.error || r.summary}</div>
                              )}
                            </div>
                          </div>
                        ))
                      ))}
                  </div>
                ))
              )}
            </>
          )}
          {online && tab === "connectors" &&
            (connectors.length === 0 ? (
              <p className="notice">{t("discover.connectorsEmpty")}</p>
            ) : (
              connectors.map((c, i) => (
                <div key={String(c.name ?? i)} className="set-row">
                  <div className="set-row-title">{String(c.name ?? "?")}</div>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
}
