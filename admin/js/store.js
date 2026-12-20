/**
 * 后台云端数据存储层（Supabase PostgreSQL + Storage 实时同步）
 * 所有表均受 Supabase Auth + RLS（admin_users 白名单）保护。
 */
import { buildSeedState } from './seed.js';
import { todayIso } from './utils.js';
import {
  sbSelect,
  sbUpsert,
  sbPatch,
  sbDelete,
  sbUploadMedia,
  mapSeriesFromDb,
  mapSeriesToDb,
  mapProductFromDb,
  mapProductToDb,
  mapInquiryFromDb,
  mapInquiryToDb,
  mapSettingsFromDb,
  mapSettingsToDb,
  mapVisitorLogFromDb,
} from '../../js/data/supabase-client.js';

const seedFallback = buildSeedState();

let state = {
  version: 2,
  synced: false,
  syncing: false,
  lastSyncedAt: '',
  series: [],
  products: [],
  inquiries: [],
  visitors: [],
  visitorTableMissing: false,
  settings: { ...seedFallback.settings },
};

const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState() {
  return state;
}

/**
 * 从 Supabase 云端拉取最新全量业务数据
 */
export async function syncFromSupabase() {
  state.syncing = true;
  try {
    const [seriesRows, productRows, inquiryRows, settingsRows, visitorResult] = await Promise.all([
      sbSelect('series', 'select=*&order=sort_order.asc'),
      sbSelect('products', 'select=*&order=sort_order.asc'),
      sbSelect('inquiries', 'select=*&order=created_at.desc'),
      sbSelect('site_settings', 'select=*&id=eq.global'),
      sbSelect('visitor_logs', 'select=*&order=created_at.desc&limit=500')
        .then((rows) => ({ rows: rows || [], missing: false }))
        .catch((err) => {
          const isMissing = err?.status === 404 || err?.code === 'PGRST205' || /visitor_logs/i.test(err?.message || '');
          return { rows: [], missing: isMissing };
        }),
    ]);

    state = {
      ...state,
      synced: true,
      syncing: false,
      lastSyncedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      series: (seriesRows || []).map(mapSeriesFromDb),
      products: (productRows || []).map(mapProductFromDb),
      inquiries: (inquiryRows || []).map(mapInquiryFromDb),
      visitors: (visitorResult.rows || []).map(mapVisitorLogFromDb),
      visitorTableMissing: Boolean(visitorResult.missing),
      settings: mapSettingsFromDb(settingsRows?.[0], seedFallback.settings),
    };
    notify();
    return state;
  } catch (err) {
    state.syncing = false;
    throw err;
  }
}

/* ---------- 云端媒体上传（图片 / PDF） ---------- */
export async function uploadCloudAsset(file, folder = 'products') {
  return sbUploadMedia(file, folder);
}

/* ---------- 系列管理 ---------- */
export async function upsertSeries(record) {
  const clean = { ...record, updatedAt: todayIso() };
  const saved = await sbUpsert('series', mapSeriesToDb(clean), 'id');
  const mapped = saved?.[0] ? mapSeriesFromDb(saved[0]) : clean;
  const idx = state.series.findIndex((s) => s.id === mapped.id);
  if (idx >= 0) state.series[idx] = mapped;
  else state.series.push(mapped);
  state.series.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
  notify();
  return mapped;
}

export async function deleteSeries(seriesId) {
  const count = state.products.filter((p) => p.seriesId === seriesId).length;
  if (count > 0) {
    throw new Error(`该系列下仍有 ${count} 款产品，请先删除或迁移产品后再删除系列。`);
  }
  await sbDelete('series', `id=eq.${encodeURIComponent(seriesId)}`);
  state.series = state.series.filter((s) => s.id !== seriesId);
  notify();
}

/* ---------- 产品与扩品管理 ---------- */
export async function upsertProduct(record) {
  const saved = await sbUpsert('products', mapProductToDb(record), 'id');
  const mapped = saved?.[0] ? mapProductFromDb(saved[0]) : record;
  const idx = state.products.findIndex((p) => p.id === mapped.id);
  if (idx >= 0) state.products[idx] = mapped;
  else state.products.push(mapped);
  state.products.sort((a, b) => (a.sortOrder || 99) - (b.sortOrder || 99));
  notify();
  return mapped;
}

export async function deleteProduct(productId) {
  await sbDelete('products', `id=eq.${encodeURIComponent(productId)}`);
  state.products = state.products.filter((p) => p.id !== productId);
  notify();
}

