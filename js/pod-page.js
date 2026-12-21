/**
 * Shared Controller for All 7 Standalone Static Pod SEO & Google Ads Landing Pages
 * (/pods/ks-s/ through /pods/ks-studio/)
 * Reuses the exact 4-Step B2B Quote Drawer, 4-Tier Walls Drawer, Visitor Tracker & Google/Meta Conversion Hooks.
 */
import {
  SITE_CONFIG,
  initTrackingPixel,
  trackConversionEvent,
  applyCloudSiteSettings,
} from './data/site-config.js';
import { sbSelect } from './data/supabase-client.js';
import {
  trackVisitorEvent,
  initBehaviorSensors,
} from './data/visitor-tracker.js';
import {
  openFactoryCraftDrawer,
  openFactoryEnvironmentDrawer,
} from './components/nordic-drawer.js';
import {
  closeDrawerShell,
  openQuoteDrawer,
  showNordicToast,
} from './components/nordic-quote-drawer.js';
import { bindPdfDownloadTriggers } from './components/nordic-pdf-gate.js';

function initPodLandingPage() {
  const podCode = document.body.dataset.podCode || 'KS-L';
  const defaultWallTier = document.body.dataset.defaultTier || 'Tier 02 · Executive Standard (48mm)';

  initTrackingPixel();
  trackVisitorEvent('view_product', `${podCode} (独立产品页)`);
  initBehaviorSensors(`${podCode} 单页`);

  // Header & Mobile Navigation
  const header = document.getElementById('n-header');
  const menuBtn = document.getElementById('n-menu-btn');
  const mobileMenu = document.getElementById('n-mobile-menu');

  const closeMobileMenu = () => {
    if (!menuBtn || !mobileMenu) return;
    menuBtn.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    mobileMenu.classList.remove('is-open');
    mobileMenu.setAttribute('aria-hidden', 'true');
  };

  menuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextOpen = !mobileMenu?.classList.contains('is-open');
    menuBtn.classList.toggle('is-open', nextOpen);
    menuBtn.setAttribute('aria-expanded', String(nextOpen));
    mobileMenu?.classList.toggle('is-open', nextOpen);
    mobileMenu?.setAttribute('aria-hidden', String(!nextOpen));
  });

  document.querySelectorAll('[data-mobile-link]').forEach((el) => {
    el.addEventListener('click', () => closeMobileMenu());
  });

  document.addEventListener('click', (e) => {
    if (mobileMenu?.classList.contains('is-open') && !header?.contains(e.target)) {
      closeMobileMenu();
    }
  });

  window.addEventListener(
    'scroll',
    () => header?.classList.toggle('is-scrolled', window.scrollY > 24),
    { passive: true }
  );

  document.getElementById('n-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'n-drawer-backdrop') closeDrawerShell();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawerShell();
      closeMobileMenu();
    }
  });

  // Scene <-> Real Showroom Photo Switcher
  const stageImg = document.getElementById('p-stage-img');
  const stageCap = document.getElementById('p-stage-cap');
  const stageBadge = document.getElementById('p-stage-badge');
  const thumbBtns = document.querySelectorAll('[data-pod-thumb]');

  thumbBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSrc = btn.dataset.src;
      const nextCap = btn.dataset.caption || '';
      const nextTag = btn.dataset.tag || 'Photo';
      if (stageImg && nextSrc) stageImg.src = nextSrc;
      if (stageCap) stageCap.textContent = nextCap;
      if (stageBadge) stageBadge.textContent = nextTag.toUpperCase();
      if (/real/i.test(nextTag)) {
        trackVisitorEvent('view_real_photo', `${podCode} · ${nextTag.slice(0, 28)}`);
      }
      thumbBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  // Pre-Selected B2B Quote Triggers for This Exact Pod SKU
  const launchPodQuote = (extra = {}) => {
    openQuoteDrawer({
      models: [podCode],
      wallTier: defaultWallTier,
      ...extra,
    });
  };

  document.querySelectorAll('[data-open-quote]').forEach((el) => {
    el.addEventListener('click', () => launchPodQuote());
  });

  document.querySelectorAll('[data-tier-select]').forEach((card) => {
    card.addEventListener('click', () => {
      const tier = card.dataset.tierSelect;
      trackVisitorEvent('select_wall_tier', `${podCode} · ${tier}`);
      launchPodQuote({ wallTier: tier });
    });
  });

  document.querySelectorAll('[data-open-factory]').forEach((el) => {
    el.addEventListener('click', () => openFactoryCraftDrawer());
  });

  document.querySelectorAll('[data-open-factory-env]').forEach((el) => {
    el.addEventListener('click', () => openFactoryEnvironmentDrawer(0));
  });

  bindPdfDownloadTriggers(document, {
    triggerPrefix: `${podCode} 单页`,
    preferredModels: [podCode],
  });

  document.querySelectorAll('[data-email-link]').forEach((el) => {
    el.addEventListener('click', () => {
      trackVisitorEvent('click_email', `${podCode} Email`);
      trackConversionEvent('Contact', { content_name: `${podCode}_Email_Inquiry` });
      showNordicToast(`Opening email to ${SITE_CONFIG.generalEmail}...`);
    });
  });

  document.getElementById('capsule-quote-btn')?.addEventListener('click', () => {
    const roleSel = document.getElementById('capsule-role')?.value;
    const mktSel = document.getElementById('capsule-market')?.value || '';
    const [market, volume] = mktSel.includes('|') ? mktSel.split('|') : [mktSel, ''];
    launchPodQuote({
      role: roleSel,
      market: market || '',
      volume: volume || '3–9 Units (Commercial Batch)',
    });
  });

  // Support direct #quote or #walls deep links on Google Ads sitelinks
  const routeHash = () => {
    const h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
    if (h === 'quote') launchPodQuote();
    else if (h === 'walls' || h === 'tiers') openFactoryCraftDrawer();
  };
  routeHash();
  window.addEventListener('hashchange', routeHash);

  // Live Cloud Settings Hydration (WhatsApp / Emails / PDF / Google Tag / Meta Pixel)
  sbSelect('site_settings', 'select=*&id=eq.global', { auth: false })
    .then((rows) => {
      if (rows?.[0]) applyCloudSiteSettings(rows[0]);
    })
    .catch(() => {
      /* Keep static fallback */
    });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPodLandingPage);
} else {
  initPodLandingPage();
}
