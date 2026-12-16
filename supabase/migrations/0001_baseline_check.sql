-- Migration 0001: baseline check (READ-ONLY, changes nothing).
-- The core tables below predate this migration chain: no CREATE TABLE for
-- them exists in either repository, so this file only verifies presence.
-- Run it any time in the Supabase SQL Editor to confirm the expected shape.
-- Expected in production (2026-12-16 audit): 17 tables, RLS enabled on all,
-- anon privileges false, service_role working, zero policies.
-- currency_terms is intentionally absent in production (SQLite-only in
-- Worker; app_config.config.terms is authoritative).

select expected.table_name,
       to_regclass('public.' || expected.table_name) is not null as exists_in_db
from (values
  ('app_config'), ('server_config'), ('parallel_rates'), ('official_rates'),
  ('metal_rates'), ('exchange_rates'), ('rate_history_daily'),
  ('broadcast_log'), ('broadcast_state'), ('price_changes_log'),
  ('error_logs'), ('push_subscriptions'), ('visitor_messages'),
  ('visitor_logs'), ('analytics_events'), ('installs'), ('telegram_visits')
) as expected(table_name)
order by expected.table_name;

-- Functions the code calls; definitions for increment_telegram_visits also
-- predate this chain (no CREATE FUNCTION for it in either repository).
select to_regprocedure('public.increment_telegram_visits(text,text,text)') is not null
         as increment_telegram_visits_exists,
       to_regprocedure('public.patch_app_config(jsonb,text[])') is not null
         as patch_app_config_exists;
