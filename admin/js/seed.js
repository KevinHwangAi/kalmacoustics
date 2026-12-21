/**
 * 初始种子数据工厂：
 *  - 直接复用前台真实产品库（PRODUCTS）、四级墙体（WALL_TIERS）与站点配置（SITE_CONFIG）
 *  - 预置母品牌 KalmAcoustics 下的 2 个系列：KalmSpace（已上线）与 KalmDesign（草稿态）
 *  - 演示询盘记录明确标记 [演示]，方便体验完随时清空或修改
 */
import { PRODUCTS } from '../../js/data/products.js';
import { SITE_CONFIG } from '../../js/data/site-config.js';
import { WALL_TIERS } from '../../js/data/sectors-tiers.js';

export const INQUIRY_STAGES = [
  { id: 'new', label: '新线索', badge: 'adm-badge-blue', bar: 'is-blue' },
  { id: 'qualifying', label: '确认身份/市场', badge: 'adm-badge-gold', bar: 'is-gold' },
  { id: 'qualified', label: '已确认需求', badge: 'adm-badge-gold', bar: 'is-gold' },
  { id: 'quoted', label: '已报价', badge: 'adm-badge-dark', bar: '' },
  { id: 'tender', label: '项目招标跟进', badge: 'adm-badge-blue', bar: 'is-blue' },
  { id: 'won', label: '已成交', badge: 'adm-badge-green', bar: 'is-green' },
  { id: 'lost', label: '暂缓/流失', badge: 'adm-badge-gray', bar: '' },
];

export const FOLLOW_UP_TEMPLATES = [
  {
    title: '① 首问：批发/项目还是自用',
    body: 'Hi! Kevin here from KalmAcoustics factory. Happy to help — are you looking for your own space, or buying for resale / client projects?',
  },
  {
    title: '② 确认市场与大概采购量',
    body: 'Got it! Which city/country is this for, and roughly how many units (or sqm for panels) are you planning for this order?',
  },
  {
    title: '③ 确认安装场景',
    body: 'Where will you put them — corporate office, clinic, campus, studio, or a covered terrace? That helps me recommend the right wall grade.',
  },
  {
    title: '④ 发送报价与工厂核验',
    body: 'Here is our factory configuration and reference quotation based on your specs. Before shipping we do full 1:1 pre-assembly video QC in Guangzhou/Foshan. What do you think of this setup?',
  },
  {
    title: '⑤ PDF下载/半途留资：主动破冰开发',
    body: 'Hi! Kevin here from KalmAcoustics factory — saw you just checked our 2026 soundproof pod catalog. Are you reviewing specs for a client project / resale or for your own space? Happy to share real workshop videos or CAD drawings.',
  },
];

export const SPEC_PRESETS = {
  kalmspace: [
    { key: '外径尺寸', value: '1800 × 1500 × 2220 mm' },
    { key: '内径尺寸', value: '1680 × 1380 × 2000 mm' },
    { key: '占地面积', value: '2.70 m²' },
    { key: '容纳人数', value: '4 Persons' },
    { key: '墙体档位', value: 'Tier 02 · 48mm' },
  ],
  kalmdesign: [
    { key: '板材厚度', value: '9 / 12 / 24 mm' },
    { key: '标准规格', value: '2400 × 600 mm' },
    { key: '材质密度', value: '1800–2400 g/m²' },
    { key: '防火等级', value: 'B1 Grade' },
    { key: '吸音系数', value: 'NRC 0.80–0.90' },
  ],
  default: [
    { key: '规格尺寸', value: '' },
    { key: '核心材质', value: '' },
    { key: '适用场景', value: '' },
  ],
};

const DEFAULT_FACTORY_PHOTOS = [
  { src: './assets/factory/01-cnc-laser.jpg?v=2', step: '01 · FIBER LASER', title: 'CNC Fiber Laser Cutting' },
  { src: './assets/factory/02-cnc-bending.jpg?v=2', step: '02 · CNC BENDING', title: 'CNC Press Brake Forming' },
  { src: './assets/factory/03-tig-welding.jpg?v=2', step: '03 · TIG WELDING', title: 'Frame Welding & Alu Stock' },
  { src: './assets/factory/04-glazing-staging.jpg?v=2', step: '04 · GLAZING QC', title: 'Double-Glass & Panel QC' },
  { src: './assets/factory/05-pre-assembly.jpg?v=2', step: '05 · PRE-ASSEMBLY', title: '100% 1:1 Pre-Assembly QC' },
  { src: './assets/factory/06-export-crate.jpg?v=2', step: '06 · SEA CRATING', title: 'Flat-Pack Forklift Crates' },
];

