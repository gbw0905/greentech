import { useNavigate } from "@tanstack/react-router";
import { useRef } from "react";
import { startNewFile } from "../new-file-name";

/** Asks for the name first; the setup page asks for everything else. */
export function NewFileDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  return (
    <>
      <button
        type="button"
        className="inspector-button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        + New file
      </button>
      <dialog ref={dialog} className="inspector-dialog" aria-labelledby="inspector-new-title">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const name = String(new FormData(event.currentTarget).get("name")).trim();
            if (!name) return;
            startNewFile(name);
            void navigate({ to: "/civanta/inspector/new" });
          }}
        >
          <h2 id="inspector-new-title">New verification file</h2>
          <label>
            Plant name
            <input
              name="name"
              required
              pattern=".*\S.*"
              title="Enter the plant's name"
              maxLength={120}
              autoComplete="off"
              placeholder="e.g. Prairie Ethanol"
            />
          </label>
          <div className="inspector-dialog-actions">
            <button
              type="button"
              className="inspector-button secondary"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button className="inspector-button">Continue</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
