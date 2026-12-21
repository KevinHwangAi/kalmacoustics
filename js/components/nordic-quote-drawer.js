/**
 * Nordic Slide-Over Shell + 4-Step B2B Quote Drawer (WhatsApp + Dual Outlook Email + Live QR)
 * Zero browser native alerts/popups.
 */
import {
  SITE_CONFIG,
  toRootAssetUrl,
  buildWhatsAppUrl,
  buildMailtoUrl,
  trackConversionEvent,
} from '../data/site-config.js';
import { WALL_TIERS } from '../data/sectors-tiers.js';
import {
  sbInsertPublicInquiry,
} from '../data/supabase-client.js';
import {
  trackVisitorEvent,
  getVisitorSessionContext,
} from '../data/visitor-tracker.js';
import {
  extractValidContact,
  getSavedVerifiedLead,
  saveVerifiedLead,
  requestCatalogPdfDownload,
} from './nordic-pdf-gate.js';
import { renderQrSvg } from '../vendor/qr-svg.js';

let dynamicModelCodes = ['KS-S', 'KS-M1', 'KS-M2', 'KS-L', 'KS-XL', 'KS-ALU', 'KS-STUDIO', 'CUSTOM-CAD'];

export function setAvailableQuoteModelCodes(codes = []) {
  const merged = Array.from(new Set([...codes.filter(Boolean), 'CUSTOM-CAD']));
  if (merged.length > 1) dynamicModelCodes = merged;
}

const quoteState = {
  contact: '',
  role: 'Distributor / Furniture Dealer',
  market: '',
  volume: '3–9 Units (Commercial Batch)',
  facility: 'Corporate & Government Offices',
  models: new Set(['KS-L']),
  wallTier: 'Tier 02 · Executive Standard (48mm)',
};

let lastLoggedSignature = '';
let lastLoggedAt = 0;

// 半途留资草稿挽回状态机
const capturedDraftContacts = new Set();
let quoteDrawerActive = false;
let quoteSubmittedInCurrentOpen = false;
let initialContactBaseline = '';
let draftIdleTimer = null;

function clearDraftIdleTimer() {
  if (draftIdleTimer) {
    clearTimeout(draftIdleTimer);
    draftIdleTimer = null;
  }
}

function detectTrafficSource() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = params.get('utm_source');
    const utmCampaign = params.get('utm_campaign');
    if (utmSource || utmCampaign) {
      return `UTM · ${[utmSource, utmCampaign].filter(Boolean).join(' / ')}`;
    }
    if (document.referrer) {
      const refHost = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (refHost && refHost !== window.location.hostname) {
        return `Referrer · ${refHost}`;
      }
    }
  } catch {
    /* ignore */
  }
  return `官网询盘抽屉 (${window.location.hostname || 'direct'})`;
}

function parseQuoteLeadPayload(rawContactText, briefText) {
  const ctx = getVisitorSessionContext();
  const rawContact = (rawContactText || '').trim();
  const check = extractValidContact(rawContact, rawContact);
  const marketStr = (quoteState.market || '').trim();
  const [cityPart, countryPart] = marketStr.includes(',')
    ? marketStr.split(',').map((s) => s.trim())
    : ['', marketStr];

  const roleCn = quoteState.role.includes('Distributor')
    ? '批发/经销商'
    : quoteState.role.includes('Fit-Out')
      ? '装修/工程总包'
      : '企业/机构自用';

  const modelsArr = Array.from(quoteState.models);
  const seriesIds = [];
  if (modelsArr.some((m) => m.startsWith('KS'))) seriesIds.push('kalmspace');
  if (modelsArr.some((m) => m.startsWith('KD'))) seriesIds.push('kalmdesign');
  if (!seriesIds.length) seriesIds.push('kalmspace');

  const cleanName = rawContact
    ? rawContact
        .replace(check.email || '', '')
        .replace(check.phone || '', '')
        .replace(/[·|,-]+/g, ' ')
        .trim()
    : '';

  return {
    ctx,
    rawContact,
    phone: check.phone,
    email: check.email,
    hasValidContact: check.ok,
    cleanName,
    country: countryPart || marketStr || ctx.country || '',
    city: cityPart || ctx.city || '',
    roleCn,
    modelsArr,
    seriesIds,
    briefText: (briefText || '').slice(0, 4800),
  };
}

