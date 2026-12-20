/**
 * Nordic Architectural Gallery Homepage Controller (Style A)
 * Renders ultra-clean visual pod cards (with 1-click Scene <-> Real toggle)
 * and wires the Bento tiles & bottom dark capsule quick B2B configurator.
 */
import { PRODUCTS } from '../data/products.js';
import { SITE_CONFIG, initTrackingPixel, trackConversionEvent } from '../data/site-config.js';
import {
  sbSelect,
  mapProductFromDb,
  mapCloudProductToStorefrontPod,
} from '../data/supabase-client.js';
import { trackVisitorEvent } from '../data/visitor-tracker.js';
import {
  openProductDetailDrawer,
  openSpacesDrawer,
  openFactoryEnvironmentDrawer,
  openFactoryCraftDrawer,
} from './nordic-drawer.js';
import {
  closeDrawerShell,
  openQuoteDrawer,
  setAvailableQuoteModelCodes,
  showNordicToast,
} from './nordic-quote-drawer.js';

const FEATURED_FOUR_IDS = ['ks-s', 'ks-m2', 'ks-l', 'ks-alu'];

const SHORT_TITLES = {
  'ks-s': ['KS-S Solo', '1P · 1.0×1.0m'],
  'ks-m1': ['KS-M1 Work & Clinic', '1–2P · 1.28×1.2m'],
  'ks-m2': ['KS-M2 Consult', '2P · 1.5×1.28m'],
  'ks-l': ['KS-L Meeting', '4P · 1.8×1.5m'],
  'ks-xl': ['KS-XL Boardroom', '6P · 2.0×1.8m'],
  'ks-alu': ['KS-ALU Atrium', 'Full-Aluminum'],
  'ks-studio': ['KS-STUDIO Broadcast', 'Level-3 Studio'],
};

