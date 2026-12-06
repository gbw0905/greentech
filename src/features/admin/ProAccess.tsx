import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { setProAccessFn } from "@/features/admin/server-functions";
import { formatDate, type AdminPro } from "@/features/admin/users-contracts";

const DAY = 24 * 60 * 60 * 1000;

const EXPIRY_OPTIONS = [
  { value: "none", label: "No expiry" },
  { value: "14", label: "14 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "date", label: "Pick a date" },
] as const;

type Expiry = (typeof EXPIRY_OPTIONS)[number]["value"];

const STATUS_LABEL: Record<AdminPro["status"], string> = {
  builtin: "Pro (permanent)",
  pro: "Pro",
  expired: "Expired",
  revoked: "Revoked",
  none: "Free",
};

export function ProBadge({ pro }: { pro: AdminPro }) {
  return (
    <span className={`admin-pro-badge ${pro.status}`}>
      {STATUS_LABEL[pro.status]}
      {pro.status === "pro" && pro.expiresAt ? (
        <small>until {formatDate(pro.expiresAt)}</small>
      ) : null}
      {pro.status === "expired" && pro.expiresAt ? (
        <small>on {formatDate(pro.expiresAt)}</small>
      ) : null}
    </span>
  );
}

function expiryIso(expiry: Expiry, date: string) {
  if (expiry === "none") return null;
  // A picked date runs to the end of that day (UTC).
  if (expiry === "date") return date ? new Date(`${date}T23:59:59Z`).toISOString() : null;
  return new Date(Date.now() + Number(expiry) * DAY).toISOString();
}

/**
 * Grant form (expiry + note) for one email. With `askEmail`, the admin types the email,
 * which also covers people who haven't signed up yet.
 */
export function GrantProForm({
  email: fixedEmail,
  askEmail = false,
  onDone,
  onCancel,
}: {
  email?: string;
  askEmail?: boolean;
  onDone: (message: string) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [expiry, setExpiry] = useState<Expiry>("none");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (expiry === "date" && !date) {
      setError("Pick an expiry date.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const expiresAt = expiryIso(expiry, date);
      await setProAccessFn({ data: { email, action: "grant", expiresAt, note } });
      if (askEmail) {
        setEmail("");
        setNote("");
      }
      await onDone(
        `Pro granted to ${email.trim().toLowerCase()}${expiresAt ? ` until ${formatDate(expiresAt)}` : ""}.`,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="admin-pro-form" onSubmit={submit} aria-busy={busy}>
      {askEmail ? (
        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            disabled={busy}
          />
        </label>
      ) : null}
      <label>
        Expires
        <select
          value={expiry}
          onChange={(e) => setExpiry(e.target.value as Expiry)}
          disabled={busy}
        >
          {EXPIRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {expiry === "date" ? (
        <label>
          Date
          <input
            type="date"
            required
            value={date}
            min={new Date(Date.now() + DAY).toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
            disabled={busy}
          />
        </label>
      ) : null}
      <label className="admin-pro-form-note">
        Note (optional)
        <input
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. paid invoice #12, trial"
          disabled={busy}
        />
      </label>
      <div className="admin-pro-form-actions">
        <button type="submit" className="admin-button" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          Grant Pro
        </button>
        {onCancel ? (
          <button
            type="button"
            className="admin-button secondary"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="admin-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Revoke button that asks "are you sure?" in place before revoking. */
export function RevokeProButton({
  email,
  onDone,
}: {
  email: string;
  onDone: (message: string) => void | Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function revoke() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await setProAccessFn({ data: { email, action: "revoke" } });
      setConfirming(false);
      await onDone(`Pro revoked for ${email}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button type="button" className="admin-button danger" onClick={() => setConfirming(true)}>
        Revoke Pro
      </button>
    );
  }
  return (
    <span className="admin-confirm" role="group" aria-label={`Revoke Pro for ${email}`}>
      <span>Revoke Pro?</span>
      <button type="button" className="admin-button danger" onClick={revoke} disabled={busy}>
        {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Yes, revoke
      </button>
      <button
        type="button"
        className="admin-button secondary"
        onClick={() => {
          setConfirming(false);
          setError("");
        }}
        disabled={busy}
      >
        Cancel
      </button>
      {error ? (
        <span className="admin-inline-error" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Opens the admin's mail app with a message to this user. */
export function EmailUserButton({ email }: { email: string }) {
  return (
    <a
      className="admin-button secondary"
      href={`mailto:${email}?subject=${encodeURIComponent("Your CIVanta calculator access")}`}
    >
      <Mail size={14} aria-hidden="true" />
      Email
    </a>
  );
}

/** Zod errors arrive as a JSON list of issues; show the first message. */
function errorMessage(err: unknown) {
  const message = err instanceof Error ? err.message : "Something went wrong.";
  try {
    const issues = JSON.parse(message) as { message?: string }[];
    if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
  } catch {
    // Not JSON: a plain server error message.
  }
  return message;
}
