/**
 * 2026 PDF Product Catalog Mandatory B2B Lead-Unlock Gate (Strategy A)
 *  - Zero native browser alerts/prompts (100% custom Nordic Architectural modal card)
 *  - Requires either a valid WhatsApp/phone number OR a valid work email to unlock instant download
 *  - Silently writes captured lead + visitor's viewed pod models & IP country into Supabase `inquiries` CRM
 *  - Persists unlock state on the device so repeat downloads work in 1 click without annoying the buyer
 */
import {
  SITE_CONFIG,
  toRootAssetUrl,
  trackConversionEvent,
} from '../data/site-config.js';
import { sbInsertPublicInquiry } from '../data/supabase-client.js';
import {
  trackVisitorEvent,
  getVisitorSessionContext,
} from '../data/visitor-tracker.js';

const VERIFIED_LEAD_KEY = 'kalmacoustics_verified_lead_v1';

const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export function extractValidContact(rawPhone = '', rawEmail = '') {
  const cleanEmailMatch = String(rawEmail || '').trim().match(EMAIL_REGEX) || String(rawPhone || '').trim().match(EMAIL_REGEX);
  const email = cleanEmailMatch ? cleanEmailMatch[0].trim() : '';

  const phoneSource = String(rawPhone || '').replace(email, '').trim();
  const digits = phoneSource.replace(/\D+/g, '');
  const isRepeatedFake = /^(\d)\1{6,}$/.test(digits);
  const phone = digits.length >= 7 && digits.length <= 16 && !isRepeatedFake ? phoneSource : '';

  return {
    ok: Boolean(phone || email),
    phone,
    email,
  };
}

