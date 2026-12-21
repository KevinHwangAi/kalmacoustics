/**
 * Vercel Serverless Function: /api/track
 * 自动从 Vercel 边缘节点请求头提取访客真实公网 IP、所在国家与城市，并写入 Supabase visitor_logs 表。
 */

const SUPABASE_URL = 'https://wbhtriawmyermoecktst.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Wsjf_pC94cHV5WHWzEndxg_upyVCSRm';

const COUNTRY_NAMES = {
  AE: 'UAE (阿联酋)',
  SA: 'Saudi Arabia (沙特)',
  QA: 'Qatar (卡塔尔)',
  KW: 'Kuwait (科威特)',
  OM: 'Oman (阿曼)',
  BH: 'Bahrain (巴林)',
  JO: 'Jordan (约旦)',
  EG: 'Egypt (埃及)',
  IL: 'Israel (以色列)',
  TR: 'Turkey (土耳其)',
  US: 'USA (美国)',
  CA: 'Canada (加拿大)',
  GB: 'UK (英国)',
  DE: 'Germany (德国)',
  FR: 'France (法国)',
  NL: 'Netherlands (荷兰)',
  IT: 'Italy (意大利)',
  ES: 'Spain (西班牙)',
  CH: 'Switzerland (瑞士)',
  SE: 'Sweden (瑞典)',
  NO: 'Norway (挪威)',
  DK: 'Denmark (丹麦)',
  AU: 'Australia (澳大利亚)',
  NZ: 'New Zealand (新西兰)',
  SG: 'Singapore (新加坡)',
  MY: 'Malaysia (马来西亚)',
  TH: 'Thailand (泰国)',
  ID: 'Indonesia (印尼)',
  PH: 'Philippines (菲律宾)',
  VN: 'Vietnam (越南)',
  IN: 'India (印度)',
  JP: 'Japan (日本)',
  KR: 'South Korea (韩国)',
  HK: 'Hong Kong (中国香港)',
  TW: 'Taiwan (中国台湾)',
  MO: 'Macau (中国澳门)',
  CN: 'China (中国)',
};

const BOT_UA_REGEX = /googlebot|bingbot|yandexbot|baiduspider|bytespider|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|headlesschrome/i;

function formatCountry(codeRaw) {
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return '';
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  try {
    const en = new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
    return en ? `${en} (${code})` : code;
  } catch {
    return code;
  }
}

function safeDecode(val) {
  if (!val) return '';
  try {
    return decodeURIComponent(String(val));
  } catch {
    return String(val);
  }
}

function extractClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (xff) {
    const first = String(xff).split(',')[0].trim();
    if (first) return first;
  }
  const realIp = req.headers['x-real-ip'];
  if (realIp) return String(realIp).trim();
  return String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const ua = String(req.headers['user-agent'] || '');
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body || '{}');
    } catch {
      body = {};
    }
  }
  body = body || {};

  // 跳过搜索引擎爬虫（保留管理员本机与真实浏览器访问）
  if (!body.is_admin_device && BOT_UA_REGEX.test(ua)) {
    res.status(200).json({ ok: true, skipped: 'bot' });
    return;
  }

  const ipAddress = extractClientIp(req);
  const country = formatCountry(req.headers['x-vercel-ip-country']) || String(body.country || '').slice(0, 80);
  const city = safeDecode(req.headers['x-vercel-ip-city']) || String(body.city || '').slice(0, 80);

  const row = {
    visitor_id: String(body.visitor_id || '').slice(0, 64),
    ip_address: String(ipAddress || '').slice(0, 80),
    country: String(country || '').slice(0, 80),
    city: String(city || '').slice(0, 80),
    device_type: String(body.device_type || '').slice(0, 60),
    source_label: String(body.source_label || '直接访问').slice(0, 120),
    referrer_url: String(body.referrer_url || '').slice(0, 1900),
    page_path: String(body.page_path || '/').slice(0, 480),
    event_type: String(body.event_type || 'page_view').slice(0, 50),
    target_code: String(body.target_code || '').slice(0, 180),
    is_admin_device: Boolean(body.is_admin_device),
  };

  try {
    const sbRes = await fetch(`${SUPABASE_URL}/rest/v1/visitor_logs`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });

    if (!sbRes.ok) {
      const errText = await sbRes.text().catch(() => '');
      res.status(202).json({
        ok: false,
        status: sbRes.status,
        detail: errText.slice(0, 240),
        ip: row.ip_address,
        country: row.country,
        city: row.city,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      ip: row.ip_address,
      country: row.country,
      city: row.city,
    });
  } catch (err) {
    res.status(202).json({ ok: false, error: String(err?.message || err) });
  }
};
