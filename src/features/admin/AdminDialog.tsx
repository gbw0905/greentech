import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * Modal dialog on the native <dialog> element: focus stays inside, Esc and a click on the
 * backdrop close it.
 */
export function AdminDialog({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Start in the first field rather than on the close button.
      dialog.querySelector<HTMLElement>("input, select, textarea")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      aria-labelledby="admin-dialog-title"
      onClose={onClose}
      onClick={(e) => {
        // The dialog element itself is only the target when the backdrop is clicked.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open ? (
        <div className="admin-dialog-body">
          <header className="admin-dialog-header">
            <h2 id="admin-dialog-title">{title}</h2>
            <button
              type="button"
              className="admin-dialog-close"
              aria-label="Close"
              onClick={onClose}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          {description ? <p className="admin-muted">{description}</p> : null}
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