export async function duplicateProduct(productId) {
  const orig = state.products.find((p) => p.id === productId);
  if (!orig) return null;
  const copyId = `${orig.id}-copy-${Date.now().toString(36).slice(-4)}`;
  const cloned = JSON.parse(JSON.stringify(orig));
  cloned.id = copyId;
  cloned.code = `${orig.code}-COPY`;
  cloned.name = `${orig.name} (副本)`;
  cloned.status = 'draft';
  cloned.featured = false;
  cloned.sortOrder = state.products.length + 1;
  return upsertProduct(cloned);
}

/* ---------- 询盘线索 CRM ---------- */
export async function upsertInquiry(record) {
  const saved = await sbUpsert('inquiries', mapInquiryToDb(record), 'id');
  const mapped = saved?.[0] ? mapInquiryFromDb(saved[0]) : record;
  const idx = state.inquiries.findIndex((i) => i.id === mapped.id);
  if (idx >= 0) state.inquiries[idx] = mapped;
  else state.inquiries.unshift(mapped);
  notify();
  return mapped;
}

export async function updateInquiryStage(inquiryId, stage) {
  await sbPatch('inquiries', `id=eq.${encodeURIComponent(inquiryId)}`, { stage });
  const item = state.inquiries.find((i) => i.id === inquiryId);
  if (item) item.stage = stage;
  notify();
}

export async function deleteInquiry(inquiryId) {
  await sbDelete('inquiries', `id=eq.${encodeURIComponent(inquiryId)}`);
  state.inquiries = state.inquiries.filter((i) => i.id !== inquiryId);
  notify();
}

/* ---------- 访客与流量日志 ---------- */
export async function deleteVisitorLog(logId) {
  await sbDelete('visitor_logs', `id=eq.${encodeURIComponent(logId)}`);
  state.visitors = state.visitors.filter((v) => v.id !== logId);
  notify();
}

export async function clearAdminDeviceVisitorLogs() {
  await sbDelete('visitor_logs', 'is_admin_device=eq.true');
  state.visitors = state.visitors.filter((v) => !v.isAdminDevice);
  notify();
}

/* ---------- 全局配置 ---------- */
async function upsertSiteSettingsCompat(settingsObj) {
  try {
    const saved = await sbUpsert('site_settings', mapSettingsToDb(settingsObj), 'id');
    return { saved, googleColumnsMissing: false };
  } catch (err) {
    const missingGoogleCol =
      err?.code === 'PGRST204' || /google_tag_id|google_ads_send_to/i.test(err?.message || '');
    if (!missingGoogleCol) throw err;
    const saved = await sbUpsert(
      'site_settings',
      mapSettingsToDb(settingsObj, { includeGoogleFields: false }),
      'id'
    );
    return { saved, googleColumnsMissing: true };
  }
}

export async function updateSettings(partial) {
  const merged = { ...state.settings, ...partial };
  const { saved, googleColumnsMissing } = await upsertSiteSettingsCompat(merged);
  state.settings = saved?.[0] ? mapSettingsFromDb(saved[0], merged) : merged;
  notify();
  return { settings: state.settings, googleColumnsMissing };
}

/* ---------- 备份 / 恢复 / 初始产品同步 ---------- */
export function exportStateJson() {
  return JSON.stringify(state, null, 2);
}

export async function importStateJson(rawJson) {
  const parsed = JSON.parse(rawJson);
  if (!parsed || !Array.isArray(parsed.series) || !Array.isArray(parsed.products)) {
    throw new Error('JSON 备份格式无效，缺少 series / products 字段。');
  }
  if (parsed.series.length) {
    await sbUpsert('series', parsed.series.map(mapSeriesToDb), 'id');
  }
  if (parsed.products.length) {
    await sbUpsert('products', parsed.products.map(mapProductToDb), 'id');
  }
  if (Array.isArray(parsed.inquiries) && parsed.inquiries.length) {
    await sbUpsert('inquiries', parsed.inquiries.map(mapInquiryToDb), 'id');
  }
  if (parsed.settings) {
    await upsertSiteSettingsCompat(parsed.settings);
  }
  await syncFromSupabase();
}

export async function resetToSeed() {
  const fresh = buildSeedState();
  await sbUpsert('series', fresh.series.map(mapSeriesToDb), 'id');
  await sbUpsert('products', fresh.products.map(mapProductToDb), 'id');
  await upsertSiteSettingsCompat(fresh.settings);
  await syncFromSupabase();
}
