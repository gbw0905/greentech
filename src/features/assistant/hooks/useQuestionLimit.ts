import { useEffect, useState } from "react";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { usePremium } from "@/features/premium/hooks/usePremium";
import { countQuestion, FREE_QUESTIONS, questionsAsked } from "../questions";

/**
 * Who may send a message: nobody signed out, 10 a day without Pro, no daily limit with Pro.
 * This is only what the page allows. `/api/chat` has to check the same to make it certain.
 */
export function useQuestionLimit() {
  const { user } = useAuthSession();
  const { loading, premium, signedIn } = usePremium();
  const userId = user?.id;
  const [asked, setAsked] = useState(0);
  useEffect(() => setAsked(userId ? questionsAsked(userId) : 0), [userId]);

  const limited = signedIn && !loading && !premium;
  const left = Math.max(0, FREE_QUESTIONS - asked);
  return {
    loading,
    signedOut: !loading && !signedIn,
    /** Questions left today, or null when there is no daily limit. */
    left: limited ? left : null,
    /** Counts a question and says whether it may be sent. */
    take() {
      if (loading || !userId) return false;
      if (premium) return true;
      // Another tab may have used some.
      const used = Math.max(asked, questionsAsked(userId));
      if (used >= FREE_QUESTIONS) {
        setAsked(used);
        return false;
      }
      countQuestion(userId, 1);
      setAsked(used + 1);
      return true;
    },
    /** A question that failed does not count. */
    giveBack() {
      if (!userId || premium) return;
      countQuestion(userId, -1);
      setAsked((count) => Math.max(0, count - 1));
    },
  };
}
