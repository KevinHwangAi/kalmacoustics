-- ============================================================================
-- KalmAcoustics 增量升级脚本：为 site_settings 新增 Google Tag / Google Ads 转化追踪字段
-- 使用方法：当你准备填写 Google Analytics 4 (G-...) 或 Google Ads (AW-...) ID 时，
--           在 Supabase -> SQL Editor 执行以下 2 行即可（幂等安全，不影响任何已有数据）
-- ============================================================================

alter table public.site_settings
  add column if not exists google_tag_id text not null default '',
  add column if not exists google_ads_send_to text not null default '';
