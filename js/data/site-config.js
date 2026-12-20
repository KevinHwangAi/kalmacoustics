/**
 * Global Brand, Factory, Contact & Conversion Tracking Configuration
 * Centralized module so WhatsApp, dual Outlook emails, catalog paths, and Meta Pixel stay decoupled.
 */
export const SITE_CONFIG = {
  parentBrand: 'KalmAcoustics',
  domain: 'kalmacoustics.com',
  brandName: 'KalmSpace',
  brandTagline: 'Architectural Acoustic Pods · Source Factory',
  whatsappNumberRaw: '8619521205882',
  whatsappDisplay: '+86 195 2120 5882',
  generalEmail: 'info@kalmacoustics.com',
  directorEmail: 'kevin@kalmacoustics.com',
  contactPerson: 'Kevin',
  contactRole: 'Factory Export Director',
  factoryBase: 'Panyu District, Guangzhou & Foshan Industrial Base, Guangdong, China',
  exportPorts: 'FOB Guangzhou / Shenzhen · CIF Jebel Ali / Hamad / Dammam / Global Ports · Door-to-Door DDP',
  productionLeadTime: '7–10 Working Days',
  catalogPdfUrl: '/assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
  catalogFileName: 'KalmSpace_Product_Catalog_2026_EN.pdf',
  // Paste your 15/16-digit Meta (Facebook) Pixel ID here anytime to activate Meta ad conversion tracking
  metaPixelId: '',
  // Paste your Google Analytics 4 (G-XXXXXXXXXX) and/or Google Ads Tag ID (AW-XXXXXXXXXX) here or in /admin/#settings
  googleTagId: '',
  // Optional Google Ads conversion send_to label (e.g. AW-123456789/AbCdEfGhIjKlMnOp) fired on WhatsApp/Email quote submit
  googleAdsSendTo: '',
  defaultQuickWhatsAppText:
    'Hi Kevin, I visited the KalmSpace (KalmAcoustics) factory website and would like to inquire about your commercial soundproof pods for B2B supply.',
};

/**
 * Normalize relative './assets/...' paths to root-relative '/assets/...'
 * so shared drawers and components render identically from '/' and '/pods/<sku>/'.
 */
export function toRootAssetUrl(url = '') {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:|mailto:|tel:|#|\/)/i.test(s)) return s;
  return `/${s.replace(/^\.?\//, '')}`;
}

/**
 * Build an official wa.me deep link with URL-encoded message text.
 */
export function buildWhatsAppUrl(messageText = SITE_CONFIG.defaultQuickWhatsAppText) {
  const encoded = encodeURIComponent(messageText.trim());
  return `https://wa.me/${SITE_CONFIG.whatsappNumberRaw}?text=${encoded}`;
}

/**
 * Build a pre-filled B2B mailto link routed to Export Director Kevin with official desk CC.
 */
export function buildMailtoUrl(
  messageText = SITE_CONFIG.defaultQuickWhatsAppText,
  subject = 'B2B Factory Quotation Request — KalmSpace Soundproof Pods'
) {
  const to = SITE_CONFIG.directorEmail || SITE_CONFIG.generalEmail;
  if (!to) return '#quote';
  const params = [];
  if (SITE_CONFIG.generalEmail && SITE_CONFIG.generalEmail !== to) {
    params.push(`cc=${encodeURIComponent(SITE_CONFIG.generalEmail)}`);
  }
  params.push(`subject=${encodeURIComponent(subject)}`);
  params.push(`body=${encodeURIComponent(messageText.trim())}`);
  return `mailto:${to}?${params.join('&')}`;
}

/**
 * Optional Meta Pixel & Google Tag (GA4 + Google Ads gtag.js) conversion loader.
 * Safe to call multiple times (e.g. on initial load and after Supabase cloud settings hydration).
 */
