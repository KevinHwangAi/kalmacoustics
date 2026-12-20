/**
 * KalmAcoustics 零外部 CDN 依赖 Supabase 客户端（Auth + PostgREST + Storage + 数据映射）
 * 直接通过原生 fetch 对接 Supabase Singapore 数据中心，避免国内网络加载第三方 JS CDN 超时。
 */

export const SUPABASE_URL = 'https://wbhtriawmyermoecktst.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Wsjf_pC94cHV5WHWzEndxg_upyVCSRm';
export const SUPABASE_MEDIA_BUCKET = 'kalm-media';

const SESSION_KEY = 'kalmacoustics_sb_session_v1';

/* ==================== Session & Auth ==================== */

export function readStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.access_token ? parsed : null;
  } catch {
    return null;
  }
}

function saveSession(data) {
  if (!data?.access_token) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || '',
    expires_at: data.expires_at || nowSec + (data.expires_in || 3600),
    user: data.user || null,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function clearStoredSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export async function signInWithPassword(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.msg || data.error_description || data.message || '邮箱或密码错误';
    throw new Error(msg);
  }
  return saveSession(data);
}

export async function refreshAuthSession(refreshToken) {
  if (!refreshToken) {
    clearStoredSession();
    return null;
  }
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) {
    clearStoredSession();
    return null;
  }
  const data = await res.json().catch(() => null);
  return saveSession(data);
}

export async function getValidSession() {
  const cur = readStoredSession();
  if (!cur) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  if (cur.expires_at && cur.expires_at - nowSec < 90) {
    return refreshAuthSession(cur.refresh_token);
  }
  return cur;
}

export async function signOut() {
  const cur = readStoredSession();
  clearStoredSession();
  if (cur?.access_token) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${cur.access_token}`,
      },
    }).catch(() => {});
  }
}

export async function verifyAdminAccess() {
  const session = await getValidSession();
  if (!session) return { ok: false, reason: 'UNAUTHENTICATED' };

  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_kalm_admin`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });

  if (res.status === 404) {
    return {
      ok: false,
      reason: 'SCHEMA_MISSING',
      email: session.user?.email || '',
    };
  }
  if (res.status === 401) {
    clearStoredSession();
    return { ok: false, reason: 'UNAUTHENTICATED' };
  }
  const isAdmin = await res.json().catch(() => false);
  if (!isAdmin) {
    return {
      ok: false,
      reason: 'FORBIDDEN',
      email: session.user?.email || '',
    };
  }
  return { ok: true, session, email: session.user?.email || '' };
}

/* ==================== PostgREST Database ==================== */

async function buildApiHeaders({ auth = true, prefer = '', contentType = 'application/json' } = {}) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
  if (contentType) headers['Content-Type'] = contentType;
  if (prefer) headers.Prefer = prefer;
  if (auth) {
    const session = await getValidSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return headers;
}

async function parseResponse(res) {
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `请求失败 (HTTP ${res.status})`);
    err.code = data?.code || String(res.status);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function sbSelect(table, query = 'select=*', { auth = true } = {}) {
  const headers = await buildApiHeaders({ auth, contentType: '' });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers });
  return parseResponse(res);
}

export async function sbUpsert(table, payload, onConflict = 'id') {
  const headers = await buildApiHeaders({
    auth: true,
    prefer: 'resolution=merge-duplicates,return=representation',
  });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseResponse(res);
}

export async function sbPatch(table, filterQuery, patch) {
  const headers = await buildApiHeaders({
    auth: true,
    prefer: 'return=representation',
  });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(patch),
  });
  return parseResponse(res);
}

export async function sbDelete(table, filterQuery) {
  const headers = await buildApiHeaders({ auth: true, contentType: '' });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filterQuery}`, {
    method: 'DELETE',
    headers,
  });
  return parseResponse(res);
}

/**
 * 前台匿名询盘静默落库：
 * 使用 Prefer: return=minimal（无需 SELECT 权限）+ keepalive: true（跳转 WhatsApp 不中断请求）
 */
export async function sbInsertPublicInquiry(row) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/inquiries`, {
    method: 'POST',
    keepalive: true,
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(txt || `HTTP ${res.status}`);
  }
  return true;
}

/* ==================== Storage Media Upload ==================== */

