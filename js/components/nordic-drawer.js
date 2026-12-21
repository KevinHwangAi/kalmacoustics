/**
 * Nordic Slide-Over Detail Drawers for:
 *  1. Individual Pod Inspection (Scene + 2 Real Factory Photos, Dimensions, MOQ, Highlights)
 *  2. Application Spaces & 6-Sector Specification Sheet
 *  3. Source Factory Craft, 4-Tier Wall Cross-Sections & ISPM-15 Forklift Crating
 */
import { SITE_CONFIG, toRootAssetUrl } from '../data/site-config.js';
import { SECTORS, WALL_TIERS } from '../data/sectors-tiers.js';
import { trackVisitorEvent } from '../data/visitor-tracker.js';
import {
  openDrawerShell,
  openQuoteDrawer,
} from './nordic-quote-drawer.js';
import { requestCatalogPdfDownload } from './nordic-pdf-gate.js';

const STATIC_POD_IDS = new Set(['ks-s', 'ks-m1', 'ks-m2', 'ks-l', 'ks-xl', 'ks-alu', 'ks-studio']);

const FACTORY_GALLERY = [
  {
    src: './assets/factory/01-cnc-laser.jpg?v=2',
    tag: '01 · Laser',
    title: 'CNC Fiber Laser Sheet-Metal Cutting Bay',
    desc: 'Full-bed CNC fiber laser cutting system machining galvanized steel and aluminum exterior cabin panels to sub-millimeter tolerances.',
  },
  {
    src: './assets/factory/02-cnc-bending.jpg?v=2',
    tag: '02 · Bending',
    title: 'Hydraulic CNC Press Brake Forming',
    desc: 'Experienced sheet-metal technicians form structural door frames, acoustic ventilation baffles, and corner channels on multi-axis CNC press brakes.',
  },
  {
    src: './assets/factory/03-tig-welding.jpg?v=2',
    tag: '03 · Welding',
    title: 'TIG Frame Welding & Extruded Aluminum Stock',
    desc: 'Heavy-duty base frames and rounded-corner structural arches are precision-jigged and TIG-welded alongside stocked aluminum profiles ($0 custom CAD mold fee).',
  },
  {
    src: './assets/factory/04-glazing-staging.jpg?v=2',
    tag: '04 · Glazing QC',
    title: 'Double Acoustic Glazing & Panel Staging',
    desc: 'Powder-coated acoustic wall modules and double-tempered safety glass doors undergo dimensional and surface inspection on mobile A-frame carts.',
  },
  {
    src: './assets/factory/05-pre-assembly.jpg?v=2',
    tag: '05 · Pre-Build',
    title: '100% 1:1 Pre-Assembly & Live Electrical QC',
    desc: 'Every booth (2.22m height) is fully erected and powered on in our workshop to test door magnetic seal compression, 4000K lighting, and silent airflow.',
  },
  {
    src: './assets/factory/06-export-crate.jpg?v=2',
    tag: '06 · Crating',
    title: 'Pearl-Foam Wrapping & Flat-Pack ISPM-15 Crates',
    desc: 'Panels are wrapped in thick EPE pearl foam and flat-packed into unbranded 10cm forklift-skid ISPM-15 birch plywood crates for safe global sea freight.',
  },
];

