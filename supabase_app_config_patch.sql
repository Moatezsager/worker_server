-- Canonical numbered chain: worker_server/supabase/migrations/0005_patch_app_config.sql
-- See worker_server/supabase/migrations/README-AR.md for status. This file is kept for existing references.
-- ترقيع ذري لإعدادات app_config: يدمج المفاتيح المتغيرة فقط ويحذف المطلوب،
-- فلا يمسح حفظ خدمةٍ تعديلَ الخدمة الأخرى المتزامن. نفّذه مرة واحدة في Supabase.
begin;

create or replace function public.patch_app_config(patch jsonb, delete_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_config (id, config)
  values (1, coalesce(patch, '{}'::jsonb))
  on conflict (id) do update
  set config = (coalesce(public.app_config.config, '{}'::jsonb)
                - coalesce(delete_keys, '{}'::text[]))
               || coalesce(patch, '{}'::jsonb);
end;
$$;

revoke all on function public.patch_app_config(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.patch_app_config(jsonb, text[]) to service_role;

notify pgrst, 'reload schema';
commit;
