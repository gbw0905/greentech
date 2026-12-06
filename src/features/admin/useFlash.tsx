import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";

/** Confirmation banner after a change; fades out on its own after a few seconds. */
export function useFlash() {
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = useCallback((next: string) => {
    window.clearTimeout(timer.current);
    setMessage(next);
    timer.current = window.setTimeout(() => setMessage(""), 6000);
  }, []);
  const banner = message ? (
    <p className="admin-flash" role="status">
      <CheckCircle2 size={18} aria-hidden="true" />
      {message}
    </p>
  ) : null;
  return { show, banner };
}
