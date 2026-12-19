import { useI18n } from "../../i18n";
import type { Artifact } from "../../types";

interface Props {
  artifacts: Artifact[];
  onOpenArtifact: (artifact: Artifact) => void;
}

/** Two-column delivered artifact shelf with faint dot-grid miniature previews. */
export function ArtifactShelf({ artifacts, onOpenArtifact }: Props) {
  const { t } = useI18n();
  if (artifacts.length === 0) return null;

  return (
    <div className="shelf-grid">
      {artifacts.map((a) => (
        <button
          key={a.id}
          type="button"
          className="shelf-card rich"
          onClick={() => onOpenArtifact(a)}
        >
          <div className="thumb" aria-hidden="true">
            <div className="thumb-page">
              {a.kind === "html" || a.kind === "table" ? (
                <div className="thumb-bars">
                  <i style={{ height: "46%" }} />
                  <i style={{ height: "74%" }} />
                  <i style={{ height: "100%" }} />
                  <i style={{ height: "62%" }} />
                  <i style={{ height: "38%", opacity: 0.35 }} />
                </div>
              ) : (
                <>
                  <span className="tl-h" />
                  <span className="tl-l" style={{ width: "92%" }} />
                  <span className="tl-l" style={{ width: "80%" }} />
                  <span className="tl-l" style={{ width: "86%" }} />
                  <span className="tl-l" style={{ width: "58%" }} />
                </>
              )}
            </div>
          </div>

          <div className="shelf-body">
            <div className="shelf-meta">
              <div className="shelf-t">{a.title}</div>
              <div className="shelf-s">
                {a.kind.toUpperCase()} · {a.size}
              </div>
            </div>
            {a.verified && <span className="shelf-tag">✓ {t("panel.verified")}</span>}
          </div>
        </button>
      ))}
    </div>
  );
}