export function getSavedVerifiedLead() {
  try {
    const raw = localStorage.getItem(VERIFIED_LEAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && (parsed.phone || parsed.email)) return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveVerifiedLead({ phone = '', email = '', name = '' } = {}) {
  if (!phone && !email) return;
  try {
    const prev = getSavedVerifiedLead() || {};
    const merged = {
      phone: phone || prev.phone || '',
      email: email || prev.email || '',
      name: name || prev.name || '',
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(VERIFIED_LEAD_KEY, JSON.stringify(merged));
  } catch {
    /* ignore */
  }
}

function pushLocalToast(msg) {
  const host = document.getElementById('n-toast-host');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'n-toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

function triggerBrowserPdfDownload(pdfUrl, fileName) {
  const href = toRootAssetUrl(pdfUrl || SITE_CONFIG.catalogPdfUrl);
  const dlName = fileName || SITE_CONFIG.catalogFileName || 'KalmSpace_Product_Catalog_2026_EN.pdf';
  const a = document.createElement('a');
  a.href = href;
  a.setAttribute('download', dlName);
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 300);
}

let activePendingDownload = null;

function ensurePdfGateModal() {
  let backdrop = document.getElementById('n-pdf-gate-backdrop');
  if (backdrop) return backdrop;

  backdrop = document.createElement('div');
  backdrop.id = 'n-pdf-gate-backdrop';
  backdrop.className = 'n-pdf-gate-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  backdrop.innerHTML = `
    <div class="n-pdf-gate-card">
      <div class="n-pdf-gate-top">
        <span class="n-pdf-gate-badge">2026 B2B Spec Book · Instant PDF</span>
        <button type="button" class="n-drawer-close" id="pg-close-btn" aria-label="Close">✕</button>
      </div>
      <h3>Unlock 2026 Product Catalog</h3>
      <p class="n-pdf-gate-sub">
        Enter your <strong>WhatsApp number</strong> or <strong>work email</strong> (either one) to download the full 7-model CAD dimension &amp; 4-tier acoustic wall specification PDF immediately.
      </p>

      <form id="pg-form" class="n-pdf-gate-fields" novalidate>
        <div>
          <label class="n-pdf-gate-lbl" for="pg-phone">WhatsApp Number (with country code)</label>
          <input
            id="pg-phone"
            type="tel"
            class="d-input"
            placeholder="e.g. +971 50 123 4567 / +966 55 ..."
            autocomplete="tel"
          />
        </div>

        <div class="n-pdf-gate-or">OR</div>

        <div>
          <label class="n-pdf-gate-lbl" for="pg-email">Work Email</label>
          <input
            id="pg-email"
            type="email"
            class="d-input"
            placeholder="e.g. procurement@company.com"
            autocomplete="email"
          />
        </div>

        <div style="margin-top:2px;">
          <label class="n-pdf-gate-lbl" for="pg-name">Your Name / Company (optional)</label>
          <input
            id="pg-name"
            type="text"
            class="d-input"
            placeholder="e.g. Ahmed · Riyadh Fit-Out Co."
            autocomplete="organization"
          />
        </div>

        <div class="n-pdf-gate-err" id="pg-error"></div>

        <button type="submit" class="n-pdf-gate-submit" id="pg-submit-btn">
          Unlock &amp; Download 2026 PDF →
        </button>
      </form>

      <p class="n-pdf-gate-note">
        Guangzhou &amp; Foshan Source Factory · Unlocks all PDF spec sheets on this device.
      </p>
    </div>
  `;

  document.body.appendChild(backdrop);

  const closeModal = () => {
    backdrop.classList.remove('is-open');
    backdrop.querySelector('#pg-error')?.classList.remove('is-visible');
  };

  backdrop.querySelector('#pg-close-btn')?.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop.classList.contains('is-open')) {
      closeModal();
    }
  });

  backdrop.querySelector('#pg-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const phoneIn = backdrop.querySelector('#pg-phone');
    const emailIn = backdrop.querySelector('#pg-email');
    const nameIn = backdrop.querySelector('#pg-name');
    const errEl = backdrop.querySelector('#pg-error');

    const check = extractValidContact(phoneIn?.value || '', emailIn?.value || '');
    if (!check.ok) {
      if (errEl) {
        errEl.textContent =
          'Please enter either a valid WhatsApp/phone number (with country code, min. 7 digits) or a valid work email.';
        errEl.classList.add('is-visible');
      }
      (phoneIn?.value.trim() ? emailIn : phoneIn)?.focus();
      return;
    }

    const rawName = (nameIn?.value || '').trim();
    saveVerifiedLead({ phone: check.phone, email: check.email, name: rawName });

    const req = activePendingDownload || {};
    closeModal();

    // 1. 0 秒等待立即触发浏览器原生文件下载
    triggerBrowserPdfDownload(req.pdfUrl, req.fileName);
    pushLocalToast(`Unlocked! Downloading ${req.fileName || SITE_CONFIG.catalogFileName}...`);

    // 2. 自动串联该访客会话浏览过的静音舱型号、IP 国家城市与行为轨迹，静默推入后台 CRM
    const ctx = getVisitorSessionContext();
    const mergedModels = Array.from(
      new Set([...(req.preferredModels || []), ...(ctx.viewedModels || [])].filter(Boolean))
    );
    const finalModels = mergedModels.length ? mergedModels : ['2026-CATALOG'];

    const displayTitle = rawName
      ? `[PDF画册留资] ${rawName}`
      : `[PDF画册留资] ${ctx.country ? `${ctx.country}访客` : '官网访客'}`;

    const briefLines = [
      `2026 Product Catalog PDF Lead Unlock`,
      `• Trigger Position: ${req.triggerLabel || 'Website PDF Button'}`,
      `• WhatsApp / Phone: ${check.phone || '—'}`,
      `• Work Email: ${check.email || '—'}`,
      `• Company / Contact: ${rawName || '—'}`,
      `• Viewed Pod Models: ${finalModels.join(', ')}`,
      ctx.lastWallTier ? `• Checked Wall Tier: ${ctx.lastWallTier}` : '',
      `• Visitor Session: ${ctx.visitorId} (${ctx.sourceLabel})`,
      ctx.recentActions.length ? `• In-Site Journey: ${ctx.recentActions.join(' → ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    sbInsertPublicInquiry({
      customer_name: displayTitle.slice(0, 180),
      phone: check.phone,
      email: check.email,
      country: ctx.country || '',
      city: ctx.city || '',
      buyer_role: '待确认',
      series_ids: ['kalmspace'],
      models: finalModels,
      wall_tier: ctx.lastWallTier || '待确认',
      volume: '待确认（已下画册）',
      scene: '待跟进确认',
      source: `[PDF留资] ${ctx.sourceLabel}`.slice(0, 160),
      channel: 'pdf_unlock',
      brief_message: briefLines.slice(0, 4800),
      stage: 'new',
      notes: `客户主动留资解锁下载 2026 PDF 画册（会话 ${ctx.visitorId} · 已浏览：${finalModels.join(', ')}），可直接通过 WhatsApp 或邮件主动开发！`,
    }).catch(() => {
      /* 静默容错 */
    });

    trackVisitorEvent('unlock_pdf', `${req.triggerLabel || '2026 PDF'} · ${check.phone || check.email}`);
    trackConversionEvent('Lead', { content_name: 'PDF_Catalog_Lead_Unlock' });
  });

  return backdrop;
}

/**
 * 统一接管全站任何 2026 PDF 下载请求
 */
export function requestCatalogPdfDownload({
  triggerLabel = '2026 Catalog PDF',
  preferredModels = [],
  pdfUrl = SITE_CONFIG.catalogPdfUrl,
  fileName = SITE_CONFIG.catalogFileName,
} = {}) {
  const existing = getSavedVerifiedLead();
  if (existing && (existing.phone || existing.email)) {
    triggerBrowserPdfDownload(pdfUrl, fileName);
    trackVisitorEvent('download_pdf', `${triggerLabel} (已留资)`);
    trackConversionEvent('Contact', { content_name: 'Catalog_2026_PDF' });
    pushLocalToast(`Downloading ${fileName || SITE_CONFIG.catalogFileName}...`);
    return;
  }

  activePendingDownload = { triggerLabel, preferredModels, pdfUrl, fileName };
  trackVisitorEvent('open_pdf_gate', triggerLabel);

  const modal = ensurePdfGateModal();
  modal.querySelector('#pg-error')?.classList.remove('is-visible');
  modal.classList.add('is-open');
  setTimeout(() => {
    modal.querySelector('#pg-phone')?.focus();
  }, 60);
}

/**
 * 一键为容器内的所有 [data-download-pdf] 链接挂载强制留资门禁
 */
export function bindPdfDownloadTriggers(root = document, { triggerPrefix = '官网', preferredModels = [] } = {}) {
  root.querySelectorAll('[data-download-pdf]').forEach((el) => {
    if (el.dataset.pdfGateBound === '1') return;
    el.dataset.pdfGateBound = '1';
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const text = (el.textContent || '2026 PDF').replace(/\s+/g, ' ').trim().slice(0, 32);
      requestCatalogPdfDownload({
        triggerLabel: `${triggerPrefix} · ${text}`,
        preferredModels,
        pdfUrl: el.getAttribute('href') || SITE_CONFIG.catalogPdfUrl,
        fileName: el.getAttribute('download') || SITE_CONFIG.catalogFileName,
      });
    });
  });
}
