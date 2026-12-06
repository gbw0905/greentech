-- Admin-managed Pro access: optional expiry on premium_members plus a log of every
-- grant and revoke made from the admin portal. Only the server (service role) writes
-- these; admin access is checked against ADMIN_EMAILS.

-- Members can read their own row, so who made a change lives only in premium_member_events.
ALTER TABLE public.premium_members
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;

CREATE TABLE IF NOT EXISTS public.premium_member_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  action text NOT NULL CHECK (action IN ('grant', 'revoke')),
  expires_at timestamptz,
  note text,
  actor_email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.premium_member_events TO service_role;

-- RLS with no policies: signed-in users and anonymous visitors get nothing.
ALTER TABLE public.premium_member_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS premium_member_events_email_created_idx
  ON public.premium_member_events (lower(email), created_at DESC);

-- Per-user calculator activity for the admin Users page (service role only).
CREATE OR REPLACE FUNCTION public.admin_user_activity()
RETURNS TABLE (
  user_id uuid,
  plants bigint,
  calculations bigint,
  ci_runs bigint,
  last_activity timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH activity AS (
    SELECT user_id, 1 AS plants, 0 AS calculations, 0 AS ci_runs, updated_at AS at FROM civanta_plants
    UNION ALL
    SELECT user_id, 0, 1, 0, created_at FROM civanta_calculations
    UNION ALL
    SELECT user_id, 0, 0, 1, updated_at FROM ci_runs
  )
  SELECT user_id, sum(plants), sum(calculations), sum(ci_runs), max(at)
  FROM activity
  GROUP BY user_id;
$$;

REVOKE ALL ON FUNCTION public.admin_user_activity() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_user_activity() TO service_role;