export function openProductDetailDrawer(product, startReal = false) {
  const slides = [
    { src: toRootAssetUrl(product.scenePhoto), tag: 'Scene', caption: product.sceneCaption },
    ...(product.realPhotos || []).map((rp, idx) => ({
      src: toRootAssetUrl(rp.src),
      tag: `Real 0${idx + 1}`,
      caption: rp.label,
    })),
  ];
  let idx = startReal && slides.length > 1 ? 1 : 0;
  history.replaceState(null, '', `#pod=${product.id}`);
  trackVisitorEvent('view_product', product.code);
  const hasStandalonePage = STATIC_POD_IDS.has(product.id);

  openDrawerShell({
    eyebrow: `${product.code} · ${product.capacity.toUpperCase()}`,
    html: `<div id="pd-dynamic"></div>`,
    footerHtml: `
      <button type="button" class="d-btn-dark" id="pd-quote-btn">Inquire ${product.code} Factory Quote →</button>
      <a href="${toRootAssetUrl(SITE_CONFIG.catalogPdfUrl)}" download="${SITE_CONFIG.catalogFileName}" class="d-btn-line" id="pd-pdf-btn">↓ PDF</a>
    `,
    onMount(panel) {
      const host = panel.querySelector('#pd-dynamic');
      const render = () => {
        const cur = slides[idx];
        host.innerHTML = `
          <div class="d-main-photo"><img src="${cur.src}" alt="${product.name}" /></div>
          <div style="font-family:var(--font-mono);font-size:0.74rem;color:var(--nordic-muted);margin-top:8px;">
            ${cur.caption}
          </div>
          <div class="d-thumb-row">
            ${slides
              .map(
                (s, i) => `
              <button type="button" class="d-thumb-btn ${i === idx ? 'is-active' : ''}" data-sidx="${i}">
                <img src="${s.src}" alt="${s.tag}" />
                <span class="d-thumb-tag">${s.tag}</span>
              </button>
            `
              )
              .join('')}
          </div>

          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-top:20px;flex-wrap:wrap;">
            <h3 style="font-size:1.5rem;font-weight:600;letter-spacing:-0.02em;">${product.name}</h3>
            ${
              hasStandalonePage
                ? `<a href="/pods/${product.id}/" style="font-family:var(--font-mono);font-size:0.72rem;font-weight:700;color:var(--gold-deep);text-decoration:underline;">Full Technical Page ↗</a>`
                : ''
            }
          </div>
          <p style="font-size:0.9rem;color:var(--nordic-muted);margin-top:4px;">${product.subtitle}</p>

          <div class="d-spec-cards">
            <div class="d-spec-box"><span>Exterior W × D × H</span><strong>${product.extSize}</strong></div>
            <div class="d-spec-box"><span>Interior Clear</span><strong>${product.intSize}</strong></div>
            <div class="d-spec-box"><span>Floor Footprint</span><strong>${product.footprintSqm}</strong></div>
            <div class="d-spec-box"><span>B2B Supply</span><strong>${product.moq.replace('MOQ: ', '')}</strong></div>
          </div>

          <ul class="d-list">
            ${product.highlights.map((h) => `<li>▪ ${h}</li>`).join('')}
          </ul>
        `;

        host.querySelectorAll('[data-sidx]').forEach((b) => {
          b.addEventListener('click', () => {
            idx = Number(b.dataset.sidx);
            const picked = slides[idx];
            if (idx > 0 && picked) {
              trackVisitorEvent('view_real_photo', `${product.code} · ${picked.tag}`);
            }
            render();
          });
        });
      };

      render();
      panel.querySelector('#pd-quote-btn').addEventListener('click', () => {
        const matchedTier =
          product.code === 'KS-ALU'
            ? 'Flagship · Full-Aluminum Clad (60mm+)'
            : product.code === 'KS-STUDIO'
              ? 'Tier 03 · High-Isolation Studio (60mm+)'
              : undefined;
        openQuoteDrawer({
          models: [product.code],
          ...(matchedTier ? { wallTier: matchedTier } : {}),
        });
      });
      panel.querySelector('#pd-pdf-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        requestCatalogPdfDownload({
          triggerLabel: `${product.code} 详情抽屉 · ↓ PDF`,
          preferredModels: [product.code],
        });
      });
    },
  });
}

