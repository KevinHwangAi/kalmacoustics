#!/usr/bin/env node
/**
 * KalmAcoustics Static SEO & Google Ads Landing Page + Sitemap Builder
 * Single-source-of-truth generator reading PRODUCTS, WALL_TIERS & SITE_CONFIG.
 * Outputs:
 *   - /pods/<id>/index.html (7 crawlable B2B product pages)
 *   - /sitemap.xml
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PRODUCTS } from '../js/data/products.js';
import { WALL_TIERS } from '../js/data/sectors-tiers.js';
import { SITE_CONFIG, toRootAssetUrl } from '../js/data/site-config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, '..');
const DOMAIN_ORIGIN = 'https://kalmacoustics.com';
const TODAY_ISO = '2026-12-20';

const SEO_PROFILES = {
  'ks-s': {
    h1: 'KS-S 1-Person Soundproof Office Phone Booth',
    title: 'KS-S 1-Person Soundproof Phone Booth | Commercial Call Pod Factory — KalmAcoustics',
    metaDesc:
      'KS-S 1-person commercial soundproof office phone booth (1000×1000×2220mm, 1.0 m²). Pre-wired 110–240V, oak desk, ergonomic stool & silent fresh air. Wholesale & OEM export from Guangzhou & Foshan.',
    defaultTier: 'Tier 02 · Executive Standard (48mm)',
    assemblyTime: '1.0 – 1.5 Hours (2 Technicians · Zero Drywall)',
  },
  'ks-m1': {
    h1: 'KS-M1 Workstation & Telehealth Soundproof Pod',
    title: 'KS-M1 1–2 Person Workstation & Telehealth Soundproof Pod — KalmAcoustics Factory',
    metaDesc:
      'KS-M1 spacious 1–2 person ergonomic workstation & telehealth acoustic pod (1280×1200×2220mm, 1.54 m²). Fits full-size task chair & dual monitors. Factory direct B2B supply & white-label OEM.',
    defaultTier: 'Tier 02 · Executive Standard (48mm)',
    assemblyTime: '1.5 Hours (2 Technicians · Zero Drywall)',
  },
  'ks-m2': {
    h1: 'KS-M2 2-Person Acoustic Consultation & Advisory Pod',
    title: 'KS-M2 2-Person Soundproof Consultation Booth | Turnkey Advisory Pod — KalmAcoustics',
    metaDesc:
      'KS-M2 2-person soundproof consultation & HR/banking advisory pod (1500×1280×2220mm, 1.92 m²). Turnkey facing booth sofas + center oak table, double acoustic glass & white-label B2B crating.',
    defaultTier: 'Tier 02 · Executive Standard (48mm)',
    assemblyTime: '1.5 – 2.0 Hours (2 Technicians · Zero Drywall)',
  },
  'ks-l': {
    h1: 'KS-L 4-Person Soundproof Acoustic Meeting Pod',
    title: 'KS-L 4-Person Acoustic Meeting Pod | Modular Office Booth Factory — KalmAcoustics',
    metaDesc:
      'Flagship KS-L 4-person commercial acoustic meeting pod (1800×1500×2220mm, 2.70 m²). Installed in 2 hours with zero building permits, $0-mold custom CAD sizing & wholesale FCL pricing.',
    defaultTier: 'Tier 02 · Executive Standard (48mm)',
    assemblyTime: '2.0 Hours (2 Technicians · Zero Drywall)',
  },
  'ks-xl': {
    h1: 'KS-XL 6-Person Modular Soundproof Boardroom Pod',
    title: 'KS-XL 6-Person Soundproof Conference & Boardroom Pod — KalmAcoustics Factory',
    metaDesc:
      'KS-XL wide-span 6-person modular acoustic boardroom & video-conference pod (2000×1800×2220mm, 3.60 m²). Reinforced 55"–65" display wall, freight-elevator flat-pack crating & custom lengths.',
    defaultTier: 'Tier 02 · Executive Standard (48mm)',
    assemblyTime: '2.0 – 2.5 Hours (2–3 Technicians · Zero Drywall)',
  },
  'ks-alu': {
    h1: 'KS-ALU Full-Aluminum Clad Soundproof Atrium Pod',
    title: 'KS-ALU Full-Aluminum Soundproof Pod | Covered Atrium & High-Isolation Booth — KalmAcoustics',
    metaDesc:
      'KS-ALU anodized full-aluminum clad architectural soundproof pod (1–6 Person custom CAD). Engineered for covered semi-outdoor corporate atriums, shaded terraces & high-noise facilities.',
    defaultTier: 'Flagship · Full-Aluminum Clad (60mm+)',
    assemblyTime: '2.0 Hours (100% Pre-Assembled & Tested Before Crating)',
  },
  'ks-studio': {
    h1: 'KS-STUDIO Livestream, Podcast & Recording Isolation Booth',
    title: 'KS-STUDIO Soundproof Livestream & Podcast Recording Booth — KalmAcoustics Factory',
    metaDesc:
      'KS-STUDIO Level-3 damped soundproof recording, podcast & livestream studio booth (60mm+ wall core, double hollow glass, zero slap-echo fluted felt, flicker-free 4000K CRI LED & silent dual airflow).',
    defaultTier: 'Tier 03 · High-Isolation Studio (60mm+)',
    assemblyTime: '1.5 – 2.0 Hours (Relocatable Zero-Leasehold-Loss Studio)',
  },
};

function esc(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildProductJsonLd(pod, profile, canonicalUrl) {
  const images = [
    `${DOMAIN_ORIGIN}${toRootAssetUrl(pod.scenePhoto)}`,
    ...(pod.realPhotos || []).map((rp) => `${DOMAIN_ORIGIN}${toRootAssetUrl(rp.src)}`),
  ];

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'KalmAcoustics Home',
            item: `${DOMAIN_ORIGIN}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'KalmSpace Soundproof Pods',
            item: `${DOMAIN_ORIGIN}/#collection`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: `${pod.code} ${pod.name}`,
            item: canonicalUrl,
          },
        ],
      },
      {
        '@type': 'Product',
        '@id': `${canonicalUrl}#product`,
        sku: pod.code,
        mpn: `KALM-${pod.code}`,
        name: `${ profile.h1 } (KalmSpace ${pod.code})`,
        description: `${pod.subtitle}. Exterior: ${pod.extSize}, Interior: ${pod.intSize}, Footprint: ${pod.footprintSqm}, Capacity: ${pod.capacity}. ${pod.highlights.join('. ')}. Manufactured in Guangzhou & Foshan by KalmAcoustics.`,
        image: images,
        category: 'Commercial Soundproof Office Pods & Acoustic Booths',
        brand: {
          '@type': 'Brand',
          name: 'KalmSpace',
        },
        manufacturer: {
          '@type': 'Organization',
          name: 'KalmAcoustics',
          url: `${DOMAIN_ORIGIN}/`,
          email: SITE_CONFIG.generalEmail,
          telephone: '+86-195-2120-5882',
        },
        additionalProperty: [
          { '@type': 'PropertyValue', name: 'Model Code', value: pod.code },
          { '@type': 'PropertyValue', name: 'Exterior Dimensions (W × D × H)', value: pod.extSize },
          { '@type': 'PropertyValue', name: 'Interior Clear Dimensions', value: pod.intSize },
          { '@type': 'PropertyValue', name: 'Floor Footprint', value: pod.footprintSqm },
          { '@type': 'PropertyValue', name: 'Seating Capacity', value: pod.capacity },
          { '@type': 'PropertyValue', name: 'B2B Minimum Order Quantity', value: pod.moq },
          { '@type': 'PropertyValue', name: 'Recommended Acoustic Wall Grade', value: profile.defaultTier },
          { '@type': 'PropertyValue', name: 'Production Lead Time', value: SITE_CONFIG.productionLeadTime },
        ],
      },
    ],
  };

  return JSON.stringify(schema, null, 2);
}

function renderPodHtml(pod) {
  const profile = SEO_PROFILES[pod.id];
  const canonicalUrl = `${DOMAIN_ORIGIN}/pods/${pod.id}/`;
  const sceneSrc = toRootAssetUrl(pod.scenePhoto);
  const ogImg = `${DOMAIN_ORIGIN}${sceneSrc}`;
  const pdfHref = toRootAssetUrl(SITE_CONFIG.catalogPdfUrl);

  const slides = [
    {
      src: sceneSrc,
      tag: 'Commercial Scene',
      shortTag: 'Scene',
      caption: pod.sceneCaption,
    },
    ...(pod.realPhotos || []).map((rp, i) => ({
      src: toRootAssetUrl(rp.src),
      tag: `100% Real Factory / Showroom Photo 0${i + 1}`,
      shortTag: `Real 0${i + 1}`,
      caption: rp.label,
    })),
  ];

  const otherPods = PRODUCTS.filter((p) => p.id !== pod.id);

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${esc(profile.title)}</title>
    <link rel="canonical" href="${esc(canonicalUrl)}" />
    <link rel="icon" type="image/jpeg" href="/assets/brand/kalmspace-logo-badge.jpg" />
    <meta name="description" content="${esc(profile.metaDesc)}" />
    <meta name="theme-color" content="#F6F4EF" />

    <!-- OpenGraph & Twitter Rich Preview for WhatsApp / LinkedIn / Google Ads -->
    <meta property="og:type" content="product" />
    <meta property="og:site_name" content="KalmAcoustics · KalmSpace" />
    <meta property="og:title" content="${esc(profile.title)}" />
    <meta property="og:description" content="${esc(profile.metaDesc)}" />
    <meta property="og:url" content="${esc(canonicalUrl)}" />
    <meta property="og:image" content="${esc(ogImg)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(profile.title)}" />
    <meta name="twitter:description" content="${esc(profile.metaDesc)}" />
    <meta name="twitter:image" content="${esc(ogImg)}" />

    <!-- Product + Breadcrumb Structured Data (JSON-LD) -->
    <script type="application/ld+json">
${buildProductJsonLd(pod, profile, canonicalUrl)}
    </script>

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,600;1,700&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="/css/variables.css" />
    <link rel="stylesheet" href="/css/nordic-gallery.css" />
    <link rel="stylesheet" href="/css/nordic-drawer.css" />
    <link rel="stylesheet" href="/css/nordic-pod-page.css" />
  </head>
  <body
    id="top"
    data-pod-id="${esc(pod.id)}"
    data-pod-code="${esc(pod.code)}"
    data-default-tier="${esc(profile.defaultTier)}"
  >
    <!-- Sticky Nordic Gallery Header -->
    <header class="n-header" id="n-header">
      <div class="n-wrap n-header-inner">
        <a href="/" class="n-logo" aria-label="KalmSpace by KalmAcoustics Home">
          <img
            src="/assets/brand/kalmspace-logo-badge.jpg"
            alt="KalmSpace by KalmAcoustics Logo"
            class="n-logo-img"
          />
          <span class="n-logo-text">
            <span>KALMSPACE</span>
            <small class="n-logo-sub">by KalmAcoustics</small>
          </span>
        </a>

        <nav class="n-nav" aria-label="Primary">
          <a href="/#collection">All 7 Pods</a>
          <a href="#specs">Technical Specs</a>
          <a href="#wall-grades">4-Tier Walls</a>
          <button type="button" data-open-factory-env>Factory</button>
          <a
            href="${esc(pdfHref)}"
            download="${esc(SITE_CONFIG.catalogFileName)}"
            data-download-pdf
          >
            2026 Catalog
          </a>
        </nav>

        <div class="n-header-actions">
          <button type="button" class="n-cta-pill" data-open-quote>Quote ${esc(pod.code)} →</button>
          <button
            type="button"
            class="n-menu-btn"
            id="n-menu-btn"
            aria-label="Open navigation menu"
            aria-expanded="false"
          >
            <span></span>
            <span></span>
          </button>
        </div>
      </div>

      <!-- Mobile Navigation Sheet -->
      <div class="n-mobile-menu" id="n-mobile-menu" aria-hidden="true">
        <div class="n-mobile-menu-inner">
          <a href="/#collection" data-mobile-link>← All 7 KalmSpace Pods <span>Collection</span></a>
          <a href="#specs" data-mobile-link>${esc(pod.code)} Technical Specs <span>Dimensions</span></a>
          <a href="#wall-grades" data-mobile-link>4-Tier Acoustic Walls <span>25–60mm+ &amp; Alu</span></a>
          <button type="button" data-open-factory-env data-mobile-link>
            Factory Environment <span>Guangzhou &amp; Foshan</span>
          </button>
          <a
            href="${esc(pdfHref)}"
            download="${esc(SITE_CONFIG.catalogFileName)}"
            data-download-pdf
            data-mobile-link
          >
            ↓ 2026 Product Catalog <span>PDF · EN</span>
          </a>
          <div class="n-mobile-contacts">
            <button type="button" data-open-quote data-mobile-link>
              WhatsApp: ${esc(SITE_CONFIG.whatsappDisplay)}
            </button>
            <a
              href="mailto:${esc(SITE_CONFIG.directorEmail)}?cc=${esc(SITE_CONFIG.generalEmail)}&amp;subject=${encodeURIComponent(`KalmSpace ${pod.code} B2B Factory Inquiry`)}"
            >
              ${esc(SITE_CONFIG.generalEmail)}
            </a>
          </div>
        </div>
      </div>
    </header>

    <!-- Breadcrumb Navigation -->
    <div class="n-wrap p-breadcrumb-bar">
      <nav class="p-breadcrumb" aria-label="Breadcrumb">
        <a href="/">KalmAcoustics</a>
        <span>/</span>
        <a href="/#collection">KalmSpace Pods</a>
        <span>/</span>
        <strong>${esc(pod.code)} · ${esc(pod.name)}</strong>
      </nav>
    </div>

    <!-- Main 2-Column Product Hero (Scene + Real Showroom Photos & Instant Factory Quote) -->
    <main>
      <section class="p-hero">
        <div class="n-wrap p-hero-grid">
          <!-- Left: Interactive Scene + Real Factory/Showroom Photo Stage -->
          <div class="p-gallery-card">
            <div class="p-stage">
              <img
                id="p-stage-img"
                src="${esc(slides[0].src)}"
                alt="${esc(`${pod.code} ${pod.name} — ${slides[0].caption}`)}"
              />
              <span class="p-stage-badge" id="p-stage-badge">${esc(slides[0].tag.toUpperCase())}</span>
            </div>
            <div class="p-stage-cap" id="p-stage-cap">${esc(slides[0].caption)}</div>

            <div class="p-thumbs" role="group" aria-label="Switch between commercial scene and real showroom photos">
              ${slides
                .map(
                  (s, idx) => `
              <button
                type="button"
                class="p-thumb-btn ${idx === 0 ? 'is-active' : ''}"
                data-pod-thumb
                data-src="${esc(s.src)}"
                data-caption="${esc(s.caption)}"
                data-tag="${esc(s.tag)}"
              >
                <img src="${esc(s.src)}" alt="${esc(`${pod.code} ${s.caption}`)}" loading="${idx === 0 ? 'eager' : 'lazy'}" />
                <span class="p-thumb-tag">${esc(s.shortTag)}</span>
              </button>`
                )
                .join('')}
            </div>
          </div>

          <!-- Right: Crawlable B2B Specifications & Direct Factory Quote CTA -->
          <div class="p-summary">
            <span class="p-eyebrow">${esc(pod.code)} · ${esc(pod.badge)}</span>
            <h1 class="p-title">${esc(profile.h1)}</h1>
            <p class="p-subtitle">${esc(pod.subtitle)}</p>

            <div class="p-key-grid">
              <div class="p-key-box">
                <span>Exterior W × D × H</span>
                <strong>${esc(pod.extSize)}</strong>
              </div>
              <div class="p-key-box">
                <span>Interior Clear</span>
                <strong>${esc(pod.intSize)}</strong>
              </div>
              <div class="p-key-box">
                <span>Floor Footprint &amp; Capacity</span>
                <strong>${esc(pod.footprintSqm)} · ${esc(pod.capacity)}</strong>
              </div>
              <div class="p-key-box">
                <span>B2B Factory Supply</span>
                <strong>${esc(pod.moq.replace(/^MOQ:\s*/i, 'MOQ '))}</strong>
              </div>
            </div>

            <ul class="p-highlights">
              ${pod.highlights.map((h) => `<li>${esc(h)}</li>`).join('\n              ')}
            </ul>

            <div class="p-cta-row">
              <button type="button" class="p-btn-wa" data-open-quote>
                Request ${esc(pod.code)} Factory Quote →
              </button>
              <a
                href="${esc(pdfHref)}"
                download="${esc(SITE_CONFIG.catalogFileName)}"
                class="p-btn-outline"
                data-download-pdf
              >
                ↓ 2026 PDF Spec Book
              </a>
            </div>

            <p class="p-trust-note">
              Source Factory: Panyu (Guangzhou) &amp; Foshan · 100% 1:1 Pre-Assembly Video QC · Neutral White-Label ISPM-15 Forklift Crates · ${esc(SITE_CONFIG.productionLeadTime)} Lead Time
            </p>

            <div class="p-sector-tags" aria-label="Recommended Commercial Environments">
              ${(pod.sectors || []).map((sec) => `<span class="p-sector-tag">${esc(sec)}</span>`).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- Full Crawlable Technical Specification Sheet -->
      <section class="n-section" id="specs">
        <div class="n-wrap">
          <div class="n-sec-head">
            <h2>${esc(pod.code)} Technical Specifications</h2>
            <span class="n-sec-sub">1:1 Custom Architectural CAD Sizing Available with $0 Mold Fee</span>
          </div>

          <div class="p-spec-card">
            <table class="p-spec-table">
              <tbody>
                <tr>
                  <th scope="row">Model Code &amp; Series</th>
                  <td><strong>${esc(pod.code)}</strong> — KalmSpace Commercial Soundproof Pod Series (by KalmAcoustics)</td>
                </tr>
                <tr>
                  <th scope="row">Exterior Dimensions (W × D × H)</th>
                  <td>${esc(pod.extSize)} (Custom architectural width, depth &amp; ceiling clearance supported)</td>
                </tr>
                <tr>
                  <th scope="row">Interior Clear Dimensions</th>
                  <td>${esc(pod.intSize)}</td>
                </tr>
                <tr>
                  <th scope="row">Floor Footprint &amp; Occupancy</th>
                  <td>${esc(pod.footprintSqm)} · Engineered for ${esc(pod.capacity)}</td>
                </tr>
                <tr>
                  <th scope="row">Selectable Acoustic Wall Grades</th>
                  <td>Tier 01 Lite (25mm) · Tier 02 Executive Standard (48mm) · Tier 03 High-Isolation Studio (60mm+ Damped) · Flagship Full-Aluminum Clad</td>
                </tr>
                <tr>
                  <th scope="row">Acoustic Door &amp; Glazing</th>
                  <td>Commercial safety tempered / laminated / double-hollow acoustic glass with automotive-grade magnetic perimeter compression seal</td>
                </tr>
                <tr>
                  <th scope="row">Silent Ventilation System</th>
                  <td>S-labyrinth low-noise fresh-air circulation system — full cabin air exchange every 2–3 minutes without sound leakage</td>
                </tr>
                <tr>
                  <th scope="row">Lighting &amp; Pre-Wired Power</th>
                  <td>4000K flicker-free high-CRI natural LED + 110V–240V universal input + destination-matched socket (UK/GCC, US, EU) + USB-A/C + CAT6 RJ45</td>
                </tr>
                <tr>
                  <th scope="row">On-Site Assembly</th>
                  <td>${esc(profile.assemblyTime)} — installs directly on carpet or tile without building permits</td>
                </tr>
                <tr>
                  <th scope="row">B2B MOQ &amp; White-Label OEM</th>
                  <td>${esc(pod.moq)} · 100% unbranded neutral export crates, custom RAL colors &amp; project tender documentation</td>
                </tr>
                <tr>
                  <th scope="row">Sea Freight Crating &amp; Lead Time</th>
                  <td>Flat-packed in EPE pearl foam + 10cm forklift-skid ISPM-15 plywood crates (fits freight elevators) · ${esc(SITE_CONFIG.productionLeadTime)} build · FOB / CIF / DDP</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 4-Tier Acoustic Wall Cores Selector -->
      <section class="n-section" id="wall-grades">
        <div class="n-wrap">
          <div class="n-sec-head">
            <h2>4 Selectable Acoustic Wall Cores</h2>
            <span class="n-sec-sub">Click any wall tier to pre-configure your ${esc(pod.code)} factory quotation</span>
          </div>

          <div class="p-tier-grid">
            ${WALL_TIERS.map((t) => {
              const isRec = t.quoteValue === profile.defaultTier;
              return `
            <button
              type="button"
              class="p-tier-card ${isRec ? 'is-recommended' : ''}"
              data-tier-select="${esc(t.quoteValue)}"
            >
              <div class="p-tier-pic">
                <img src="${esc(toRootAssetUrl(t.image))}" alt="${esc(`${t.code} ${t.name}`)}" loading="lazy" />
              </div>
              <div class="p-tier-body">
                <span class="p-tier-code">${esc(t.code)} · ${esc(t.thickness)}${isRec ? ' · RECOMMENDED' : ''}</span>
                <h3>${esc(t.name)}</h3>
                <p>${esc(t.glassSpec)}. ${esc(t.bestFor)}.</p>
                <span class="p-tier-action">Quote ${esc(pod.code)} with ${esc(t.shortChip)} →</span>
              </div>
            </button>`;
            }).join('')}
          </div>
        </div>
      </section>

      <!-- Cross-Links to Other 6 KalmSpace Commercial Pod Models -->
      <section class="n-section" id="other-models">
        <div class="n-wrap">
          <div class="n-sec-head">
            <h2>Compare Other KalmSpace Models</h2>
            <a href="/#collection" class="n-sec-sub" style="text-decoration:underline;">← Back to Full 2026 Gallery</a>
          </div>

          <div class="p-related-grid">
            ${otherPods
              .map(
                (op) => `
            <a href="/pods/${esc(op.id)}/" class="p-related-card">
              <div class="p-related-pic">
                <img src="${esc(toRootAssetUrl(op.scenePhoto))}" alt="${esc(`${op.code} ${op.name}`)}" loading="lazy" />
              </div>
              <div class="p-related-meta">
                <span>${esc(op.code)} · ${esc(op.capacity.toUpperCase())}</span>
                <h3>${esc(op.name)}</h3>
                <p>${esc(op.extSize)} · ${esc(op.footprintSqm)}</p>
              </div>
            </a>`
              )
              .join('')}
          </div>
        </div>
      </section>
    </main>

    <!-- Bottom Dark Capsule B2B Configurator & Footer -->
    <div class="n-wrap">
      <section class="n-capsule" id="quote">
        <div>
          <h3>Inquire ${esc(pod.code)} Direct from Guangzhou &amp; Foshan Factory.</h3>
          <p>$0-Mold Custom CAD · 100% White-Label Export · ${esc(SITE_CONFIG.productionLeadTime)} Build</p>
        </div>

        <div class="n-quick-pills">
          <select id="capsule-role" class="n-select-pill" aria-label="Buyer Profile">
            <option value="Distributor / Furniture Dealer">Wholesale / Dealer ▾</option>
            <option value="Fit-Out / Engineering Contractor">Fit-Out / Project Tender ▾</option>
            <option value="Organization Direct Buyer">Company / Clinic Direct ▾</option>
          </select>

          <select id="capsule-market" class="n-select-pill" aria-label="Target Market and Volume">
            <option value="">Country &amp; Qty ▾</option>
            <option value="Dubai / Abu Dhabi, UAE|3–9 Units (Commercial Batch)">UAE · 3–9 Units</option>
            <option value="Riyadh / Jeddah, Saudi Arabia|3–9 Units (Commercial Batch)">Saudi Arabia · 3–9 Units</option>
            <option value="Doha, Qatar|1–2 Units (Sample / Pilot)">Qatar · 1–2 Units</option>
            <option value="United States / Europe|3–9 Units (Commercial Batch)">USA / Europe · 3–9 Units</option>
            <option value="|10+ Units (Container Load)">10+ Container Load (FCL)</option>
          </select>

          <button type="button" class="n-gold-pill" id="capsule-quote-btn">
            Quote ${esc(pod.code)} on WhatsApp →
          </button>
        </div>
      </section>

      <footer class="n-footer">
        <span class="n-footer-brand">
          <img
            src="/assets/brand/kalmspace-logo-badge.jpg"
            alt="KalmSpace by KalmAcoustics"
            class="n-footer-logo"
          />
          <span>© 2026 KalmAcoustics · KalmSpace Soundproof Pods · Guangzhou &amp; Foshan Source Factory</span>
        </span>
        <div class="n-footer-links">
          <a href="/">Home Gallery</a>
          <button type="button" data-open-factory-env>Factory Environment</button>
          <button type="button" data-open-factory>4-Tier Wall Samples</button>
          <a
            href="${esc(pdfHref)}"
            download="${esc(SITE_CONFIG.catalogFileName)}"
            data-download-pdf
          >
            2026 PDF Catalog
          </a>
          <button type="button" data-open-quote>WhatsApp: ${esc(SITE_CONFIG.whatsappDisplay)}</button>
          <a
            href="mailto:${esc(SITE_CONFIG.generalEmail)}?cc=${esc(SITE_CONFIG.directorEmail)}&amp;subject=${encodeURIComponent(`KalmSpace ${pod.code} B2B Factory Quotation Inquiry`)}"
            data-email-link
          >
            Email: ${esc(SITE_CONFIG.generalEmail)}
          </a>
        </div>
      </footer>
    </div>

    <!-- Shared Slide-Over Drawer Host -->
    <div class="n-drawer-backdrop" id="n-drawer-backdrop" role="dialog" aria-modal="true">
      <aside class="n-drawer-panel" id="n-drawer-panel"></aside>
    </div>

    <!-- Mobile Sticky Bottom B2B Conversion Bar -->
    <div class="n-mobile-bar" id="n-mobile-bar">
      <a
        href="${esc(pdfHref)}"
        download="${esc(SITE_CONFIG.catalogFileName)}"
        class="n-mobile-pdf-btn"
        data-download-pdf
      >
        ↓ PDF
      </a>
      <button type="button" class="n-mobile-wa-btn" data-open-quote>
        Quote ${esc(pod.code)} via WhatsApp →
      </button>
    </div>

    <div class="n-toast-host" id="n-toast-host" aria-live="polite"></div>

    <script type="module" src="/js/pod-page.js"></script>
  </body>
</html>
`;
}

function buildSitemapXml() {
  const urls = [
    { loc: `${DOMAIN_ORIGIN}/`, priority: '1.0', changefreq: 'weekly' },
    ...PRODUCTS.map((p) => ({
      loc: `${DOMAIN_ORIGIN}/pods/${p.id}/`,
      priority: ['ks-s', 'ks-l', 'ks-m2', 'ks-alu'].includes(p.id) ? '0.9' : '0.85',
      changefreq: 'weekly',
    })),
  ];

  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${TODAY_ISO}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

// 1. Generate all 7 static pod pages
for (const pod of PRODUCTS) {
  if (!SEO_PROFILES[pod.id]) {
    throw new Error(`Missing SEO_PROFILES entry for pod "${pod.id}"`);
  }
  const outDir = path.join(WEB_ROOT, 'pods', pod.id);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'index.html');
  fs.writeFileSync(outFile, renderPodHtml(pod), 'utf8');
  console.log(`[SEO Builder] Generated /pods/${pod.id}/index.html`);
}

// 2. Generate sitemap.xml
const sitemapPath = path.join(WEB_ROOT, 'sitemap.xml');
fs.writeFileSync(sitemapPath, buildSitemapXml(), 'utf8');
console.log(`[SEO Builder] Generated /sitemap.xml (${PRODUCTS.length + 1} URLs)`);
