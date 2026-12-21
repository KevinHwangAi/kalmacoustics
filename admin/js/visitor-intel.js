/**
 * KalmAcoustics 后台访客行为智能聚合、SKU 热度漏斗统计 & 公网 IP 机构反查挖客引擎
 * 纯数据逻辑与 API 层，与视图 DOM 解耦（遵循模块化可维护原则）
 */
import { extractModelCodesFromText } from '../../js/data/visitor-tracker.js';

export const EVENT_META = {
  page_view: { label: '进站访问', badge: 'adm-badge-blue' },
  view_product: { label: '查看商品', badge: 'adm-badge-gold' },
  view_real_photo: { label: '切看实拍图', badge: 'adm-badge-gold' },
  explore_all_pods: { label: '展开全系7款', badge: 'adm-badge-blue' },
  select_wall_tier: { label: '点选墙体规格', badge: 'adm-badge-gold' },
  view_walls: { label: '查看四级墙体', badge: 'adm-badge-gray' },
  view_factory: { label: '查看源头工厂', badge: 'adm-badge-gray' },
  view_space: { label: '查看应用场景', badge: 'adm-badge-gray' },
  read_faq: { label: '展开B2B问答', badge: 'adm-badge-blue' },
  deep_read: { label: '深度停留阅读', badge: 'adm-badge-gray' },
  open_pdf_gate: { label: '点击下载PDF', badge: 'adm-badge-gold' },
  unlock_pdf: { label: '留资解锁PDF', badge: 'adm-badge-green' },
  download_pdf: { label: '下载2026画册', badge: 'adm-badge-dark' },
  open_quote: { label: '打开4步询盘', badge: 'adm-badge-gold' },
  draft_contact: { label: '半途留资挽回', badge: 'adm-badge-green' },
  copy_contact: { label: '复制邮箱/简报', badge: 'adm-badge-gold' },
  submit_quote: { label: '提交B2B询盘', badge: 'adm-badge-green' },
  click_email: { label: '点击邮箱发信', badge: 'adm-badge-green' },
  admin_login: { label: '登录管理后台', badge: 'adm-badge-red' },
};

export function formatLocalDateTime(iso) {
  if (!iso) return { day: '', text: '—', ts: 0 };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '', text: String(iso).slice(0, 19), ts: 0 };
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return {
    day: `${y}-${m}-${day}`,
    text: `${m}-${day} ${hh}:${mm}:${ss}`,
    ts: d.getTime(),
  };
}

function visitorGroupKey(log) {
  if (log.visitorId) return `vid:${log.visitorId}`;
  if (log.ipAddress) return `ip:${log.ipAddress}`;
  return `row:${log.id}`;
}

/**
 * 基于 visitor_logs + inquiries 计算：
 *  1. 商品点击与实拍查验排行（productRanking）
 *  2. 6 步 B2B 站内转化漏斗（funnelSteps）
 *  3. 按独立访客聚合的客户画像与完整时间线（profiles）
 */