export function buildSeedState() {
  const series = [
    {
      id: 'kalmspace',
      slug: 'kalmspace',
      name: 'KalmSpace',
      categoryLabel: '商业模块化静音舱',
      tagline: 'Modular Commercial Soundproof Pods & Meeting Booths (1–6P)',
      coverImage: './assets/products/clean/hero-flagship-atrium.jpg',
      pdfUrl: './assets/docs/KalmSpace_Product_Catalog_2026_EN.pdf',
      status: 'published',
      sortOrder: 1,
      updatedAt: '2026-12-20',
    },
    {
      id: 'kalmdesign',
      slug: 'kalmdesign',
      name: 'KalmDesign',
      categoryLabel: '隔音板 / 吸音板（待上线）',
      tagline: 'Architectural Acoustic Wall Panels, Wood Slat & Soundproof Boards',
      coverImage: '',
      pdfUrl: '',
      status: 'draft',
      sortOrder: 2,
      updatedAt: '2026-12-20',
    },
  ];

  const podProducts = PRODUCTS.map((p, index) => ({
    id: p.id,
    seriesId: 'kalmspace',
    code: p.code,
    category: p.category === 'focus' ? '单人/双人专注舱' : p.category === 'meeting' ? '多人会议舱' : '特色/旗舰舱',
    badge: p.badge,
    name: p.name,
    subtitle: p.subtitle,
    moq: p.moq,
    featured: ['ks-s', 'ks-m2', 'ks-l', 'ks-alu'].includes(p.id),
    status: 'published',
    sortOrder: index + 1,
    scenePhoto: p.scenePhoto,
    realPhotos: (p.realPhotos || []).map((rp) => ({ src: rp.src, label: rp.label })),
    highlights: [...(p.highlights || [])],
    specs: [
      { key: '外径尺寸', value: p.extSize },
      { key: '内径尺寸', value: p.intSize },
      { key: '占地面积', value: p.footprintSqm },
      { key: '容纳人数', value: p.capacity },
    ],
  }));

  const draftDesignProducts = [
    {
      id: 'kd-pet-slat',
      seriesId: 'kalmdesign',
      code: 'KD-SLAT-01',
      category: '吸音板 Acoustic Panels',
      badge: '草稿示例 · 待替换实拍',
      name: '木格栅 PET 吸音墙板（草稿示例）',
      subtitle: 'Acoustic Wood Slat Panel with High-Density PET Felt Backing',
      moq: 'MOQ: 待填（例：100 sqm / 混柜）',
      featured: false,
      status: 'draft',
      sortOrder: 1,
      scenePhoto: '',
      realPhotos: [],
      highlights: [
        '待补充工厂实拍与实际检测报告参数',
        '支持与 KalmSpace 静音舱整柜拼单出口',
      ],
      specs: [
        { key: '标准规格', value: '待确认（如 2400 × 600 × 21 mm）' },
        { key: '基材组成', value: 'MDF/木皮格栅 + PET 聚酯纤维吸音底板' },
        { key: '防火等级', value: '待检测文件确认' },
        { key: '吸音系数', value: '待检测文件确认' },
      ],
    },
    {
      id: 'kd-sound-barrier',
      seriesId: 'kalmdesign',
      code: 'KD-BARRIER-01',
      category: '隔音板 Soundproof Boards',
      badge: '草稿示例 · 待替换实拍',
      name: '多层阻尼复合隔音板（草稿示例）',
      subtitle: 'High-Density Damped Sound Insulation Board for Walls & Ceilings',
      moq: 'MOQ: 待填（例：150 sqm / 工程批量）',
      featured: false,
      status: 'draft',
      sortOrder: 2,
      scenePhoto: '',
      realPhotos: [],
      highlights: [
        '待补充板厚选项与工厂实拍图',
        '适合写字楼隔断、影院及诊所墙体隔音工程',
      ],
      specs: [
        { key: '板材厚度', value: '待确认' },
        { key: '面密度', value: '待确认' },
        { key: '安装方式', value: '龙骨基层 / 模块化拼接' },
      ],
    },
  ];

  // 接入 Supabase 真数据库后不再预置任何假询盘
  const inquiries = [];

  const settings = {
    parentBrand: 'KalmAcoustics',
    domain: 'kalmacoustics.com',
    whatsappNumberRaw: SITE_CONFIG.whatsappNumberRaw,
    whatsappDisplay: SITE_CONFIG.whatsappDisplay,
    generalEmail: SITE_CONFIG.generalEmail,
    directorEmail: SITE_CONFIG.directorEmail,
    contactPerson: SITE_CONFIG.contactPerson,
    factoryBase: SITE_CONFIG.factoryBase,
    productionLeadTime: SITE_CONFIG.productionLeadTime,
    catalogPdfUrl: SITE_CONFIG.catalogPdfUrl,
    metaPixelId: SITE_CONFIG.metaPixelId || '',
    googleTagId: SITE_CONFIG.googleTagId || '',
    googleAdsSendTo: SITE_CONFIG.googleAdsSendTo || '',
    factoryPhotos: DEFAULT_FACTORY_PHOTOS,
    wallTiersSummary: WALL_TIERS.map((t) => ({
      code: t.code,
      name: t.name,
      thickness: t.thickness,
      shortChip: t.shortChip,
    })),
  };

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    series,
    products: [...podProducts, ...draftDesignProducts],
    inquiries,
    settings,
  };
}