export async function sbUploadMedia(file, folder = 'products') {
  const session = await getValidSession();
  if (!session?.access_token) {
    throw new Error('登录已过期，请重新登录后台再上传文件');
  }
  const extMatch = String(file.name || '').match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = (extMatch ? extMatch[1] : 'jpg').toLowerCase();
  const safeBase = String(file.name || 'media')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'asset';
  const rand = Math.random().toString(36).slice(2, 7);
  const objectPath = `${folder}/${Date.now()}-${safeBase}-${rand}.${ext}`;

  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_MEDIA_BUCKET}/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': 'true',
    },
    body: file,
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.message || errData.error || `上传失败 (HTTP ${res.status})`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_MEDIA_BUCKET}/${objectPath}`;
}

/* ==================== Data Mappers (DB <-> App) ==================== */

export function mapSeriesFromDb(r) {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    categoryLabel: r.category_label || '',
    tagline: r.tagline || '',
    coverImage: r.cover_image || '',
    pdfUrl: r.pdf_url || '',
    status: r.status || 'draft',
    sortOrder: r.sort_order ?? 99,
    updatedAt: r.updated_at ? String(r.updated_at).slice(0, 10) : '',
  };
}

export function mapSeriesToDb(s) {
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    category_label: s.categoryLabel || '',
    tagline: s.tagline || '',
    cover_image: s.coverImage || '',
    pdf_url: s.pdfUrl || '',
    status: s.status === 'published' ? 'published' : 'draft',
    sort_order: Number(s.sortOrder) || 99,
    updated_at: new Date().toISOString().slice(0, 10),
  };
}

export function mapProductFromDb(r) {
  return {
    id: r.id,
    seriesId: r.series_id,
    code: r.code,
    category: r.category || '',
    badge: r.badge || '',
    name: r.name,
    subtitle: r.subtitle || '',
    moq: r.moq || '',
    featured: Boolean(r.featured),
    status: r.status || 'draft',
    sortOrder: r.sort_order ?? 99,
    scenePhoto: r.scene_photo || '',
    sceneCaption: r.scene_caption || 'Architectural Commercial Scene',
    realPhotos: Array.isArray(r.real_photos) ? r.real_photos : [],
    highlights: Array.isArray(r.highlights) ? r.highlights : [],
    specs: Array.isArray(r.specs) ? r.specs : [],
  };
}

export function mapProductToDb(p) {
  return {
    id: p.id,
    series_id: p.seriesId,
    code: p.code,
    category: p.category || '',
    badge: p.badge || '',
    name: p.name,
    subtitle: p.subtitle || '',
    moq: p.moq || '',
    featured: Boolean(p.featured),
    status: p.status === 'published' ? 'published' : 'draft',
    sort_order: Number(p.sortOrder) || 99,
    scene_photo: p.scenePhoto || '',
    scene_caption: p.sceneCaption || 'Architectural Commercial Scene',
    real_photos: Array.isArray(p.realPhotos) ? p.realPhotos : [],
    highlights: Array.isArray(p.highlights) ? p.highlights : [],
    specs: Array.isArray(p.specs) ? p.specs : [],
    updated_at: new Date().toISOString(),
  };
}

export function mapInquiryFromDb(r) {
  return {
    id: r.id,
    isDemo: false,
    customerName: r.customer_name || '官网访客',
    phone: r.phone || '',
    email: r.email || '',
    country: r.country || '',
    city: r.city || '',
    buyerRole: r.buyer_role || '',
    seriesIds: Array.isArray(r.series_ids) ? r.series_ids : ['kalmspace'],
    models: Array.isArray(r.models) ? r.models : [],
    wallTier: r.wall_tier || '',
    volume: r.volume || '',
    scene: r.scene || '',
    source: r.source || '',
    channel: r.channel || 'whatsapp',
    briefMessage: r.brief_message || '',
    stage: r.stage || 'new',
    nextFollowUp: r.next_follow_up ? String(r.next_follow_up).slice(0, 10) : '',
    notes: r.notes || '',
    createdAt: r.created_at ? String(r.created_at).slice(0, 10) : '',
  };
}

export function mapInquiryToDb(i) {
  return {
    id: i.id,
    customer_name: i.customerName || '官网访客',
    phone: i.phone || '',
    email: i.email || '',
    country: i.country || '',
    city: i.city || '',
    buyer_role: i.buyerRole || '',
    series_ids: Array.isArray(i.seriesIds) ? i.seriesIds : ['kalmspace'],
    models: Array.isArray(i.models) ? i.models : [],
    wall_tier: i.wallTier || '',
    volume: i.volume || '',
    scene: i.scene || '',
    source: i.source || '',
    channel: i.channel || 'manual',
    brief_message: i.briefMessage || '',
    stage: i.stage || 'new',
    next_follow_up: i.nextFollowUp || null,
    notes: i.notes || '',
  };
}

export function mapSettingsFromDb(r, fallback = {}) {
  if (!r) return fallback;
  return {
    ...fallback,
    parentBrand: r.parent_brand || fallback.parentBrand || 'KalmAcoustics',
    domain: r.domain || fallback.domain || 'kalmacoustics.com',
    whatsappNumberRaw: r.whatsapp_number_raw || fallback.whatsappNumberRaw || '8619521205882',
    whatsappDisplay: r.whatsapp_display || fallback.whatsappDisplay || '+86 195 2120 5882',
    generalEmail: r.general_email || fallback.generalEmail || 'info@kalmacoustics.com',
    directorEmail: r.director_email || fallback.directorEmail || 'kevin@kalmacoustics.com',
    contactPerson: r.contact_person || fallback.contactPerson || 'Kevin',
    factoryBase: r.factory_base || fallback.factoryBase || '',
    productionLeadTime: r.production_lead_time || fallback.productionLeadTime || '7–10 Working Days',
    catalogPdfUrl: r.catalog_pdf_url || fallback.catalogPdfUrl || '/assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
    metaPixelId: r.meta_pixel_id ?? fallback.metaPixelId ?? '',
    googleTagId: r.google_tag_id ?? fallback.googleTagId ?? '',
    googleAdsSendTo: r.google_ads_send_to ?? fallback.googleAdsSendTo ?? '',
    factoryPhotos: Array.isArray(r.factory_photos) && r.factory_photos.length ? r.factory_photos : fallback.factoryPhotos || [],
  };
}

export function mapSettingsToDb(s, { includeGoogleFields = true } = {}) {
  const row = {
    id: 'global',
    parent_brand: s.parentBrand || 'KalmAcoustics',
    domain: s.domain || 'kalmacoustics.com',
    whatsapp_number_raw: s.whatsappNumberRaw || '8619521205882',
    whatsapp_display: s.whatsappDisplay || '+86 195 2120 5882',
    general_email: s.generalEmail || '',
    director_email: s.directorEmail || '',
    contact_person: s.contactPerson || 'Kevin',
    factory_base: s.factoryBase || '',
    production_lead_time: s.productionLeadTime || '',
    catalog_pdf_url: s.catalogPdfUrl || '',
    meta_pixel_id: s.metaPixelId || '',
    factory_photos: Array.isArray(s.factoryPhotos) ? s.factoryPhotos : [],
    updated_at: new Date().toISOString(),
  };
  if (includeGoogleFields) {
    row.google_tag_id = s.googleTagId || '';
    row.google_ads_send_to = s.googleAdsSendTo || '';
  }
  return row;
}

export function mapVisitorLogFromDb(r) {
  return {
    id: r.id,
    visitorId: r.visitor_id || '',
    ipAddress: r.ip_address || '未知 IP',
    country: r.country || '未识别地区',
    city: r.city || '',
    deviceType: r.device_type || '未知终端',
    sourceLabel: r.source_label || '直接访问',
    referrerUrl: r.referrer_url || '',
    pagePath: r.page_path || '/',
    eventType: r.event_type || 'page_view',
    targetCode: r.target_code || '',
    isAdminDevice: Boolean(r.is_admin_device),
    createdAtIso: r.created_at || '',
  };
}

/**
 * 将云端 products 表记录转换为前台 KalmSpace 静音舱卡片/详情抽屉所需结构
 */
export function mapCloudProductToStorefrontPod(p) {
  const specs = Array.isArray(p.specs) ? p.specs : [];
  const findSpec = (regex, fallback) => {
    const hit = specs.find((s) => regex.test(String(s.key || '')));
    return hit?.value || fallback;
  };
  const scenePhoto = p.scenePhoto || './assets/products/clean/ks-l.jpg';
  const realPhotos =
    Array.isArray(p.realPhotos) && p.realPhotos.length
      ? p.realPhotos
      : [{ src: scenePhoto, label: `${p.code} Commercial View` }];

  return {
    id: p.id,
    code: p.code,
    featured: Boolean(p.featured),
    badge: p.badge || p.category || 'Commercial Spec',
    name: p.name,
    subtitle: p.subtitle || '',
    extSize: findSpec(/外径|exterior|尺寸|规格/i, 'Custom Architectural CAD'),
    intSize: findSpec(/内径|interior/i, 'Modular Clear Interior'),
    footprintSqm: findSpec(/占地|footprint/i, 'Modular'),
    capacity: findSpec(/人数|capacity/i, p.category || 'Commercial'),
    moq: p.moq || 'MOQ: 1 Unit',
    scenePhoto,
    sceneCaption: p.sceneCaption || 'Architectural Commercial Scene',
    realPhotos,
    highlights: Array.isArray(p.highlights) ? p.highlights : [],
    specs,
  };
}