export function computeBehaviorAnalytics(logs = [], inquiries = []) {
  // 1. 商品热度统计（支持统计点击查看次数 + 切看实拍次数 + 询盘提及次数）
  const skuStats = new Map();
  const ensureSku = (code) => {
    if (!skuStats.has(code)) {
      skuStats.set(code, { code, views: 0, realViews: 0, quoteHits: 0, visitors: new Set() });
    }
    return skuStats.get(code);
  };

  logs.forEach((v) => {
    const vKey = visitorGroupKey(v);
    let codes = extractModelCodesFromText(v.targetCode);
    if (!codes.length && v.pagePath) {
      const pathMatch = v.pagePath.match(/\/pods\/(ks-[a-z0-9-]+)|#pod=(ks-[a-z0-9-]+)/i);
      if (pathMatch) {
        codes = [(pathMatch[1] || pathMatch[2]).toUpperCase()];
      }
    }
    codes.forEach((c) => {
      if (c === 'CUSTOM-CAD') return;
      const item = ensureSku(c);
      item.visitors.add(vKey);
      if (v.eventType === 'view_product') item.views += 1;
      else if (v.eventType === 'view_real_photo') item.realViews += 1;
      else if (['open_quote', 'submit_quote', 'draft_contact', 'select_wall_tier'].includes(v.eventType)) {
        item.quoteHits += 1;
      }
    });
  });

  const productRanking = Array.from(skuStats.values())
    .map((x) => ({
      ...x,
      uniqueVisitors: x.visitors.size,
      totalScore: x.views + x.realViews * 1.5 + x.quoteHits * 2,
      totalTouches: x.views + x.realViews + x.quoteHits,
    }))
    .filter((x) => x.totalTouches > 0)
    .sort((a, b) => b.totalTouches - a.totalTouches || b.uniqueVisitors - a.uniqueVisitors);

  // 2. 按独立访客聚合完整画像
  const profileMap = new Map();
  // 按时间正序遍历以组装真实时间轴
  const chronological = [...logs].sort(
    (a, b) => formatLocalDateTime(a.createdAtIso).ts - formatLocalDateTime(b.createdAtIso).ts
  );

  chronological.forEach((v) => {
    const key = visitorGroupKey(v);
    if (!profileMap.has(key)) {
      profileMap.set(key, {
        key,
        visitorId: v.visitorId || '',
        ipAddress: v.ipAddress || '未知 IP',
        country: v.country || '',
        city: v.city || '',
        deviceType: v.deviceType || '',
        sourceLabel: v.sourceLabel || '直接访问',
        referrerUrl: v.referrerUrl || '',
        isAdminDevice: Boolean(v.isAdminDevice || v.eventType === 'admin_login'),
        firstSeenIso: v.createdAtIso,
        lastSeenIso: v.createdAtIso,
        events: [],
        modelsSet: new Set(),
        faqs: [],
        sawRealPhoto: false,
        sawFactory: false,
        sawWalls: false,
        sawSpaces: false,
        exploredAllPods: false,
        sawWallsOrFactory: false,
        isDeepRead: false,
        maxDwellSec: 0,
        clickedPdfGate: false,
        downloadedPdf: false,
        unlockedPdf: false,
        openedQuote: false,
        copiedContact: false,
        draftSaved: false,
        submittedQuote: false,
      });
    }

    const p = profileMap.get(key);
    p.lastSeenIso = v.createdAtIso || p.lastSeenIso;
    if (v.ipAddress && (!p.ipAddress || p.ipAddress === '未知 IP')) p.ipAddress = v.ipAddress;
    if (v.country && (!p.country || p.country === '未识别地区')) p.country = v.country;
    if (v.city && !p.city) p.city = v.city;
    if (v.referrerUrl && !p.referrerUrl) p.referrerUrl = v.referrerUrl;
    if (v.sourceLabel && /直接/.test(p.sourceLabel) && !/直接/.test(v.sourceLabel)) {
      p.sourceLabel = v.sourceLabel;
    }
    if (v.isAdminDevice || v.eventType === 'admin_login') p.isAdminDevice = true;

    p.events.push(v);

    const codes = extractModelCodesFromText(`${v.targetCode} ${v.pagePath}`);
    codes.forEach((c) => p.modelsSet.add(c));

    if (v.eventType === 'view_real_photo') p.sawRealPhoto = true;
    if (v.eventType === 'view_factory') p.sawFactory = true;
    if (v.eventType === 'view_walls' || v.eventType === 'select_wall_tier') p.sawWalls = true;
    if (v.eventType === 'view_space') p.sawSpaces = true;
    if (v.eventType === 'explore_all_pods') p.exploredAllPods = true;
    if (['view_walls', 'select_wall_tier', 'view_factory', 'view_space'].includes(v.eventType)) {
      p.sawWallsOrFactory = true;
    }
    if (v.eventType === 'read_faq' && v.targetCode && !p.faqs.includes(v.targetCode)) {
      p.faqs.push(v.targetCode);
    }
    if (v.eventType === 'deep_read') {
      p.isDeepRead = true;
      if (/90/.test(v.targetCode)) p.maxDwellSec = Math.max(p.maxDwellSec, 90);
      else if (/30/.test(v.targetCode)) p.maxDwellSec = Math.max(p.maxDwellSec, 30);
    }
    if (v.eventType === 'open_pdf_gate') p.clickedPdfGate = true;
    if (v.eventType === 'unlock_pdf') {
      p.unlockedPdf = true;
      p.downloadedPdf = true;
    }
    if (v.eventType === 'download_pdf') p.downloadedPdf = true;
    if (v.eventType === 'open_quote') p.openedQuote = true;
    if (v.eventType === 'copy_contact') p.copiedContact = true;
    if (v.eventType === 'draft_contact') p.draftSaved = true;
    if (['submit_quote', 'click_email'].includes(v.eventType)) p.submittedQuote = true;
  });

  // 关联 CRM 询盘库（通过会话 ID V-XXXXXX 自动匹配该访客留下的真实手机号或邮箱）
  const profiles = Array.from(profileMap.values()).map((p) => {
    const models = Array.from(p.modelsSet);
    const matchedInquiries = p.visitorId
      ? inquiries.filter(
          (inq) =>
            (inq.notes && inq.notes.includes(p.visitorId)) ||
            (inq.briefMessage && inq.briefMessage.includes(p.visitorId))
        )
      : [];

    const capturedPhone = matchedInquiries.find((i) => i.phone)?.phone || '';
    const capturedEmail = matchedInquiries.find((i) => i.email)?.email || '';
    const hasCapturedLead =
      Boolean(capturedPhone || capturedEmail) ||
      p.unlockedPdf ||
      p.draftSaved ||
      p.submittedQuote;

    // 意向评级与打分
    let score = 10;
    if (models.length > 0) score += 20 + Math.min(20, (models.length - 1) * 10);
    if (p.sawRealPhoto) score += 18;
    if (p.sawWallsOrFactory) score += 12;
    if (p.faqs.length > 0) score += 12;
    if (p.isDeepRead) score += p.maxDwellSec >= 90 ? 18 : 10;
    if (p.downloadedPdf || p.clickedPdfGate) score += 20;
    if (p.openedQuote || p.copiedContact) score += 25;
    if (hasCapturedLead) score += 50;

    const firstTs = formatLocalDateTime(p.firstSeenIso).ts;
    const lastTs = formatLocalDateTime(p.lastSeenIso).ts;
    const spanSec = Math.max(p.maxDwellSec, firstTs && lastTs ? Math.round((lastTs - firstTs) / 1000) : 0);
    const onlyPageViews = p.events.every((e) => e.eventType === 'page_view');

    let intentLevel = { id: 'cold', label: '浅层浏览', badge: 'adm-badge-gray' };
    if (hasCapturedLead) {
      intentLevel = { id: 'captured', label: '已留资·可直联', badge: 'adm-badge-green' };
    } else if (score >= 55 || p.openedQuote || p.copiedContact || p.clickedPdfGate) {
      intentLevel = { id: 'hot', label: '高意向买家', badge: 'adm-badge-gold' };
    } else if (
      score >= 22 ||
      models.length > 0 ||
      p.sawWallsOrFactory ||
      p.exploredAllPods ||
      p.faqs.length > 0 ||
      p.isDeepRead
    ) {
      intentLevel = { id: 'warm', label: '对比考察中', badge: 'adm-badge-blue' };
    } else if (onlyPageViews && spanSec < 5) {
      intentLevel = { id: 'bounce', label: '首屏秒退', badge: 'adm-badge-gray' };
    }

    return {
      ...p,
      models,
      matchedInquiries,
      capturedPhone,
      capturedEmail,
      hasCapturedLead,
      score,
      intentLevel,
      spanSec,
      lastSeenTs: lastTs,
    };
  });

  profiles.sort((a, b) => b.lastSeenTs - a.lastSeenTs);

  // 3. 6 阶 B2B 行为转化漏斗（按当前传入集的独立访客统计）
  const totalVisitors = profiles.length;
  const viewedSkuVisitors = profiles.filter((p) => p.models.length > 0).length;
  const deepInspectVisitors = profiles.filter(
    (p) => p.sawRealPhoto || p.sawWallsOrFactory || p.faqs.length > 0 || p.isDeepRead
  ).length;
  const pdfIntentVisitors = profiles.filter(
    (p) => p.clickedPdfGate || p.downloadedPdf || p.unlockedPdf
  ).length;
  const quoteIntentVisitors = profiles.filter(
    (p) => p.openedQuote || p.copiedContact || p.draftSaved || p.submittedQuote
  ).length;
  const capturedVisitors = profiles.filter((p) => p.hasCapturedLead).length;

  const funnelSteps = [
    { label: '① 进站独立访客', count: totalVisitors, bar: 'is-blue' },
    { label: '② 点击查看商品', count: viewedSkuVisitors, bar: 'is-blue' },
    { label: '③ 看实拍/墙体/深读', count: deepInspectVisitors, bar: 'is-gold' },
    { label: '④ 点击/下载 PDF 画册', count: pdfIntentVisitors, bar: 'is-gold' },
    { label: '⑤ 打开 4 步询盘框', count: quoteIntentVisitors, bar: 'is-gold' },
    { label: '⑥ 成功获取联系方式', count: capturedVisitors, bar: 'is-green' },
  ];

  return {
    productRanking,
    funnelSteps,
    profiles,
  };
}

/* ==================== 公网 IP 机构反查 & 外贸挖客客户端 ==================== */

const ipIntelCache = new Map();

const PURE_ISP_CLIENT_RE =
  /telecom|communications|telecommunications|etisalat|emirates integrated|\bdu\b|saudi telecom|\bstc\b|mobily|zain|ooredoo|vodafone|orange|t-mobile|verizon|at&t|comcast|charter|spectrum|british telecom|deutsche telekom|telefonica|singtel|starhub|telstra|optus|chinanet|china mobile|china unicom|broadband|cellular|wireless|cable|\bisp\b/i;

const CLOUD_SCANNER_CLIENT_RE =
  /amazon|aws|cloudflare|google llc|google cloud|microsoft corporation|azure|digitalocean|linode|akamai|ovh|hetzner|choopa|vultr|datacamp|m247|leaseweb|alibaba|aliyun|tencent|huawei cloud|logicweb|palo alto networks|censys|shodan|rapid7|code200|oxylabs|bright data|luminati|contabo|hostinger|ionos|kamatera|rackspace|oracle cloud|scaleway|upcloud|fastly|cogent|hurricane electric|zscaler/i;

const HIGH_ENTITY_CLIENT_RE =
  /university|college|hospital|clinic|medical|health|ministry|government|authority|municipality|bank|airport|airlines|aramco|sabic|adnoc|emaar|aldar|holding|trading|contracting|construction|furniture|interior|architect|engineering|design/i;

export function classifyOrgTypeClient(org = '', isp = '', domain = '') {
  const combined = `${org} ${isp} ${domain}`.trim();
  if (!combined) return 'unknown';
  if (CLOUD_SCANNER_CLIENT_RE.test(combined)) return 'scanner';
  if (HIGH_ENTITY_CLIENT_RE.test(combined)) return 'corporate';
  if (PURE_ISP_CLIENT_RE.test(combined)) return 'isp';
  if (org) return 'corporate';
  return 'isp';
}

export async function lookupIpOrganization(rawIp = '') {
  const cleanIp = String(rawIp || '')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(',')[0]
    .trim();

  if (!cleanIp) {
    return { ok: false, ip: '', org: '未知 IP', networkType: 'unknown' };
  }
  if (ipIntelCache.has(cleanIp)) {
    return ipIntelCache.get(cleanIp);
  }

  // 1. 优先请求同源 /api/ip-intel
  try {
    const res = await fetch(`/api/ip-intel?ip=${encodeURIComponent(cleanIp)}`);
    const data = await res.json().catch(() => null);
    if (data && data.ok) {
      if (!data.isLocal && data.networkType !== 'local') {
        data.networkType = classifyOrgTypeClient(data.org, data.isp, data.domain);
      }
      ipIntelCache.set(cleanIp, data);
      return data;
    }
  } catch {
    /* fallback below */
  }

  // 2. 浏览器直连 ipwho.is 兜底（兼容本地开发沙盒无服务端出网权限）
  try {
    const r2 = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`);
    const d2 = await r2.json().catch(() => null);
    if (d2 && d2.success !== false) {
      const org = String(d2.connection?.org || '').trim();
      const isp = String(d2.connection?.isp || '').trim();
      const domain = String(d2.connection?.domain || '').trim();
      const networkType = classifyOrgTypeClient(org, isp, domain);

      const out = {
        ok: true,
        ip: cleanIp,
        org: org || isp || '未公开注册机构',
        isp: isp || org || '',
        asn: d2.connection?.asn ? `AS${d2.connection.asn}` : '',
        domain,
        country: d2.country || '',
        city: d2.city || '',
        networkType,
      };
      ipIntelCache.set(cleanIp, out);
      return out;
    }
  } catch {
    /* ignore */
  }

  return {
    ok: false,
    ip: cleanIp,
    org: '暂无法解析该 IP 注册机构',
    isp: '',
    asn: '',
    domain: '',
    networkType: 'unknown',
  };
}

/**
 * 生成 LinkedIn 与 Google 外贸主动挖采购/联系方式链接
 */
export function buildB2BProspectingLinks({ org = '', domain = '', country = '', city = '', networkType = 'isp' }) {
  const cleanCountry = String(country || '').replace(/\(.*?\)/g, '').trim();
  const loc = [city, cleanCountry].filter((x) => x && !/Local|本地|未识别/i.test(x)).join(' ');

  // 若识别出具体企业/机构专线，直接定向搜该公司采购决策人
  if (networkType === 'corporate' && org && !/本地|未公开|Loopback/i.test(org)) {
    const cleanOrg = org.replace(/\b(ASN|AS\d+)\b/gi, '').trim();
    return {
      isDirectCompany: true,
      targetName: cleanOrg,
      linkedinUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
        `${cleanOrg} procurement OR purchasing OR facilities OR interior`
      )}`,
      googleContactUrl: `https://www.google.com/search?q=${encodeURIComponent(
        `"${cleanOrg}" ${domain || cleanCountry} (email OR whatsapp OR procurement OR contact)`
      )}`,
      domainUrl: domain ? `https://${domain.replace(/^https?:\/\//, '')}` : '',
    };
  }

  // 若访客使用普通电信宽带/手机流量，按该访客所在城市一键挖掘当地办公家具经销商与装修总包商
  const regionKw = loc || 'Middle East UAE Saudi';
  return {
    isDirectCompany: false,
    targetName: loc ? `${loc} 当地办公家具/工程商` : '目标市场家具/装修总包商',
    linkedinUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
      `${regionKw} "office furniture" OR "fit out" OR "acoustic" procurement`
    )}`,
    googleContactUrl: `https://www.google.com/search?q=${encodeURIComponent(
      `${regionKw} ("office furniture dealer" OR "interior fit-out") (whatsapp OR email)`
    )}`,
    domainUrl: '',
  };
}