export function initTrackingPixel() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // 1. Meta (Facebook) Pixel
  const pid = (SITE_CONFIG.metaPixelId || '').trim();
  if (pid && window.__kalmFbqId !== pid) {
    if (!window.fbq) {
      /* eslint-disable */
      !(function (f, b, e, v, n, t, s) {
        if (f.fbq) return;
        n = f.fbq = function () {
          n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
        };
        if (!f._fbq) f._fbq = n;
        n.push = n;
        n.loaded = !0;
        n.version = '2.0';
        n.queue = [];
        t = b.createElement(e);
        t.async = !0;
        t.src = v;
        s = b.getElementsByTagName(e)[0];
        s.parentNode.insertBefore(t, s);
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      /* eslint-enable */
    }
    window.__kalmFbqId = pid;
    window.fbq('init', pid);
    window.fbq('track', 'PageView');
  }

  // 2. Google Tag (gtag.js — supports GA4 "G-..." and/or Google Ads "AW-...", comma-separated allowed)
  const rawGtags = (SITE_CONFIG.googleTagId || '')
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter((x) => /^(G|AW|GT|DC)-[A-Z0-9]+$/i.test(x));

  if (rawGtags.length > 0) {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
      window.gtag('js', new Date());
    }
    if (!window.__kalmGtagScriptLoaded) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(rawGtags[0])}`;
      document.head.appendChild(s);
      window.__kalmGtagScriptLoaded = true;
    }
    window.__kalmGtagConfigured = window.__kalmGtagConfigured || new Set();
    rawGtags.forEach((tagId) => {
      if (!window.__kalmGtagConfigured.has(tagId)) {
        window.__kalmGtagConfigured.add(tagId);
        window.gtag('config', tagId);
      }
    });
  }
}

export function trackConversionEvent(eventName, details = {}) {
  if (typeof window === 'undefined') return;

  if (typeof window.fbq === 'function') {
    window.fbq('track', eventName, details);
  }

  if (typeof window.gtag === 'function') {
    if (eventName === 'Lead') {
      window.gtag('event', 'generate_lead', {
        event_category: 'B2B_Quote',
        event_label: details.content_name || 'B2B_Factory_Quote',
        ...details,
      });
      const sendTo = (SITE_CONFIG.googleAdsSendTo || '').trim();
      if (sendTo) {
        window.gtag('event', 'conversion', { send_to: sendTo });
      }
    } else {
      window.gtag('event', 'b2b_engagement', {
        event_category: 'B2B_Catalog_or_Email',
        event_label: details.content_name || eventName,
        ...details,
      });
    }
  }
}

/**
 * Hydrate runtime SITE_CONFIG from a Supabase `public.site_settings` row
 * and refresh PDF download links + ad tracking tags on the active page.
 */
export function applyCloudSiteSettings(cfg) {
  if (!cfg) return;
  if (cfg.parent_brand) SITE_CONFIG.parentBrand = cfg.parent_brand;
  if (cfg.domain) SITE_CONFIG.domain = cfg.domain;
  if (cfg.whatsapp_number_raw) SITE_CONFIG.whatsappNumberRaw = cfg.whatsapp_number_raw;
  if (cfg.whatsapp_display) SITE_CONFIG.whatsappDisplay = cfg.whatsapp_display;
  if (cfg.general_email) SITE_CONFIG.generalEmail = cfg.general_email;
  if (cfg.director_email) SITE_CONFIG.directorEmail = cfg.director_email;
  if (cfg.contact_person) SITE_CONFIG.contactPerson = cfg.contact_person;
  if (cfg.factory_base) SITE_CONFIG.factoryBase = cfg.factory_base;
  if (cfg.production_lead_time) SITE_CONFIG.productionLeadTime = cfg.production_lead_time;
  if (cfg.catalog_pdf_url) {
    const normalizedPdf = toRootAssetUrl(cfg.catalog_pdf_url);
    SITE_CONFIG.catalogPdfUrl = normalizedPdf;
    if (typeof document !== 'undefined') {
      document.querySelectorAll('[data-download-pdf]').forEach((a) => {
        a.setAttribute('href', normalizedPdf);
      });
    }
  }
  let shouldInitTracking = false;
  if (cfg.meta_pixel_id && cfg.meta_pixel_id !== SITE_CONFIG.metaPixelId) {
    SITE_CONFIG.metaPixelId = cfg.meta_pixel_id;
    shouldInitTracking = true;
  }
  if (cfg.google_tag_id && cfg.google_tag_id !== SITE_CONFIG.googleTagId) {
    SITE_CONFIG.googleTagId = cfg.google_tag_id;
    shouldInitTracking = true;
  }
  if (cfg.google_ads_send_to) {
    SITE_CONFIG.googleAdsSendTo = cfg.google_ads_send_to;
  }
  if (shouldInitTracking) {
    initTrackingPixel();
  }
}
