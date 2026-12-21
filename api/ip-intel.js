/**
 * Vercel Serverless Function: GET /api/ip-intel?ip=<public_ip>
 * 反查访客公网 IP 的 ASN / 注册机构（Org） / 运营商（ISP） / 绑定域名，
 * 辅助外贸 B2B 识别「企业/医院/高校/政府专线访客」并在 LinkedIn / Google 反向开发采购负责人。
 */

const PRIVATE_OR_LOCAL_IP = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|localhost|fe80:)/i;

const PURE_ISP_REGEX =
  /telecom|communications|telecommunications|etisalat|emirates integrated|\bdu\b|saudi telecom|\bstc\b|mobily|zain|ooredoo|vodafone|orange|t-mobile|verizon|at&t|comcast|charter|spectrum|british telecom|\bbt\b|deutsche telekom|telefonica|singtel|starhub|telstra|optus|chinanet|china mobile|china unicom|broadband|cellular|wireless|cable|mobile network|\bisp\b/i;

const CLOUD_SCANNER_REGEX =
  /amazon|aws|cloudflare|google llc|google cloud|microsoft corporation|azure|digitalocean|linode|akamai|ovh|hetzner|choopa|vultr|datacamp|m247|leaseweb|alibaba|aliyun|tencent|huawei cloud|logicweb|palo alto networks|censys|shodan|rapid7|code200|oxylabs|bright data|luminati|contabo|hostinger|ionos|kamatera|rackspace|oracle cloud|scaleway|upcloud|fastly|cogent|hurricane electric|zscaler/i;

const HIGH_VALUE_ENTITY_REGEX =
  /university|college|academy|school|hospital|clinic|medical|health|ministry|government|authority|municipality|council|bank|financial|airport|airlines|aramco|sabic|adnoc|emaar|aldar|holding|trading|contracting|construction|furniture|interior|architect|engineering|design|real estate|properties/i;

function classifyNetworkOrg(org = '', isp = '', domain = '') {
  const combined = `${org} ${isp} ${domain}`.trim();
  if (!combined) return 'unknown';
  if (CLOUD_SCANNER_REGEX.test(combined)) return 'scanner';
  if (HIGH_VALUE_ENTITY_REGEX.test(combined)) return 'corporate';
  if (PURE_ISP_REGEX.test(combined)) return 'isp';
  if (org && org.toLowerCase() !== isp.toLowerCase()) return 'corporate';
  if (org) return 'corporate';
  return 'isp';
}

function sanitizeIp(raw = '') {
  return String(raw || '')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(',')[0]
    .trim();
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const rawIp = req.query?.ip || '';
  const cleanIp = sanitizeIp(rawIp);

  if (!cleanIp || PRIVATE_OR_LOCAL_IP.test(cleanIp) || /本地|unknown|未知/i.test(String(rawIp))) {
    res.status(200).json({
      ok: true,
      ip: cleanIp || '127.0.0.1',
      isLocal: true,
      org: '本地开发环境 / 内网地址',
      isp: 'Local Loopback',
      asn: '',
      domain: '',
      networkType: 'local',
    });
    return;
  }

  // 主接口：ipwho.is（免 Key HTTPS，含 connection.org / isp / domain / asn）
  try {
    const r1 = await fetch(`https://ipwho.is/${encodeURIComponent(cleanIp)}`, {
      headers: { Accept: 'application/json' },
    });
    const d1 = await r1.json().catch(() => null);
    if (d1 && d1.success !== false) {
      const org = String(d1.connection?.org || '').trim();
      const isp = String(d1.connection?.isp || '').trim();
      const domain = String(d1.connection?.domain || '').trim();
      const asn = d1.connection?.asn ? `AS${d1.connection.asn}` : '';
      res.status(200).json({
        ok: true,
        ip: cleanIp,
        org: org || isp || '未公开注册机构',
        isp: isp || org || '',
        asn,
        domain,
        country: d1.country || '',
        city: d1.city || '',
        timezone: d1.timezone?.id || '',
        networkType: classifyNetworkOrg(org, isp, domain),
      });
      return;
    }
  } catch {
    /* fallback to ipapi.co */
  }

  // 备用接口：ipapi.co
  try {
    const r2 = await fetch(`https://ipapi.co/${encodeURIComponent(cleanIp)}/json/`, {
      headers: { 'User-Agent': 'KalmAcoustics-B2B-Admin/1.0' },
    });
    const d2 = await r2.json().catch(() => null);
    if (d2 && !d2.error) {
      const org = String(d2.org || '').replace(/^AS\d+\s+/i, '').trim();
      const asn = String(d2.asn || '').trim();
      res.status(200).json({
        ok: true,
        ip: cleanIp,
        org: org || '未公开注册机构',
        isp: org,
        asn,
        domain: '',
        country: d2.country_name || '',
        city: d2.city || '',
        timezone: d2.timezone || '',
        networkType: classifyNetworkOrg(org, org, ''),
      });
      return;
    }
  } catch {
    /* ignore */
  }

  res.status(202).json({
    ok: false,
    ip: cleanIp,
    fallbackClient: true,
  });
};
