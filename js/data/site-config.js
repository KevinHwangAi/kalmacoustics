/**
 * Global Brand, Factory, Contact & Conversion Tracking Configuration
 * Centralized module so WhatsApp, dual Outlook emails, catalog paths, and Meta Pixel stay decoupled.
 */
export const SITE_CONFIG = {
  brandName: 'KalmSpace',
  brandTagline: 'Architectural Acoustic Pods · Source Factory',
  whatsappNumberRaw: '8619521205882',
  whatsappDisplay: '+86 195 2120 5882',
  generalEmail: 'kalmspace@outlook.com',
  directorEmail: 'kevin.kalmspace@outlook.com',
  contactPerson: 'Kevin',
  contactRole: 'Factory Export Director',
  factoryBase: 'Panyu District, Guangzhou & Foshan Industrial Base, Guangdong, China',
  exportPorts: 'FOB Guangzhou / Shenzhen · CIF Jebel Ali / Hamad / Dammam / Global Ports · Door-to-Door DDP',
  productionLeadTime: '7–10 Working Days',
  catalogPdfUrl: './assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
  catalogFileName: 'KalmSpace_Product_Catalog_2026_EN.pdf',
  // Paste your 15/16-digit Meta (Facebook) Pixel ID here anytime to activate ad conversion tracking
  metaPixelId: '',
  defaultQuickWhatsAppText:
    'Hi Kevin, I visited the KalmSpace factory website and would like to inquire about your commercial soundproof pods for B2B supply.',
};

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
 * Optional Meta Pixel & GA4 conversion hook (no-op when metaPixelId is empty).
 */
export function initTrackingPixel() {
  const pid = (SITE_CONFIG.metaPixelId || '').trim();
  if (!pid || typeof window === 'undefined' || window.fbq) return;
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
  window.fbq('init', pid);
  window.fbq('track', 'PageView');
}

export function trackConversionEvent(eventName, details = {}) {
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
    window.fbq('track', eventName, details);
  }
}