export function initNordicHomepage() {
  initTrackingPixel();
  trackVisitorEvent('page_view', window.location.hash || '首页');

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

  // Backdrop click & Escape key close handlers
  document.getElementById('n-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'n-drawer-backdrop') closeDrawerShell();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawerShell();
      closeMobileMenu();
    }
  });

  // Collection Grid Rendering (Default: Featured 4 on 1 row like Draft A, toggleable to All 7)
  const gridEl = document.getElementById('n-pod-grid');
  const filterBtns = document.querySelectorAll('[data-n-filter]');
  let activeProducts = [...PRODUCTS];
  let currentFilter = 'featured';
  const realPhotoMode = {};

  const getFeaturedProducts = () => {
    const explicit = activeProducts.filter((p) => p.featured);
    if (explicit.length) return explicit;
    return FEATURED_FOUR_IDS.map((id) => activeProducts.find((p) => p.id === id)).filter(Boolean);
  };

  const syncCollectionTabCounts = () => {
    const featuredCount = getFeaturedProducts().length;
    const totalCount = activeProducts.length;
    filterBtns.forEach((b) => {
      if (b.dataset.nFilter === 'featured') b.textContent = `Featured (${featuredCount})`;
      if (b.dataset.nFilter === 'all') b.textContent = `All ${totalCount} Models`;
    });
    const heroBtn = document.getElementById('hero-explore-all');
    if (heroBtn) heroBtn.textContent = `Explore ${totalCount} Models`;
  };

  const renderPods = () => {
    if (!gridEl) return;
    const list = currentFilter === 'featured' ? getFeaturedProducts() : activeProducts;

    gridEl.innerHTML = list
      .map((p) => {
        const isReal = Boolean(realPhotoMode[p.id]);
        const realSrc = p.realPhotos?.[0]?.src || p.scenePhoto;
        const imgSrc = isReal ? realSrc : p.scenePhoto;
        const [shortName, shortSpec] = SHORT_TITLES[p.id] || [p.code, p.capacity];
        return `
        <article class="n-pod-card" data-pid="${p.id}">
          <div class="n-pod-pic">
            <img src="${imgSrc}" alt="${shortName}" loading="lazy" />
            <button type="button" class="n-scene-pill ${isReal ? 'is-real' : ''}" data-toggle-real="${p.id}">
              ${isReal ? '✓ Real Photo' : 'Scene | Real'}
            </button>
          </div>
          <div class="n-pod-meta">
            <h3>${shortName}</h3>
            <span>${shortSpec}</span>
          </div>
        </article>
      `;
      })
      .join('');

    gridEl.querySelectorAll('.n-pod-card').forEach((card) => {
      const pid = card.dataset.pid;
      const product = activeProducts.find((p) => p.id === pid);
      if (!product) return;

      card.addEventListener('click', (e) => {
        const toggleBtn = e.target.closest('[data-toggle-real]');
        if (toggleBtn) {
          e.stopPropagation();
          realPhotoMode[pid] = !realPhotoMode[pid];
          renderPods();
          return;
        }
        openProductDetailDrawer(product, Boolean(realPhotoMode[pid]));
      });
    });
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.nFilter;
      filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderPods();
    });
  });

  // Hero "Explore 7 Models" switches to All 7 and scrolls smoothly
  document.getElementById('hero-explore-all')?.addEventListener('click', () => {
    currentFilter = 'all';
    filterBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.nFilter === 'all'));
    renderPods();
    document.getElementById('collection')?.scrollIntoView({ behavior: 'smooth' });
  });

  renderPods();

  // Bento Floor Tiles -> Open Spaces Drawer
  document.querySelectorAll('[data-open-space]').forEach((tile) => {
    tile.addEventListener('click', () => openSpacesDrawer(tile.dataset.openSpace));
  });

  // Factory Environment Photo Cards -> Open 6-Photo Factory Walkthrough Drawer
  document.querySelectorAll('[data-factory-photo]').forEach((card) => {
    card.addEventListener('click', () => {
      openFactoryEnvironmentDrawer(Number(card.dataset.factoryPhoto) || 0);
    });
  });

  // 4-Tier Walls / Quote / PDF Triggers
  document.querySelectorAll('[data-open-factory]').forEach((el) => {
    el.addEventListener('click', () => openFactoryCraftDrawer());
  });

  document.querySelectorAll('[data-open-quote]').forEach((el) => {
    el.addEventListener('click', () => openQuoteDrawer());
  });

  document.querySelectorAll('[data-download-pdf]').forEach((el) => {
    el.addEventListener('click', () => {
      trackVisitorEvent('download_pdf', '2026 Product Catalog PDF');
      trackConversionEvent('Contact', { content_name: 'Catalog_2026_PDF' });
      showNordicToast(`Downloading ${SITE_CONFIG.catalogFileName}...`);
    });
  });

  document.querySelectorAll('[data-email-link]').forEach((el) => {
    el.addEventListener('click', () => {
      trackVisitorEvent('click_email', SITE_CONFIG.generalEmail);
      trackConversionEvent('Contact', { content_name: 'Footer_Email_Inquiry' });
      showNordicToast(`Opening email to ${SITE_CONFIG.generalEmail}...`);
    });
  });

  // Bottom Dark Capsule Quick B2B Selector -> Pre-filled 4-Step Quote Drawer
  document.getElementById('capsule-quote-btn')?.addEventListener('click', () => {
    const roleSel = document.getElementById('capsule-role')?.value;
    const mktSel = document.getElementById('capsule-market')?.value || '';
    const [market, volume] = mktSel.includes('|') ? mktSel.split('|') : [mktSel, ''];
    openQuoteDrawer({
      role: roleSel,
      market: market || '',
      volume: volume || '3–9 Units (Commercial Batch)',
    });
  });

  // URL Deep-Link Router for WhatsApp Business Product Catalog (#pod=ks-l, #walls, #quote, etc.)
  const routeFromHash = () => {
    const raw = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (!raw) return;

    if (raw.startsWith('pod=')) {
      const targetId = raw.slice(4);
      const pod = activeProducts.find((p) => p.id === targetId || p.code.toLowerCase() === targetId);
      if (pod) openProductDetailDrawer(pod);
      return;
    }

    const directPod = activeProducts.find((p) => p.id === raw || p.code.toLowerCase() === raw);
    if (directPod) {
      openProductDetailDrawer(directPod);
      return;
    }

    if (raw === 'walls' || raw === 'tiers') {
      openFactoryCraftDrawer();
    } else if (raw === 'quote') {
      openQuoteDrawer();
    } else if (raw.startsWith('space=')) {
      openSpacesDrawer(raw.slice(6));
    } else if (raw.startsWith('factory=')) {
      openFactoryEnvironmentDrawer(Number(raw.slice(8)) || 0);
    }
  };

  routeFromHash();
  window.addEventListener('hashchange', routeFromHash);

  // Cloud Live Hydration from Supabase (Zero-flicker progressive enhancement + static fallback)
  (async () => {
    try {
      const [cloudProducts, cloudSettingsRows] = await Promise.all([
        sbSelect(
          'products',
          'select=*&series_id=eq.kalmspace&status=eq.published&order=sort_order.asc',
          { auth: false }
        ).catch(() => null),
        sbSelect('site_settings', 'select=*&id=eq.global', { auth: false }).catch(() => null),
      ]);

      const cfg = cloudSettingsRows?.[0];
      if (cfg) {
        if (cfg.whatsapp_number_raw) SITE_CONFIG.whatsappNumberRaw = cfg.whatsapp_number_raw;
        if (cfg.whatsapp_display) SITE_CONFIG.whatsappDisplay = cfg.whatsapp_display;
        if (cfg.general_email) SITE_CONFIG.generalEmail = cfg.general_email;
        if (cfg.director_email) SITE_CONFIG.directorEmail = cfg.director_email;
        if (cfg.contact_person) SITE_CONFIG.contactPerson = cfg.contact_person;
        if (cfg.factory_base) SITE_CONFIG.factoryBase = cfg.factory_base;
        if (cfg.production_lead_time) SITE_CONFIG.productionLeadTime = cfg.production_lead_time;
        if (cfg.catalog_pdf_url) {
          SITE_CONFIG.catalogPdfUrl = cfg.catalog_pdf_url;
          document.querySelectorAll('[data-download-pdf]').forEach((a) => {
            a.setAttribute('href', cfg.catalog_pdf_url);
          });
        }
        if (cfg.meta_pixel_id && !SITE_CONFIG.metaPixelId) {
          SITE_CONFIG.metaPixelId = cfg.meta_pixel_id;
          initTrackingPixel();
        }
      }

      if (Array.isArray(cloudProducts) && cloudProducts.length > 0) {
        activeProducts = cloudProducts.map((row) =>
          mapCloudProductToStorefrontPod(mapProductFromDb(row))
        );
        setAvailableQuoteModelCodes(activeProducts.map((p) => p.code));
        syncCollectionTabCounts();
        renderPods();
        // If user landed via #pod=<new-cloud-sku> that wasn't in local static file, open it now
        if (!document.getElementById('n-drawer-backdrop')?.classList.contains('is-open')) {
          routeFromHash();
        }
      }
    } catch {
      /* Fallback silently to built-in static PRODUCTS & SITE_CONFIG */
    }
  })();
}
