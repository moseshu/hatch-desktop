import { useState } from "react";
import { useI18n } from "../i18n";

interface Props {
  onReconnect: () => void;
}

/**
 * Friendly graphical offline banner: leads with a one-click reconnect action
 * and tucks the CLI command into an expandable developer hint.
 */
export function OfflineBanner({ onReconnect }: Props) {
  const { t, locale } = useI18n();
  const isZh = locale.toLowerCase().startsWith("zh");
  const [showCli, setShowCli] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyCmd() {
    try {
      await navigator.clipboard.writeText("hatch daemon run --api");
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="offline-banner">
      <div className="offline-main">
        <span className="offline-dot" aria-hidden="true" />
        <div className="offline-copy">
          <b>{t("chat.offline")}</b>
          <span>{t("chat.offlineHint")}</span>
        </div>
        <button type="button" className="btn" onClick={onReconnect}>
          {t("chat.reconnect")}
        </button>
        <button
          type="button"
          className="btn-link"
          onClick={() => setShowCli((s) => !s)}
        >
          {showCli
            ? isZh ? "收起命令 ▾" : "Hide command ▾"
            : isZh ? "手动启动 ▸" : "Manual start ▸"}
        </button>
      </div>
      {showCli && (
        <div className="offline-cli">
          <code>hatch daemon run --api</code>
          <button type="button" className="copy-btn" onClick={() => void copyCmd()}>
            {copied ? t("chat.copied") : t("chat.copy")}
          </button>
        </div>
      )}
    </div>
  );
}