export function openSpacesDrawer(initialSectorId = 'office') {
  let activeId = initialSectorId;
  history.replaceState(null, '', `#space=${activeId}`);
  trackVisitorEvent('view_space', activeId);

  openDrawerShell({
    eyebrow: '6 COMMERCIAL & INSTITUTIONAL ENVIRONMENTS',
    html: `<div id="sp-dynamic"></div>`,
    footerHtml: `<button type="button" class="d-btn-dark" id="sp-quote-btn">Configure Quote for This Space →</button>`,
    onMount(panel) {
      const host = panel.querySelector('#sp-dynamic');
      const render = () => {
        const sec = SECTORS.find((s) => s.id === activeId) || SECTORS[0];
        host.innerHTML = `
          <div class="d-chip-row" style="margin-bottom:18px;">
            ${SECTORS.map((s) => `<button type="button" class="d-chip ${s.id === sec.id ? 'is-selected' : ''}" data-sid="${s.id}">${s.title}</button>`).join('')}
          </div>
          <div class="d-main-photo" style="max-height:300px;"><img src="${toRootAssetUrl(sec.image)}" alt="${sec.title}" /></div>
          <div style="font-family:var(--font-mono);font-size:0.72rem;color:var(--gold-deep);margin-top:16px;">${sec.tag}</div>
          <h3 style="font-size:1.38rem;font-weight:600;margin-top:6px;line-height:1.25;">${sec.headline}</h3>
          <p style="font-size:0.9rem;color:#454b56;margin-top:10px;line-height:1.65;">${sec.summary}</p>
          <div class="d-spec-cards">
            <div class="d-spec-box"><span>Recommended Pods</span><strong>${sec.recommendedModels.join(' · ')}</strong></div>
            <div class="d-spec-box"><span>Matched Wall Core</span><strong>${sec.recommendedTier.split('(')[0]}</strong></div>
          </div>
        `;
        host.querySelectorAll('[data-sid]').forEach((b) => {
          b.addEventListener('click', () => {
            activeId = b.dataset.sid;
            trackVisitorEvent('view_space', activeId);
            render();
          });
        });
      };
      render();
      panel.querySelector('#sp-quote-btn').addEventListener('click', () => {
        const sec = SECTORS.find((s) => s.id === activeId) || SECTORS[0];
        openQuoteDrawer({ facility: sec.title, models: sec.recommendedModels });
      });
    },
  });
}

export function openFactoryEnvironmentDrawer(initialIdx = 0) {
  let idx = Math.min(Math.max(Number(initialIdx) || 0, 0), FACTORY_GALLERY.length - 1);
  history.replaceState(null, '', `#factory=${idx}`);
  trackVisitorEvent('view_factory', FACTORY_GALLERY[idx]?.tag || 'Factory');

  openDrawerShell({
    eyebrow: 'PANYU, GUANGZHOU & FOSHAN · SOURCE FACTORY ENVIRONMENT',
    html: `<div id="fe-dynamic"></div>`,
    footerHtml: `
      <button type="button" class="d-btn-dark" id="fe-quote-btn">Request Factory Quote / Video QC →</button>
      <a href="${toRootAssetUrl(SITE_CONFIG.catalogPdfUrl)}" download="${SITE_CONFIG.catalogFileName}" class="d-btn-line" id="fe-pdf">↓ PDF</a>
    `,
    onMount(panel) {
      const host = panel.querySelector('#fe-dynamic');
      const render = () => {
        const cur = FACTORY_GALLERY[idx];
        host.innerHTML = `
          <div class="d-factory-stage">
            <img src="${toRootAssetUrl(cur.src)}" alt="${cur.title}" />
          </div>
          <div style="margin-top:14px;">
            <span style="font-family:var(--font-mono);font-size:0.7rem;color:var(--gold-deep);font-weight:700;letter-spacing:0.08em;">${cur.tag.toUpperCase()}</span>
            <h3 style="font-size:1.32rem;font-weight:600;margin-top:3px;letter-spacing:-0.015em;">${cur.title}</h3>
            <p style="font-size:0.86rem;color:#454b56;margin-top:5px;line-height:1.58;">${cur.desc}</p>
          </div>
          <div class="d-factory-thumbs">
            ${FACTORY_GALLERY.map(
              (item, i) => `
              <button type="button" class="d-factory-thumb-btn ${i === idx ? 'is-active' : ''}" data-fidx="${i}">
                <img src="${toRootAssetUrl(item.src)}" alt="${item.tag}" />
                <span class="d-thumb-tag">${item.tag.split(' · ')[0]}</span>
              </button>
            `
            ).join('')}
          </div>
        `;
        host.querySelectorAll('[data-fidx]').forEach((b) => {
          b.addEventListener('click', () => {
            idx = Number(b.dataset.fidx);
            trackVisitorEvent('view_factory', FACTORY_GALLERY[idx]?.tag || 'Factory');
            render();
          });
        });
      };
      render();
      panel.querySelector('#fe-quote-btn').addEventListener('click', () => openQuoteDrawer());
      panel.querySelector('#fe-pdf').addEventListener('click', (e) => {
        e.preventDefault();
        requestCatalogPdfDownload({
          triggerLabel: '工厂环境抽屉 · ↓ PDF',
        });
      });
    },
  });
}

