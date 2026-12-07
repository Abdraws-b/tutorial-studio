import { useEffect, useRef } from "react";

export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = "Keep working",
  danger,
  onConfirm,
  onCancel,
}) {
  const keep = useRef();
  useEffect(() => {
    keep.current?.focus();
    const k = (e) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  return (
    <div
      className="dialog"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="dlg-t"
    >
      <div className="dlg-card">
        <h2 id="dlg-t" className="s">
          {title}
        </h2>
        <div className="dlg-body">{children}</div>
        <div className="row">
          <button ref={keep} className="btn" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            className={"btn o" + (danger ? " danger" : "")}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
