/**
 * KalmAcoustics 访客 IP、跳转来源网站（Referrer / UTM）、深度停留传感器与会话足迹模块
 *  - 自动识别管理员本机浏览器并打上 is_admin_device = true（后台显示 [管理员本机]）
 *  - 优先走 /api/track 由 Vercel 边缘节点注入真实公网 IP 与国家/城市；若不可用则自动降级直写 Supabase
 *  - 在 sessionStorage 维护当前会话浏览过的产品型号与动作摘要，供 PDF 留资解锁与半途草稿挽回自动串联
 */
import {
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  readStoredSession,
} from './supabase-client.js';

const VISITOR_ID_KEY = 'kalmacoustics_vid_v1';
const ADMIN_DEVICE_KEY = 'kalmacoustics_admin_device_v1';
const ORIGIN_SESSION_KEY = 'kalmacoustics_entry_origin_v1';
const FOOTPRINT_SESSION_KEY = 'kalmacoustics_footprint_v1';

const KNOWN_SKU_REGEX = /\b(KS-STUDIO|KS-ALU|KS-XL|KS-M1|KS-M2|KS-S|KS-L|KD-[A-Z0-9-]+|CUSTOM-CAD)\b/gi;

const recentEvents = new Map();
let sensorsMountedForPath = '';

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

export function getOrCreateVisitorId() {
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

export function extractModelCodesFromText(text = '') {
  const matches = String(text || '').toUpperCase().match(KNOWN_SKU_REGEX);
  return matches ? Array.from(new Set(matches)) : [];
}

function readFootprint() {
  try {
    const raw = sessionStorage.getItem(FOOTPRINT_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        country: parsed.country || '',
        city: parsed.city || '',
        ip: parsed.ip || '',
        viewedModels: Array.isArray(parsed.viewedModels) ? parsed.viewedModels : [],
        lastWallTier: parsed.lastWallTier || '',
        recentActions: Array.isArray(parsed.recentActions) ? parsed.recentActions : [],
      };
    }
  } catch {
    /* ignore */
  }
  return {
    country: '',
    city: '',
    ip: '',
    viewedModels: [],
    lastWallTier: '',
    recentActions: [],
  };
}

function writeFootprint(fp) {
  try {
    sessionStorage.setItem(FOOTPRINT_SESSION_KEY, JSON.stringify(fp));
  } catch {
    /* ignore */
  }
}

