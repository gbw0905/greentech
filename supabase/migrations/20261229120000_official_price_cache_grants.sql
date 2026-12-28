-- 20261116120000_official_price_cache.sql created the table without grants, so a
-- project that does not grant new tables by default denies access to it. The
-- server reads and writes it with the service role; browsers never use it.

GRANT SELECT, INSERT, UPDATE ON public.official_price_cache TO service_role;
