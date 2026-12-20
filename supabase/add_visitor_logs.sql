-- ============================================================================
-- KalmAcoustics 访客 IP、国家城市、跳转来源网站与站内轨迹日志表（增量升级脚本）
-- 使用方法：打开 Supabase -> SQL Editor -> New query -> 粘贴全文 -> 点击 Run
-- ============================================================================

create table if not exists public.visitor_logs (
  id text primary key default ('vis-' || (extract(epoch from now()) * 1000)::bigint::text || '-' || substr(md5(random()::text), 1, 5)),
  visitor_id text not null default '',
  ip_address text not null default '',
  country text not null default '',
  city text not null default '',
  device_type text not null default '',
  source_label text not null default '直接访问',
  referrer_url text not null default '',
  page_path text not null default '/',
  event_type text not null default 'page_view',
  target_code text not null default '',
  is_admin_device boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_visitor_logs_created_at
  on public.visitor_logs (created_at desc);

alter table public.visitor_logs enable row level security;

-- 允许官网访客与服务端采集接口匿名写入访问记录（限制字段长度防滥用）
drop policy if exists "visitor_logs_public_insert" on public.visitor_logs;
create policy "visitor_logs_public_insert"
  on public.visitor_logs
  for insert
  to anon, authenticated
  with check (
    char_length(referrer_url) <= 2000
    and char_length(page_path) <= 500
    and char_length(target_code) <= 200
  );

-- 严格隐私保护：仅白名单管理员可读取、筛选与清理访客 IP 日志
drop policy if exists "visitor_logs_admin_all" on public.visitor_logs;
create policy "visitor_logs_admin_all"
  on public.visitor_logs
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

grant insert on public.visitor_logs to anon, authenticated;
grant all on public.visitor_logs to authenticated;
