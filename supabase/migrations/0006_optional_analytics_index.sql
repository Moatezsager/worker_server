-- Migration 0006 (OPTIONAL): speed index for analytics retention deletes.
-- STATUS: unconfirmed in production; safe to run once, on its own, any time.
-- The Web app already deletes analytics_events older than 90 days itself
-- (Dollar/server/services/retention.service.ts). Do NOT schedule the pg_cron
-- job from the old Dollar/supabase_analytics_retention.sql alongside it.
-- CREATE INDEX CONCURRENTLY cannot run inside a transaction block: paste
-- only the statement below into the SQL Editor and run it alone.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_analytics_events_created_at
  ON public.analytics_events (created_at);
