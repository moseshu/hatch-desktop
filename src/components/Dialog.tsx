import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";

export interface DialogSpec {
  title: string;
  /** present = text input dialog, absent = confirm dialog */
  initial?: string;
  confirmLabel?: string;
  danger?: boolean;
  onSubmit: (value: string) => void;
}

/** In-product dialog replacing window.prompt/confirm. */
export function Dialog({
  spec,
  onClose,
}: {
  spec: DialogSpec;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(spec.initial ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  const submit = () => {
    spec.onSubmit(value.trim());
    onClose();
  };
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog-card" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-title">{spec.title}</div>
        {spec.initial !== undefined && (
          <input
            ref={inputRef}
            className="dialog-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") onClose();
            }}
          />
        )}
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>
            {t("dialog.cancel")}
          </button>
          <button
            className={`btn btn-primary${spec.danger ? " btn-danger" : ""}`}
            onClick={submit}
          >
            {spec.confirmLabel ?? t("dialog.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
