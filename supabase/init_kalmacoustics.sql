-- ============================================================================
-- KalmAcoustics 多系列外贸独立站 + 管理后台 Supabase 一键初始化脚本
-- 使用方法：打开 Supabase 后台 -> 左侧 SQL Editor -> New query -> 粘贴全文 -> 点击 Run
-- 可重复执行（幂等设计），不会破坏已有真实询盘数据
-- ============================================================================

-- 1. 管理员邮箱白名单表（防止陌生人自行注册 Supabase Auth 后越权进入后台）
create table if not exists public.admin_users (
  email text primary key,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

insert into public.admin_users (email)
values
  ('kevin@kalmacoustics.com'),
  ('info@kalmacoustics.com')
on conflict (email) do nothing;

-- 安全校验函数：仅当已登录用户的 JWT 邮箱存在于 admin_users 白名单时返回 true
create or replace function public.is_kalm_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

drop policy if exists "admin_users_select_self" on public.admin_users;
create policy "admin_users_select_self"
  on public.admin_users
  for select
  to authenticated
  using (public.is_kalm_admin());

-- ============================================================================
-- 2. 产品系列表（KalmSpace 静音舱 / KalmDesign 隔音吸音板 / 未来新系列）
-- ============================================================================
create table if not exists public.series (
  id text primary key,
  slug text not null unique,
  name text not null,
  category_label text not null default '',
  tagline text not null default '',
  cover_image text not null default '',
  pdf_url text not null default '',
  status text not null default 'draft' check (status in ('published', 'draft')),
  sort_order integer not null default 99,
  updated_at date not null default current_date
);

alter table public.series enable row level security;

drop policy if exists "series_public_read_published" on public.series;
create policy "series_public_read_published"
  on public.series
  for select
  to anon, authenticated
  using (status = 'published' or public.is_kalm_admin());

drop policy if exists "series_admin_write" on public.series;
create policy "series_admin_write"
  on public.series
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

-- ============================================================================
-- 3. 产品与扩品 SKU 表（支持动态 JSONB 规格参数，兼容静音舱与声学板材）
-- ============================================================================
create table if not exists public.products (
  id text primary key,
  series_id text not null references public.series(id) on update cascade on delete restrict,
  code text not null,
  category text not null default '',
  badge text not null default '',
  name text not null,
  subtitle text not null default '',
  moq text not null default '',
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('published', 'draft')),
  sort_order integer not null default 99,
  scene_photo text not null default '',
  scene_caption text not null default 'Architectural Commercial Scene',
  real_photos jsonb not null default '[]'::jsonb,
  highlights jsonb not null default '[]'::jsonb,
  specs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "products_public_read_published" on public.products;
create policy "products_public_read_published"
  on public.products
  for select
  to anon, authenticated
  using (status = 'published' or public.is_kalm_admin());

drop policy if exists "products_admin_write" on public.products;
create policy "products_admin_write"
  on public.products
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

-- ============================================================================
-- 4. B2B 询盘线索 CRM 表（前台访客仅允许匿名写入，仅管理员可查看/修改/删除）
-- ============================================================================
create table if not exists public.inquiries (
  id text primary key default ('inq-' || (extract(epoch from now()) * 1000)::bigint::text || '-' || substr(md5(random()::text), 1, 5)),
  customer_name text not null default 'Website B2B Visitor',
  phone text not null default '',
  email text not null default '',
  country text not null default '',
  city text not null default '',
  buyer_role text not null default '',
  series_ids jsonb not null default '["kalmspace"]'::jsonb,
  models jsonb not null default '[]'::jsonb,
  wall_tier text not null default '',
  volume text not null default '',
  scene text not null default '',
  source text not null default '官网询盘抽屉',
  channel text not null default 'whatsapp',
  brief_message text not null default '',
  stage text not null default 'new',
  next_follow_up date default current_date,
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.inquiries enable row level security;

drop policy if exists "inquiries_public_insert" on public.inquiries;
create policy "inquiries_public_insert"
  on public.inquiries
  for insert
  to anon, authenticated
  with check (
    char_length(customer_name) <= 200
    and char_length(brief_message) <= 5000
  );

drop policy if exists "inquiries_admin_all" on public.inquiries;
create policy "inquiries_admin_all"
  on public.inquiries
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

-- ============================================================================
-- 5. 站点全局配置表（单行 id = 'global'）
-- ============================================================================
create table if not exists public.site_settings (
  id text primary key default 'global' check (id = 'global'),
  parent_brand text not null default 'KalmAcoustics',
  domain text not null default 'kalmacoustics.com',
  whatsapp_number_raw text not null default '8619521205882',
  whatsapp_display text not null default '+86 195 2120 5882',
  general_email text not null default 'info@kalmacoustics.com',
  director_email text not null default 'kevin@kalmacoustics.com',
  contact_person text not null default 'Kevin',
  factory_base text not null default 'Panyu District, Guangzhou & Foshan Industrial Base, Guangdong, China',
  production_lead_time text not null default '7–10 Working Days',
  catalog_pdf_url text not null default '/assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
  meta_pixel_id text not null default '',
  google_tag_id text not null default '',
  google_ads_send_to text not null default '',
  factory_photos jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_settings enable row level security;

drop policy if exists "site_settings_public_read" on public.site_settings;
create policy "site_settings_public_read"
  on public.site_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "site_settings_admin_write" on public.site_settings;
create policy "site_settings_admin_write"
  on public.site_settings
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

-- ============================================================================
-- 6. 显式角色授权（确保 PostgREST Data API 正常访问）
-- ============================================================================
grant usage on schema public to anon, authenticated;
grant execute on function public.is_kalm_admin() to anon, authenticated;

grant select on public.series, public.products, public.site_settings to anon, authenticated;
grant insert on public.inquiries to anon, authenticated;

grant select on public.admin_users to authenticated;
grant all on public.series, public.products, public.inquiries, public.site_settings to authenticated;

-- ============================================================================
-- 7. 云端媒体存储桶（kalm-media：用于后台直传产品图片与新版 PDF 画册）
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('kalm-media', 'kalm-media', true, 20971520)
on conflict (id) do update set public = true, file_size_limit = 20971520;

drop policy if exists "kalm_media_public_read" on storage.objects;
create policy "kalm_media_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'kalm-media');

drop policy if exists "kalm_media_admin_insert" on storage.objects;
create policy "kalm_media_admin_insert"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'kalm-media' and public.is_kalm_admin());

drop policy if exists "kalm_media_admin_update" on storage.objects;
create policy "kalm_media_admin_update"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'kalm-media' and public.is_kalm_admin())
  with check (bucket_id = 'kalm-media' and public.is_kalm_admin());

drop policy if exists "kalm_media_admin_delete" on storage.objects;
create policy "kalm_media_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'kalm-media' and public.is_kalm_admin());

-- ============================================================================
-- 8. 写入真实初始业务数据（2 个产品系列 + 7 款真实静音舱 + 2 款板材草稿 + 全局配置）
--    注意：inquiries 询盘表保持 0 条假数据，全部只存真实线索
-- ============================================================================
insert into public.series (id, slug, name, category_label, tagline, cover_image, pdf_url, status, sort_order)
values
  (
    'kalmspace',
    'kalmspace',
    'KalmSpace',
    '商业模块化静音舱',
    'Modular Commercial Soundproof Pods & Meeting Booths (1–6P)',
    './assets/products/clean/hero-flagship-atrium.jpg',
    './assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
    'published',
    1
  ),
  (
    'kalmdesign',
    'kalmdesign',
    'KalmDesign',
    '隔音板 / 吸音板（待上线）',
    'Architectural Acoustic Wall Panels, Wood Slat & Soundproof Boards',
    '',
    '',
    'draft',
    2
  )
on conflict (id) do nothing;

insert into public.products (
  id, series_id, code, category, badge, name, subtitle, moq,
  featured, status, sort_order, scene_photo, scene_caption,
  real_photos, highlights, specs
)
values
  (
    'ks-s', 'kalmspace', 'KS-S', '单人/双人专注舱', 'Best-Selling Solo Booth',
    'Solo Focus & Call Booth',
    'Compact 1-Person Executive Phone, Telehealth & Video Call Cabin',
    'MOQ: 2 Units (1-Unit Dealer Sample Accepted)',
    true, 'published', 1, './assets/products/clean/ks-s.jpg',
    'Architectural Commercial Scene · Grade-A Corporate Floor',
    '[{"src":"./assets/products/real/ks-s-real-1.jpg","label":"Real Showroom Interior · Fluted Felt & Ergonomic Stool"},{"src":"./assets/products/real/ks-s-real-2.jpg","label":"Real Multi-Layer Damped Acoustic Wall Sample"}]'::jsonb,
    '["Natural oak laptop desk + height-adjustable ergonomic bar stool included","S-labyrinth silent fresh-air system refreshes cabin air every 2–3 minutes","Pre-wired 110V–240V local socket (UK/GCC, US, EU) + USB-A/C + CAT6 RJ45"]'::jsonb,
    '[{"key":"外径尺寸","value":"1000 × 1000 × 2220 mm"},{"key":"内径尺寸","value":"880 × 880 × 2000 mm"},{"key":"占地面积","value":"1.0 m²"},{"key":"容纳人数","value":"1 Person"}]'::jsonb
  ),
  (
    'ks-m1', 'kalmspace', 'KS-M1', '单人/双人专注舱', 'Full-Day Ergonomic Pod',
    'Workstation & Telehealth Pod',
    'Spacious 1–2 Person Deep-Work & Medical Consultation Cabin',
    'MOQ: 1 Unit · Tiered Discounts at 3+ & 10+ Units',
    false, 'published', 2, './assets/products/clean/ks-m1.jpg',
    'Architectural Commercial Scene · Executive & Clinical Suite',
    '[{"src":"./assets/products/real/ks-m1-real-1.jpg","label":"Real Showroom Matte-Black Frame Exterior Unit"},{"src":"./assets/products/real/ks-m1-real-2.jpg","label":"Real Staff Full-Size Chair & Dual-Monitor Scale Proof"}]'::jsonb,
    '["45% larger interior floor fits a full-size executive task chair & dual monitors","3 selectable acoustic wall grades tailored to clinical or open-office privacy","Installs in 1.5 hours with zero drywall dust, building permits, or downtime"]'::jsonb,
    '[{"key":"外径尺寸","value":"1280 × 1200 × 2220 mm"},{"key":"内径尺寸","value":"1160 × 1080 × 2000 mm"},{"key":"占地面积","value":"1.54 m²"},{"key":"容纳人数","value":"1–2 Persons"}]'::jsonb
  ),
  (
    'ks-m2', 'kalmspace', 'KS-M2', '多人会议舱', 'Advisory & Gov Standard',
    '2-Person Consultation Pod',
    'Turnkey Face-to-Face Private Advisory, Banking & HR Cabin',
    'MOQ: 1 Unit · Tiered Project Pricing at 3+ & 10+ Units',
    true, 'published', 3, './assets/products/clean/ks-m2.jpg',
    'Architectural Commercial Scene · 1-on-1 Advisory Cabin',
    '[{"src":"./assets/products/real/ks-m2-real-1.jpg","label":"Real Showroom Acoustic Interior & Seating Finish"},{"src":"./assets/products/real/ks-m2-real-2.jpg","label":"Real Dual Rotary Dimmer & Airflow Control Panel"}]'::jsonb,
    '["Available turnkey with dual facing booth sofas + center oak table, or open-floor","Double tempered safety acoustic glass door with automotive-grade magnetic seals","100% neutral white-label crating & custom RAL exterior finishes for fit-out tenders"]'::jsonb,
    '[{"key":"外径尺寸","value":"1500 × 1280 × 2220 mm"},{"key":"内径尺寸","value":"1380 × 1160 × 2000 mm"},{"key":"占地面积","value":"1.92 m²"},{"key":"容纳人数","value":"2 Persons"}]'::jsonb
  ),
  (
    'ks-l', 'kalmspace', 'KS-L', '多人会议舱', 'Flagship 4-Person Room',
    '4-Person Acoustic Meeting Pod',
    'Instant Zero-Drywall Team Huddle & Client Negotiation Suite',
    'MOQ: 1 Unit · Wholesale Tiers at 3+ & 10+ Units',
    true, 'published', 4, './assets/products/clean/ks-l.jpg',
    'Architectural Commercial Scene · 4-Person Executive Huddle',
    '[{"src":"./assets/products/real/ks-l-real-1.jpg","label":"Real Showroom Pearl-White 4-Person Cabin Front"},{"src":"./assets/products/real/ks-l-real-2.jpg","label":"Real Curved Leather Booth Sofas & Natural Oak Table"}]'::jsonb,
    '["Replaces costly permanent meeting room construction — relocatable in 2 hours","Optional dual curved leather booth sofas + oak table or empty floor for own chairs","1:1 custom architectural CAD width/height modifications with $0 mold fee"]'::jsonb,
    '[{"key":"外径尺寸","value":"1800 × 1500 × 2220 mm"},{"key":"内径尺寸","value":"1680 × 1380 × 2000 mm"},{"key":"占地面积","value":"2.70 m²"},{"key":"容纳人数","value":"4 Persons"}]'::jsonb
  ),
  (
    'ks-xl', 'kalmspace', 'KS-XL', '多人会议舱', 'Executive Boardroom',
    '6-Person Boardroom Pod',
    'Wide-Span 3-Glass Executive Video-Conference & Medical Board Cabin',
    'MOQ: 1 Unit · Contractor & Distributor Project Pricing',
    false, 'published', 5, './assets/products/clean/ks-xl.jpg',
    'Architectural Commercial Scene · 6-Person Video Boardroom',
    '[{"src":"./assets/products/real/ks-xl-real-1.jpg","label":"Real Workshop Wide-Span 3-Glass Custom Cabin"},{"src":"./assets/products/real/ks-xl-real-2.jpg","label":"Real 10cm Forklift-Skid ISPM-15 Export Plywood Crate"}]'::jsonb,
    '["Reinforced interior center wall engineered for 55\"–65\" conference display mounting","Modular flat-pack panel engineering fits standard commercial freight elevators","Custom extended lengths up to 2.4m–3.0m available on Panyu extrusion line"]'::jsonb,
    '[{"key":"外径尺寸","value":"2000 × 1800 × 2220 mm"},{"key":"内径尺寸","value":"1880 × 1680 × 2000 mm"},{"key":"占地面积","value":"3.60 m²"},{"key":"容纳人数","value":"4–6 Persons"}]'::jsonb
  ),
  (
    'ks-alu', 'kalmspace', 'KS-ALU', '特色/旗舰舱', 'Full-Aluminum Clad',
    'Full-Aluminum Atrium Flagship',
    'Anodized Metallic Shell for High-Noise Facilities & Covered Terraces',
    'MOQ: 1 Unit (Built-to-Order Project Specification)',
    true, 'published', 6, './assets/products/clean/ks-alu.jpg',
    'Architectural Commercial Scene · Covered Semi-Outdoor Atrium',
    '[{"src":"./assets/products/real/ks-alu-real-1.jpg","label":"Real Brushed Aluminum Clad Multi-Layer Wall Sample"},{"src":"./assets/products/real/ks-alu-real-2.jpg","label":"Real Double Hollow Tempered Acoustic Glass Macro"}]'::jsonb,
    '["Sleek rounded-corner single-door silhouette clad in full anodized aluminum exterior","Higher surface mass + moisture/humidity durability for sheltered semi-outdoor zones","1-on-1 live pre-shipment workshop assembly & electrical video QC before crating"]'::jsonb,
    '[{"key":"外径尺寸","value":"Custom 1P – 6P Footprints"},{"key":"内径尺寸","value":"Tailored to Architectural CAD"},{"key":"占地面积","value":"1.0 – 3.6+ m²"},{"key":"容纳人数","value":"1–6 Persons (Built-to-Order)"}]'::jsonb
  ),
  (
    'ks-studio', 'kalmspace', 'KS-STUDIO', '特色/旗舰舱', 'Level-3 Broadcast Spec',
    'Livestream & Podcast Studio Pod',
    'Zero-Echo Acoustic Recording, Voiceover & E-Commerce Creator Cabin',
    'MOQ: 1 Unit · Multi-Room MCN Agency Batch Discounts',
    false, 'published', 7, './assets/products/clean/ks-studio.jpg',
    'Architectural Commercial Scene · Broadcast & Podcast Suite',
    '[{"src":"./assets/products/real/ks-studio-real-1.jpg","label":"Real Showroom High-Isolation Studio Cabin Build"},{"src":"./assets/products/real/ks-studio-real-2.jpg","label":"Real 4000K High-CRI Linear LED & Silent Dual Air Vents"}]'::jsonb,
    '["Level-3 perimeter-damped wall core + high-density fluted felt eliminates room slap-echo","Ultra-low-noise S-labyrinth dual ventilation — zero microphone hum during 4-hour streams","4000K flicker-free high-CRI studio lighting + gigabit CAT6 LAN & multi-device power"]'::jsonb,
    '[{"key":"外径尺寸","value":"1280×1200 or 1500×1280 × 2220 mm"},{"key":"内径尺寸","value":"Solo Creator or Dual-Host Layout"},{"key":"占地面积","value":"1.54 / 1.92 m²"},{"key":"容纳人数","value":"1–2 Creators"}]'::jsonb
  ),
  (
    'kd-pet-slat', 'kalmdesign', 'KD-SLAT-01', '吸音板 Acoustic Panels', '草稿筹备',
    'Acoustic Wood Slat PET Wall Panel',
    'Architectural Fluted Wood Veneer Slat Panel on High-Density PET Acoustic Felt',
    'MOQ: 100 sqm (Mixed Container with Pods Accepted)',
    false, 'draft', 8, '',
    'KalmDesign Architectural Wall Panel',
    '[]'::jsonb,
    '["Supports mixed-container loading alongside KalmSpace soundproof pods","Available in Natural Oak, Walnut, Black Ash & custom architectural finishes"]'::jsonb,
    '[{"key":"标准规格","value":"2400 × 600 × 21 mm"},{"key":"基材组成","value":"MDF/木皮格栅 + 高密度 PET 吸音底板"},{"key":"防火等级","value":"B1 Grade"}]'::jsonb
  ),
  (
    'kd-sound-barrier', 'kalmdesign', 'KD-BARRIER-01', '隔音板 Soundproof Boards', '草稿筹备',
    'High-Density Damped Sound Insulation Board',
    'Composite Mass-Loaded Damping Soundproof Board for Commercial Partitions',
    'MOQ: 150 sqm (Project Batch Supply)',
    false, 'draft', 9, '',
    'KalmDesign Soundproof Partition Board',
    '[]'::jsonb,
    '["Engineered for corporate meeting room partitions, clinics & cinema walls","High surface density composite reduces low-frequency structural transmission"]'::jsonb,
    '[{"key":"板材厚度","value":"12 / 16 / 20 mm"},{"key":"安装方式","value":"龙骨基层 / 双层错缝拼接"}]'::jsonb
  )
on conflict (id) do nothing;

insert into public.site_settings (
  id, parent_brand, domain, whatsapp_number_raw, whatsapp_display,
  general_email, director_email, contact_person, factory_base,
  production_lead_time, catalog_pdf_url, meta_pixel_id, factory_photos
)
values (
  'global',
  'KalmAcoustics',
  'kalmacoustics.com',
  '8619521205882',
  '+86 195 2120 5882',
  'info@kalmacoustics.com',
  'kevin@kalmacoustics.com',
  'Kevin',
  'Panyu District, Guangzhou & Foshan Industrial Base, Guangdong, China',
  '7–10 Working Days',
  './assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
  '',
  '[
    {"src":"./assets/factory/01-cnc-laser.jpg?v=2","step":"01 · FIBER LASER","title":"CNC Fiber Laser Cutting"},
    {"src":"./assets/factory/02-cnc-bending.jpg?v=2","step":"02 · CNC BENDING","title":"CNC Press Brake Forming"},
    {"src":"./assets/factory/03-tig-welding.jpg?v=2","step":"03 · TIG WELDING","title":"Frame Welding & Alu Stock"},
    {"src":"./assets/factory/04-glazing-staging.jpg?v=2","step":"04 · GLAZING QC","title":"Double-Glass & Panel QC"},
    {"src":"./assets/factory/05-pre-assembly.jpg?v=2","step":"05 · PRE-ASSEMBLY","title":"100% 1:1 Pre-Assembly QC"},
    {"src":"./assets/factory/06-export-crate.jpg?v=2","step":"06 · SEA CRATING","title":"Flat-Pack Forklift Crates"}
  ]'::jsonb
)
on conflict (id) do nothing;

-- ============================================================================
-- 9. 访客 IP、国家城市、跳转来源网站与站内动作轨迹表（visitor_logs）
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

drop policy if exists "visitor_logs_admin_all" on public.visitor_logs;
create policy "visitor_logs_admin_all"
  on public.visitor_logs
  for all
  to authenticated
  using (public.is_kalm_admin())
  with check (public.is_kalm_admin());

grant insert on public.visitor_logs to anon, authenticated;
grant all on public.visitor_logs to authenticated;
