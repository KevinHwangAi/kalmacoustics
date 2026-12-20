/**
 * KalmAcoustics 访客 IP、跳转来源网站（Referrer / UTM）与站内轨迹无感采集模块
 *  - 自动识别管理员本机浏览器并打上 is_admin_device = true（后台显示 [管理员本机]）
 *  - 优先走 /api/track 由 Vercel 边缘节点注入真实公网 IP 与国家/城市；若不可用则自动降级直写 Supabase
 */
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  readStoredSession,
} from './supabase-client.js';

const VISITOR_ID_KEY = 'kalmacoustics_vid_v1';
const ADMIN_DEVICE_KEY = 'kalmacoustics_admin_device_v1';
const ORIGIN_SESSION_KEY = 'kalmacoustics_entry_origin_v1';

const recentEvents = new Map();

export function markCurrentDeviceAsAdmin(enabled = true) {
  try {
    localStorage.setItem(ADMIN_DEVICE_KEY, enabled ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function isCurrentDeviceAdmin() {
  try {
    const flag = localStorage.getItem(ADMIN_DEVICE_KEY);
    if (flag === '1') return true;
    if (flag === '0') return false;
  } catch {
    /* ignore */
  }
  return Boolean(readStoredSession());
}

function getOrCreateVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing) return existing;
    const created = `V-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `V-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }
}

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  const isIpad = /iPad/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isIphone = /iPhone/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isMobileViewport = window.innerWidth <= 760;

  let os = 'Other';
  if (isIpad) os = 'iPad';
  else if (isIphone) os = 'iPhone';
  else if (isAndroid) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  if (isIpad) return `平板 · ${os}`;
  if (isIphone || (isAndroid && /Mobile/i.test(ua)) || isMobileViewport) {
    return `手机 · ${os}`;
  }
  return `电脑 · ${os}`;
}

function classifyOriginNow() {
  let refUrl = '';
  let refHost = '';
  try {
    if (document.referrer) {
      const parsed = new URL(document.referrer);
      const cleanHost = parsed.hostname.replace(/^www\./i, '').toLowerCase();
      const curHost = (window.location.hostname || '').replace(/^www\./i, '').toLowerCase();
      if (cleanHost && cleanHost !== curHost) {
        refHost = cleanHost;
        refUrl = document.referrer;
      }
    }
  } catch {
    /* ignore */
  }

  let utmSource = '';
  let utmMedium = '';
  let utmCampaign = '';
  let hasFbclid = false;
  let hasGclid = false;

  try {
    const params = new URLSearchParams(window.location.search);
    utmSource = (params.get('utm_source') || '').trim();
    utmMedium = (params.get('utm_medium') || '').trim();
    utmCampaign = (params.get('utm_campaign') || '').trim();
    hasFbclid = params.has('fbclid');
    hasGclid = params.has('gclid');
  } catch {
    /* ignore */
  }

  const combinedRef = refUrl || (window.location.search ? window.location.href : '');
  const srcLower = `${utmSource} ${utmMedium} ${refHost}`.toLowerCase();

  let sourceLabel = '直接输入网址 / 书签';
  if (hasFbclid || /facebook|instagram|fb\.com|ig|meta/.test(srcLower)) {
    sourceLabel = utmCampaign ? `Meta/FB 广告 · ${utmCampaign}` : 'Facebook / IG 跳转';
  } else if (/whatsapp|wa\.me/.test(srcLower)) {
    sourceLabel = 'WhatsApp 链接跳转';
  } else if (hasGclid || /google\./.test(srcLower)) {
    sourceLabel = hasGclid ? 'Google Ads 广告' : 'Google 搜索';
  } else if (/bing\.com|yahoo\.com|duckduckgo|baidu\.com|yandex\./.test(srcLower)) {
    sourceLabel = `搜索引擎 · ${refHost || utmSource}`;
  } else if (/linkedin\.com|youtube\.com|youtu\.be|tiktok\.com|x\.com|t\.co/.test(srcLower)) {
    sourceLabel = `海外社媒 · ${refHost || utmSource}`;
  } else if (utmSource) {
    sourceLabel = `推广链接 · ${[utmSource, utmCampaign].filter(Boolean).join(' / ')}`;
  } else if (refHost) {
    sourceLabel = `外部网站 · ${refHost}`;
  }

  return {
    sourceLabel,
    referrerUrl: combinedRef,
    hasExternalSignal: Boolean(refHost || utmSource || hasFbclid || hasGclid),
  };
}

function getSessionOrigin() {
  const current = classifyOriginNow();
  try {
    const cachedRaw = sessionStorage.getItem(ORIGIN_SESSION_KEY);
    if (current.hasExternalSignal) {
      sessionStorage.setItem(ORIGIN_SESSION_KEY, JSON.stringify(current));
      return current;
    }
    if (cachedRaw) {
      return JSON.parse(cachedRaw);
    }
    sessionStorage.setItem(ORIGIN_SESSION_KEY, JSON.stringify(current));
  } catch {
    /* ignore */
  }
  return current;
}

/**
 * 异步无阻塞记录访客动作（绝不抛错影响业务流程）
 */
export async function trackVisitorEvent(eventType = 'page_view', targetCode = '') {
  try {
    const dedupeKey = `${eventType}|${targetCode}`;
    const now = Date.now();
    const prevAt = recentEvents.get(dedupeKey) || 0;
    if (now - prevAt < 8000) return;
    recentEvents.set(dedupeKey, now);

    const origin = getSessionOrigin();
    const pagePath = `${window.location.pathname || '/'}${window.location.hash || ''}`;
    const payload = {
      visitor_id: getOrCreateVisitorId(),
      device_type: detectDeviceLabel(),
      source_label: origin.sourceLabel,
      referrer_url: origin.referrerUrl,
      page_path: pagePath.slice(0, 480),
      event_type: eventType,
      target_code: String(targetCode || '').slice(0, 180),
      is_admin_device: isCurrentDeviceAdmin(),
    };

    const res = await fetch('/api/track', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => null);

    const data = res ? await res.json().catch(() => null) : null;

    // 若服务端接口未写入成功（如本地开发沙盒代理限制或纯静态环境），由浏览器携带识别出的 IP 直接写入 Supabase
    if (!res || !data?.ok) {
      const enriched = {
        ...payload,
        ...(data?.ip ? { ip_address: data.ip } : {}),
        ...(data?.country ? { country: data.country } : {}),
        ...(data?.city ? { city: data.city } : {}),
      };
      await fetch(`${SUPABASE_URL}/rest/v1/visitor_logs`, {
        method: 'POST',
        keepalive: true,
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(enriched),
      }).catch(() => {});
    }
  } catch {
    /* 静默容错 */
  }
}
