/** Questions a signed-in member without Pro can ask in one day. Pro members have no such limit. */
export const FREE_QUESTIONS = 10;

const keyOf = (userId: string) => `civanta-assistant-questions:${userId}`;
const today = () => new Date().toDateString();

/** How many questions this member has asked today in this browser. */
export function questionsAsked(userId: string): number {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(userId)) ?? "{}") as Record<
      string,
      unknown
    >;
    const count = Number(saved["count"]);
    return saved["day"] === today() && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

/** Adds to today's count, or takes back a question that got no answer. Returns the new count. */
export function countQuestion(userId: string, by: 1 | -1): number {
  const count = Math.max(0, questionsAsked(userId) + by);
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify({ day: today(), count }));
  } catch {
    // Storage is blocked: the count then only lasts while the chat is open.
  }
  return count;
}