function flushAbandonedQuoteDraft(reason = '关闭抽屉未点发送') {
  clearDraftIdleTimer();
  if (!quoteDrawerActive || quoteSubmittedInCurrentOpen) return;

  const currentRaw = (quoteState.contact || '').trim();
  if (!currentRaw || currentRaw === initialContactBaseline) return;

  const parsed = parseQuoteLeadPayload(currentRaw, formatQuoteMessage());
  if (!parsed.hasValidContact) return;

  const contactKey = `${parsed.phone}|${parsed.email}`.toLowerCase();
  if (capturedDraftContacts.has(contactKey)) return;
  capturedDraftContacts.add(contactKey);

  saveVerifiedLead({
    phone: parsed.phone,
    email: parsed.email,
    name: parsed.cleanName,
  });

  const displayTitle = `[半途留资·未发送] ${parsed.cleanName || parsed.country || '官网买家'}`;
  const journeyNote = parsed.ctx.recentActions.length
    ? `\n• 浏览轨迹：${parsed.ctx.recentActions.join(' → ')}`
    : '';

  sbInsertPublicInquiry({
    customer_name: displayTitle.slice(0, 180),
    phone: parsed.phone,
    email: parsed.email,
    country: parsed.country,
    city: parsed.city,
    buyer_role: parsed.roleCn,
    series_ids: parsed.seriesIds,
    models: parsed.modelsArr,
    wall_tier: quoteState.wallTier,
    volume: quoteState.volume,
    scene: quoteState.facility,
    source: `[半途挽回] ${detectTrafficSource()}`.slice(0, 160),
    channel: 'draft',
    brief_message: `${parsed.briefText}\n\n[Draft Auto-Saved · Visitor ${parsed.ctx.visitorId}]${journeyNote}`.slice(0, 4800),
    stage: 'new',
    notes: `客户在 4 步询盘框输入了联系方式「${parsed.rawContact}」但未点击发送（时机：${reason} · 会话 ${parsed.ctx.visitorId}），系统自动挽回，可直接加 WhatsApp 或发邮件主动开发！`,
  }).catch(() => {
    /* 静默容错 */
  });

  trackVisitorEvent('draft_contact', `${parsed.phone || parsed.email} · ${parsed.modelsArr.join(',')}`);
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAbandonedQuoteDraft('切换/离开页面');
    }
  });
  window.addEventListener('pagehide', () => {
    flushAbandonedQuoteDraft('关闭网页');
  });
}

function captureLeadSilently(channel, briefText) {
  quoteSubmittedInCurrentOpen = true;
  clearDraftIdleTimer();

  const sig = `${channel}|${quoteState.contact}|${quoteState.market}|${Array.from(quoteState.models).join(',')}|${briefText}`;
  const now = Date.now();
  if (sig === lastLoggedSignature && now - lastLoggedAt < 15000) return;
  lastLoggedSignature = sig;
  lastLoggedAt = now;

  const parsed = parseQuoteLeadPayload(quoteState.contact, briefText);
  if (parsed.hasValidContact) {
    capturedDraftContacts.add(`${parsed.phone}|${parsed.email}`.toLowerCase());
    saveVerifiedLead({
      phone: parsed.phone,
      email: parsed.email,
      name: parsed.cleanName,
    });
  }

  const fallbackName = `官网${channel === 'email' ? '邮件' : 'WA'}询盘${parsed.country ? ` (${parsed.country})` : ''}`;

  sbInsertPublicInquiry({
    customer_name: (parsed.cleanName || fallbackName).slice(0, 180),
    phone: parsed.phone,
    email: parsed.email,
    country: parsed.country,
    city: parsed.city,
    buyer_role: parsed.roleCn,
    series_ids: parsed.seriesIds,
    models: parsed.modelsArr,
    wall_tier: quoteState.wallTier,
    volume: quoteState.volume,
    scene: quoteState.facility,
    source: detectTrafficSource(),
    channel,
    brief_message: parsed.briefText,
    stage: 'new',
    notes: parsed.rawContact
      ? `客户自填联系信息：${parsed.rawContact}（会话 ${parsed.ctx.visitorId}）`
      : `官网 4 步询盘抽屉自动捕获（会话 ${parsed.ctx.visitorId}）`,
  }).catch(() => {
    /* 静默容错：绝不阻塞客户跳转 WhatsApp 或邮件 */
  });
}