export function openFactoryCraftDrawer() {
  history.replaceState(null, '', '#walls');
  trackVisitorEvent('view_walls', '4-Tier Walls');

  openDrawerShell({
    eyebrow: '4-TIER ACOUSTIC WALL ENGINEERING',
    html: `
      <h3 style="font-size:1.5rem;font-weight:600;letter-spacing:-0.02em;">4 Selectable Acoustic Wall Cores</h3>
      <p style="font-size:0.88rem;color:var(--nordic-muted);margin-top:6px;">
        Click any wall core below to pre-select that specification in your B2B factory quotation.
      </p>

      <div class="d-two-col">
        ${WALL_TIERS.map(
          (t) => `
          <button type="button" class="d-tier-card" data-tier-quote="${t.quoteValue}">
            <div style="height:126px;"><img src="${toRootAssetUrl(t.image)}" alt="${t.name}" /></div>
            <div style="padding:12px;">
              <div style="font-family:var(--font-mono);font-size:0.66rem;color:var(--gold-deep);font-weight:700;">${t.code} · ${t.thickness}</div>
              <div style="font-size:0.92rem;font-weight:600;margin-top:2px;color:var(--nordic-ink);">${t.name}</div>
              <div style="font-size:0.76rem;color:var(--nordic-muted);margin-top:4px;line-height:1.4;">${t.glassSpec}</div>
              <div style="font-family:var(--font-mono);font-size:0.68rem;font-weight:700;color:var(--nordic-ink);margin-top:9px;">Select This Tier →</div>
            </div>
          </button>
        `
        ).join('')}
      </div>
    `,
    footerHtml: `
      <button type="button" class="d-btn-dark" id="fc-quote-btn">Request Custom Wall Tier Quote →</button>
      <a href="${toRootAssetUrl(SITE_CONFIG.catalogPdfUrl)}" download="${SITE_CONFIG.catalogFileName}" class="d-btn-line" id="fc-pdf">↓ PDF</a>
    `,
    onMount(panel) {
      panel.querySelectorAll('[data-tier-quote]').forEach((card) => {
        card.addEventListener('click', () => {
          const val = card.dataset.tierQuote;
          trackVisitorEvent('select_wall_tier', val);
          const isAlu = val.includes('Aluminum');
          const isStudio = val.includes('Tier 03');
          openQuoteDrawer({
            wallTier: val,
            ...(isAlu ? { models: ['KS-ALU'] } : isStudio ? { models: ['KS-STUDIO'] } : {}),
          });
        });
      });
      panel.querySelector('#fc-quote-btn').addEventListener('click', () => {
        openQuoteDrawer({ role: 'Fit-Out / Engineering Contractor' });
      });
      panel.querySelector('#fc-pdf').addEventListener('click', (e) => {
        e.preventDefault();
        requestCatalogPdfDownload({
          triggerLabel: '四级墙体抽屉 · ↓ PDF',
        });
      });
    },
  });
}
