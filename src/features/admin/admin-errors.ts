/** Zod errors arrive as a JSON list of issues; show the first message. */
export function errorMessage(err: unknown) {
  const message = err instanceof Error ? err.message : "Something went wrong.";
  try {
    const issues = JSON.parse(message) as { message?: string }[];
    if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
  } catch {
    // Not JSON: a plain server error message.
  }
  return message;
}