export function showNordicToast(msg) {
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

export function openDrawerShell({ eyebrow, html, footerHtml, onMount }) {
  const backdrop = document.getElementById('n-drawer-backdrop');
  const panel = document.getElementById('n-drawer-panel');
  if (!backdrop || !panel) return;

  panel.innerHTML = `
    <div class="n-drawer-head">
      <span class="n-drawer-eyebrow">${eyebrow}</span>
      <button type="button" class="n-drawer-close" aria-label="Close drawer">✕</button>
    </div>
    <div class="n-drawer-body">${html}</div>
    ${footerHtml ? `<div class="n-drawer-foot">${footerHtml}</div>` : ''}
  `;

  backdrop.classList.add('is-open');
  document.body.classList.add('drawer-open');
  document.body.style.overflow = 'hidden';

  panel.querySelector('.n-drawer-close').addEventListener('click', closeDrawerShell);
  if (onMount) onMount(panel);
}

export function closeDrawerShell() {
  flushAbandonedQuoteDraft('关闭询盘抽屉');
  quoteDrawerActive = false;
  const backdrop = document.getElementById('n-drawer-backdrop');
  if (!backdrop) return;
  backdrop.classList.remove('is-open');
  document.body.classList.remove('drawer-open');
  document.body.style.overflow = '';
  if (/^#(pod=|space=|factory=|walls|quote)/i.test(window.location.hash)) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

function formatQuoteMessage() {
  const loc = quoteState.market.trim() ? ` in ${quoteState.market.trim()}` : '';
  const modelsStr = Array.from(quoteState.models).join(', ') || 'commercial soundproof pods';
  const lead = quoteState.role.includes('Distributor')
    ? `Hi Kevin, we are an office furniture dealer / distributor${loc} inquiring about B2B wholesale supply.`
    : quoteState.role.includes('Fit-Out')
      ? `Hi Kevin, we are a fit-out / engineering contractor${loc} sourcing pods for a client project.`
      : `Hi Kevin, I'm inquiring on behalf of our organization${loc} for our own facility deployment.`;

  return [
    lead,
    ``,
    `• Order Volume: ${quoteState.volume}`,
    `• Space Type: ${quoteState.facility}`,
    `• Models & Wall Spec: ${modelsStr} (${quoteState.wallTier})`,
    ``,
    `Could you share your recommended configuration and B2B factory quotation?`,
  ].join('\n');
}

export function openQuoteDrawer(prefill = {}) {
  if (prefill.role) quoteState.role = prefill.role;
  if (prefill.market) quoteState.market = prefill.market;
  if (prefill.volume) quoteState.volume = prefill.volume;
  if (prefill.facility) quoteState.facility = prefill.facility;
  if (Array.isArray(prefill.models) && prefill.models.length) {
    quoteState.models = new Set(prefill.models);
  }
  if (prefill.wallTier) quoteState.wallTier = prefill.wallTier;

  // 若客户此前已通过 PDF 解锁留过联系方式，自动帮其预填并设为基线避免无修改重复生成草稿
  if (!quoteState.contact) {
    const saved = getSavedVerifiedLead();
    if (saved && (saved.phone || saved.email)) {
      quoteState.contact = [saved.name, saved.phone, saved.email].filter(Boolean).join(' · ');
    }
  }
  quoteDrawerActive = true;
  quoteSubmittedInCurrentOpen = false;
  initialContactBaseline = (quoteState.contact || '').trim();
  clearDraftIdleTimer();

  const roles = [
    ['Wholesale / Dealer', 'Distributor / Furniture Dealer'],
    ['Fit-Out / Tender', 'Fit-Out / Engineering Contractor'],
    ['Company / Clinic Use', 'Organization Direct Buyer'],
  ];
  const volumes = [
    ['1–2 Sample Units', '1–2 Units (Sample / Pilot)'],
    ['3–9 Batch Units', '3–9 Units (Commercial Batch)'],
    ['10+ Container (FCL)', '10+ Units (Container Load)'],
  ];
  const quickMarkets = [
    ['UAE', 'Dubai / Abu Dhabi, UAE'],
    ['Saudi Arabia', 'Riyadh / Jeddah, Saudi Arabia'],
    ['Qatar', 'Doha, Qatar'],
    ['Kuwait / Oman', 'Kuwait / Oman'],
    ['USA', 'United States'],
    ['UK / Europe', 'UK / Europe'],
  ];
  const spaces = [
    'Corporate & Government Offices',
    'Hospitals & Telehealth Clinics',
    'Universities & Libraries',
    'Livestream & Broadcast Studios',
    'Covered Semi-Outdoor Atriums',
  ];
  const modelCodes = dynamicModelCodes;
  const wallTierOptions = WALL_TIERS.map((t) => [t.shortChip, t.quoteValue]);

  history.replaceState(null, '', '#quote');
  trackVisitorEvent('open_quote', Array.from(quoteState.models).join(', '));

  openDrawerShell({
    eyebrow: '4-STEP DIRECT FACTORY QUOTATION',
    html: `
      <h3 style="font-size:1.55rem;font-weight:600;letter-spacing:-0.02em;">Configure Your B2B Quote</h3>
      <p style="font-size:0.86rem;color:var(--nordic-muted);margin-top:6px;line-height:1.5;">
        Export Director Kevin · WhatsApp <strong>${SITE_CONFIG.whatsappDisplay}</strong> ·
        <button type="button" id="dq-copy-email" style="background:none;border:none;padding:0;color:var(--nordic-ink);font-weight:600;text-decoration:underline;cursor:pointer;">
          ${SITE_CONFIG.directorEmail}
        </button>
      </p>

      <div class="d-step-group" style="margin-top:20px;">
        <span class="d-step-lbl">01 · Buyer Profile</span>
        <div class="d-chip-row" id="dq-roles">
          ${roles.map(([lbl, val]) => `<button type="button" class="d-chip ${quoteState.role === val ? 'is-selected' : ''}" data-val="${val}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="d-step-group">
        <span class="d-step-lbl">02 · Target Country / City &amp; Quantity</span>
        <div class="d-chip-row" style="margin-bottom:8px;" id="dq-regions">
          ${quickMarkets
            .map(
              ([lbl, val]) =>
                `<button type="button" class="d-chip d-chip-sm ${quoteState.market === val ? 'is-selected' : ''}" data-region="${val}">${lbl}</button>`
            )
            .join('')}
        </div>
        <input id="dq-market" class="d-input" placeholder="Or type destination city (optional, e.g. Riyadh / Dubai / Miami)" value="${quoteState.market.replace(/"/g, '&quot;')}" />
        <input id="dq-contact" class="d-input" style="margin-top:8px;" placeholder="Your Name / Company / WhatsApp or Email (optional)" value="${quoteState.contact.replace(/"/g, '&quot;')}" />
        <div class="d-chip-row" style="margin-top:9px;" id="dq-vols">
          ${volumes.map(([lbl, val]) => `<button type="button" class="d-chip ${quoteState.volume === val ? 'is-selected' : ''}" data-val="${val}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="d-step-group">
        <span class="d-step-lbl">03 · Space, Pod Models &amp; Acoustic Wall Grade</span>
        <div class="d-chip-row" id="dq-spaces" style="margin-bottom:10px;">
          ${spaces.map((sp) => `<button type="button" class="d-chip ${quoteState.facility === sp ? 'is-selected' : ''}" data-val="${sp}">${sp}</button>`).join('')}
        </div>
        <div class="d-chip-row" id="dq-models" style="margin-bottom:10px;">
          ${modelCodes.map((m) => `<button type="button" class="d-chip ${quoteState.models.has(m) ? 'is-selected' : ''}" data-val="${m}">${m}</button>`).join('')}
        </div>
        <div class="d-chip-row" id="dq-tiers">
          ${wallTierOptions.map(([lbl, val]) => `<button type="button" class="d-chip d-chip-sm ${quoteState.wallTier === val ? 'is-selected' : ''}" data-val="${val}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="d-step-group" style="margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="d-step-lbl" style="margin-bottom:0;">04 · Auto-Formatted B2B Brief (Editable)</span>
          <button type="button" id="dq-copy-btn" style="background:none;border:none;font-family:var(--font-mono);font-size:0.7rem;font-weight:700;color:var(--nordic-ink);cursor:pointer;text-decoration:underline;">
            Copy Brief Text
          </button>
        </div>
        <textarea id="dq-preview" class="d-textarea">${formatQuoteMessage()}</textarea>

        <!-- Real-Time Dynamic Scan-to-Chat WhatsApp QR Card for Desktop Buyers -->
        <div class="d-qr-card">
          <div class="d-qr-svg-box" id="dq-qr-box" aria-label="Scan QR to open WhatsApp chat"></div>
          <div>
            <div class="d-qr-live-tag">
              <span class="d-qr-dot"></span>
              <span>SCAN WITH PHONE · ${SITE_CONFIG.whatsappDisplay}</span>
            </div>
            <div style="font-size:0.9rem;font-weight:600;margin-top:4px;">On a Computer? Scan to Send Instantly</div>
            <p style="font-size:0.76rem;color:var(--nordic-muted);margin-top:3px;line-height:1.45;">
              This QR updates live with your selections above — scan with your phone camera to launch WhatsApp, or use Email below.
            </p>
          </div>
        </div>
      </div>
    `,
    footerHtml: `
      <a href="${buildWhatsAppUrl(formatQuoteMessage())}" target="_blank" rel="noopener" class="d-btn-wa" id="dq-send-wa">
        Send via WhatsApp →
      </a>
      <a href="${buildMailtoUrl(formatQuoteMessage())}" class="d-btn-line" id="dq-send-mail" title="Email ${SITE_CONFIG.directorEmail}">
        ✉ Email
      </a>
      <a href="${toRootAssetUrl(SITE_CONFIG.catalogPdfUrl)}" download="${SITE_CONFIG.catalogFileName}" class="d-btn-line" id="dq-pdf-dl">↓ PDF</a>
    `,
    onMount(panel) {
      const preview = panel.querySelector('#dq-preview');
      const marketIn = panel.querySelector('#dq-market');
      const contactIn = panel.querySelector('#dq-contact');
      const sendWaLink = panel.querySelector('#dq-send-wa');
      const sendMailLink = panel.querySelector('#dq-send-mail');
      const qrBox = panel.querySelector('#dq-qr-box');

      const buildCompactQrUrl = () => {
        const roleShort = quoteState.role.includes('Distributor')
          ? 'Dealer/Wholesale'
          : quoteState.role.includes('Fit-Out')
            ? 'Fit-Out Project'
            : 'Direct Facility';
        const loc = quoteState.market.trim() || 'Global';
        const qty = quoteState.volume.split(' (')[0];
        const modelsStr = Array.from(quoteState.models).join(', ') || 'Pods';
        const tierShort = quoteState.wallTier.split(' · ')[0];
        const compactMsg = `Hi Kevin, B2B Quote Request:\n- ${roleShort} (${loc})\n- Qty: ${qty}\n- Models: ${modelsStr} (${tierShort}) | ${quoteState.facility}`;
        return buildWhatsAppUrl(compactMsg);
      };

      const syncOutboundChannels = (textVal) => {
        const waHref = buildWhatsAppUrl(textVal);
        const modelsStr = Array.from(quoteState.models).join(', ') || 'Commercial Pods';
        const subject = `KalmSpace B2B Quote — ${modelsStr} (${quoteState.volume.split(' (')[0]})`;
        if (sendWaLink) sendWaLink.href = waHref;
        if (sendMailLink) sendMailLink.href = buildMailtoUrl(textVal, subject);
        if (qrBox) {
          try {
            qrBox.innerHTML = renderQrSvg(buildCompactQrUrl(), { ecc: 'L', margin: 1 });
          } catch {
            qrBox.innerHTML = renderQrSvg(buildWhatsAppUrl(), { ecc: 'L', margin: 1 });
          }
        }
      };

      const refresh = () => {
        const msg = formatQuoteMessage();
        preview.value = msg;
        syncOutboundChannels(msg);
      };

      syncOutboundChannels(preview.value);

      const bindSingle = (sel, key) => {
        panel.querySelectorAll(`${sel} .d-chip`).forEach((btn) => {
          btn.addEventListener('click', () => {
            quoteState[key] = btn.dataset.val;
            panel.querySelectorAll(`${sel} .d-chip`).forEach((b) => b.classList.toggle('is-selected', b === btn));
            refresh();
          });
        });
      };
      bindSingle('#dq-roles', 'role');
      bindSingle('#dq-vols', 'volume');
      bindSingle('#dq-spaces', 'facility');
      bindSingle('#dq-tiers', 'wallTier');

      panel.querySelectorAll('#dq-models .d-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.dataset.val;
          if (quoteState.models.has(code) && quoteState.models.size > 1) quoteState.models.delete(code);
          else quoteState.models.add(code);
          btn.classList.toggle('is-selected', quoteState.models.has(code));
          refresh();
        });
      });

      panel.querySelectorAll('#dq-regions .d-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          quoteState.market = btn.dataset.region;
          marketIn.value = quoteState.market;
          panel
            .querySelectorAll('#dq-regions .d-chip')
            .forEach((b) => b.classList.toggle('is-selected', b === btn));
          refresh();
        });
      });

      marketIn.addEventListener('input', () => {
        quoteState.market = marketIn.value;
        panel.querySelectorAll('#dq-regions .d-chip').forEach((b) => b.classList.remove('is-selected'));
        refresh();
      });

      contactIn?.addEventListener('input', () => {
        quoteState.contact = contactIn.value;
        clearDraftIdleTimer();
        const check = extractValidContact(quoteState.contact, quoteState.contact);
        if (check.ok && quoteState.contact.trim() !== initialContactBaseline) {
          draftIdleTimer = setTimeout(() => {
            flushAbandonedQuoteDraft('输入联系方式停留 15 秒未发送');
          }, 15000);
        }
      });

      // Keep wa.me, mailto, and QR code synced even when user manually edits Step 04 textarea
      preview.addEventListener('input', () => {
        syncOutboundChannels(preview.value);
      });

      panel.querySelector('#dq-copy-email')?.addEventListener('click', async () => {
        trackVisitorEvent('copy_contact', `复制总监邮箱 ${SITE_CONFIG.directorEmail}`);
        try {
          await navigator.clipboard.writeText(SITE_CONFIG.directorEmail);
          showNordicToast(`Email copied: ${SITE_CONFIG.directorEmail}`);
        } catch {
          showNordicToast(`Export Director Email: ${SITE_CONFIG.directorEmail}`);
        }
      });

      panel.querySelector('#dq-copy-btn')?.addEventListener('click', async () => {
        trackVisitorEvent('copy_contact', `复制询盘简报 (${Array.from(quoteState.models).join(', ')})`);
        flushAbandonedQuoteDraft('复制了询盘文案');
        try {
          await navigator.clipboard.writeText(preview.value);
          showNordicToast(`Brief copied! Ready for WhatsApp or ${SITE_CONFIG.directorEmail}.`);
        } catch {
          preview.select();
          document.execCommand('copy');
          showNordicToast('Brief copied to clipboard.');
        }
      });

      sendWaLink.addEventListener('click', () => {
        captureLeadSilently('whatsapp', preview.value);
        trackVisitorEvent('submit_quote', `WhatsApp · ${Array.from(quoteState.models).join(', ')}`);
        trackConversionEvent('Lead', { content_name: 'WhatsApp_B2B_Quote' });
        showNordicToast(`Opening WhatsApp chat with Kevin (${SITE_CONFIG.whatsappDisplay})...`);
      });

      sendMailLink?.addEventListener('click', () => {
        captureLeadSilently('email', preview.value);
        trackVisitorEvent('submit_quote', `Email · ${Array.from(quoteState.models).join(', ')}`);
        trackConversionEvent('Lead', { content_name: 'Email_B2B_Quote' });
        showNordicToast(`Opening email draft to ${SITE_CONFIG.directorEmail}...`);
      });

      panel.querySelector('#dq-pdf-dl')?.addEventListener('click', (e) => {
        e.preventDefault();
        requestCatalogPdfDownload({
          triggerLabel: '4步询盘框 · ↓ PDF',
          preferredModels: Array.from(quoteState.models),
        });
      });
    },
  });
}