function appendFootprintAction(eventType, targetCode, geo = null) {
  const fp = readFootprint();
  if (geo) {
    if (geo.country) fp.country = geo.country;
    if (geo.city) fp.city = geo.city;
    if (geo.ip) fp.ip = geo.ip;
  }
  if (eventType && eventType !== 'admin_login') {
    const codes = extractModelCodesFromText(targetCode);
    if (['view_product', 'view_real_photo', 'open_quote', 'submit_quote', 'select_wall_tier'].includes(eventType)) {
      codes.forEach((c) => {
        if (!fp.viewedModels.includes(c)) fp.viewedModels.push(c);
      });
    }
    if (eventType === 'select_wall_tier' && targetCode) {
      fp.lastWallTier = String(targetCode).slice(0, 100);
    }
    const labelMap = {
      page_view: '进站',
      view_product: '看产品',
      view_real_photo: '看实拍',
      explore_all_pods: '看全系',
      select_wall_tier: '选墙体',
      view_walls: '看墙体',
      view_factory: '看工厂',
      view_space: '看场景',
      read_faq: '读FAQ',
      deep_read: '深读',
      unlock_pdf: '留资下PDF',
      download_pdf: '下PDF',
      open_quote: '开询盘框',
      draft_contact: '半途填号',
      copy_contact: '复制联系',
      submit_quote: '发询盘',
      click_email: '点邮箱',
    };
    const shortTag = `${labelMap[eventType] || eventType}${targetCode ? `(${String(targetCode).slice(0, 36)})` : ''}`;
    if (fp.recentActions[fp.recentActions.length - 1] !== shortTag) {
      fp.recentActions.push(shortTag);
      if (fp.recentActions.length > 14) {
        fp.recentActions = fp.recentActions.slice(-14);
      }
    }
  }
  writeFootprint(fp);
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
 * 读取当前访客会话完整上下文（供 PDF 解锁留资与半途草稿挽回自动补全国家/意向型号/轨迹）
 */
export function getVisitorSessionContext() {
  const origin = getSessionOrigin();
  const fp = readFootprint();
  const pageCode = typeof document !== 'undefined' ? document.body?.dataset?.podCode || '' : '';
  const models = [...fp.viewedModels];
  if (pageCode && !models.includes(pageCode)) {
    models.push(pageCode);
  }
  return {
    visitorId: getOrCreateVisitorId(),
    sourceLabel: origin.sourceLabel,
    referrerUrl: origin.referrerUrl,
    country: fp.country || '',
    city: fp.city || '',
    ip: fp.ip || '',
    viewedModels: models,
    lastWallTier: fp.lastWallTier || '',
    recentActions: fp.recentActions,
  };
}

/**
 * 异步无阻塞记录访客动作（绝不抛错影响业务流程）
 */
export async function trackVisitorEvent(eventType = 'page_view', targetCode = '') {
  try {
    const dedupeWindow = eventType === 'view_real_photo' || eventType === 'read_faq' ? 4000 : 7000;
    const dedupeKey = `${eventType}|${targetCode}`;
    const now = Date.now();
    const prevAt = recentEvents.get(dedupeKey) || 0;
    if (now - prevAt < dedupeWindow) return;
    recentEvents.set(dedupeKey, now);

    appendFootprintAction(eventType, targetCode);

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
    if (data && (data.country || data.city || data.ip)) {
      appendFootprintAction('', '', {
        country: data.country,
        city: data.city,
        ip: data.ip,
      });
    }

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

/**
 * 挂载轻量级高意向行为传感器（不轮询刷屏，每个里程碑仅上报 1 次）：
 *  1. 活跃可见停留满 30 秒 / 90 秒（区分秒关跳出流量 vs 认真研究的真买家）
 *  2. 滚动到达核心验厂区（#factory-env / #specs）与底部报价区（#quote）
 *  3. 展开任意 B2B FAQ 问答条目（记录客户具体关心 MOQ、安装还是海运）
 */
export function initBehaviorSensors(pageLabel = '首页') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const curPath = window.location.pathname || '/';
  if (sensorsMountedForPath === curPath) return;
  sensorsMountedForPath = curPath;

  // 1. 活跃停留时长里程碑（仅在前台可见时计时）
  let activeSeconds = 0;
  let fired30 = false;
  let fired90 = false;
  const timer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    activeSeconds += 5;
    if (!fired30 && activeSeconds >= 30) {
      fired30 = true;
      trackVisitorEvent('deep_read', `${pageLabel} · 有效停留 30 秒`);
    }
    if (!fired90 && activeSeconds >= 90) {
      fired90 = true;
      trackVisitorEvent('deep_read', `${pageLabel} · 深度研究 90 秒`);
      clearInterval(timer);
    }
  }, 5000);

  // 2. 核心区块浏览深度传感器
  if ('IntersectionObserver' in window) {
    const seenSections = new Set();
    const sectionMap = [
      ['factory-env', `${pageLabel} · 浏览至源头工厂车间区`],
      ['specs', `${pageLabel} · 浏览至完整技术参数表`],
      ['wall-grades', `${pageLabel} · 浏览至四级声学墙体对比`],
      ['quote', `${pageLabel} · 浏览至底部 B2B 询价区`],
    ];
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          if (seenSections.has(id)) return;
          seenSections.add(id);
          const hit = sectionMap.find(([k]) => k === id);
          if (hit) trackVisitorEvent('deep_read', hit[1]);
        });
      },
      { threshold: 0.35 }
    );
    sectionMap.forEach(([id]) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  // 3. B2B FAQ 展开监控
  document.querySelectorAll('.n-faq-item').forEach((detailsEl) => {
    detailsEl.addEventListener('toggle', () => {
      if (!detailsEl.open) return;
      const qText = detailsEl.querySelector('summary span')?.textContent?.trim() || 'B2B FAQ';
      trackVisitorEvent('read_faq', qText.slice(0, 72));
    });
  });
}
