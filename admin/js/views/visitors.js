/**
 * 访客与流量雷达视图
 * 实时展示：访客公网 IP、国家/城市、跳转来源网站（Referrer / UTM）、站内查看产品轨迹及 [管理员本机] 标记区分
 */
import {
  getState,
  syncFromSupabase,
  deleteVisitorLog,
  clearAdminDeviceVisitorLogs,
} from '../store.js';
import {
  isCurrentDeviceAdmin,
  markCurrentDeviceAsAdmin,
} from '../../../js/data/visitor-tracker.js';
import {
  escapeHtml,
  todayIso,
  buildWaLink,
  copyText,
  exportCsv,
  openDrawer,
  confirmDialog,
  showToast,
} from '../utils.js';
import {
  EVENT_META,
  formatLocalDateTime,
  computeBehaviorAnalytics,
  lookupIpOrganization,
  buildB2BProspectingLinks,
} from '../visitor-intel.js';

export { EVENT_META };

const VISITOR_SQL_SNIPPET = `create table if not exists public.visitor_logs (
  id text primary key default ('vis-' || (extract(epoch from now()) * 1000)::bigint::text || '-' || substr(md5(random()::text), 1, 5)),
  visitor_id text not null default '',
  ip_address text not null default '',
  country text not null default '',
  city text not null default '',
  device_type text not null default '',
  source_label text not null default '直接访问',
  referrer_url text not null default '',
  page_path text not null default '/',
  event_type text not null default 'page_view',
  target_code text not null default '',
  is_admin_device boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists idx_visitor_logs_created_at on public.visitor_logs (created_at desc);
alter table public.visitor_logs enable row level security;
drop policy if exists "visitor_logs_public_insert" on public.visitor_logs;
create policy "visitor_logs_public_insert" on public.visitor_logs for insert to anon, authenticated
  with check (char_length(referrer_url) <= 2000 and char_length(page_path) <= 500 and char_length(target_code) <= 200);
drop policy if exists "visitor_logs_admin_all" on public.visitor_logs;
create policy "visitor_logs_admin_all" on public.visitor_logs for all to authenticated
  using (public.is_kalm_admin()) with check (public.is_kalm_admin());
grant insert on public.visitor_logs to anon, authenticated;
grant all on public.visitor_logs to authenticated;`;

const viewState = {
  mode: 'profiles', // 'profiles' (按客户画像聚合) | 'stream' (原始动作流水)
  scope: 'all', // 'all' | 'external' | 'admin'
  eventFilter: 'all',
  keyword: '',
};

function openVisitorProfileDrawer(profile, { navigate }) {
  const firstDt = formatLocalDateTime(profile.firstSeenIso);
  const lastDt = formatLocalDateTime(profile.lastSeenIso);
  const cleanCountry = profile.country || '未识别地区';
  const locText = [profile.city, cleanCountry].filter(Boolean).join(', ');
  const modelsText = profile.models.length ? profile.models.join(', ') : ' commercial soundproof pods';
  const icebreakerMsg = `Hi! Kevin here from KalmAcoustics factory — noticed you were checking our ${modelsText} specs & 2026 catalog. Are you sourcing for your own space or a client fit-out project?`;
  const waHref = profile.capturedPhone ? buildWaLink(profile.capturedPhone, icebreakerMsg) : '';

  openDrawer({
    eyebrow: `访客行为档案 · ${profile.visitorId || '匿名会话'}`,
    title: `${profile.ipAddress} (${locText})`,
    bodyHtml: `
      ${
        profile.capturedPhone || profile.capturedEmail
          ? `<div class="adm-intel-box is-lead">
              <div class="adm-intel-head">
                <span class="adm-intel-title" style="color:#0f5132;">✓ 已成功捕获该客户联系方式（可直接开发）</span>
                <span class="adm-badge adm-badge-green">已关联 CRM</span>
              </div>
              <div style="font-size:13px;line-height:1.65;color:#145337;">
                ${profile.capturedPhone ? `<div>WhatsApp / 电话：<strong style="font-family:var(--font-mono);">${escapeHtml(profile.capturedPhone)}</strong></div>` : ''}
                ${profile.capturedEmail ? `<div>工作邮箱：<strong style="font-family:var(--font-mono);">${escapeHtml(profile.capturedEmail)}</strong></div>` : ''}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
                ${waHref ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-wa">一键发 WhatsApp 主动破冰 ↗</a>` : ''}
                ${profile.capturedEmail ? `<button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="vd-copy-mail">复制客户邮箱</button>` : ''}
                <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" id="vd-go-crm">去 CRM 跟进此线索 →</button>
              </div>
            </div>`
          : `<div class="adm-intel-box">
              <div class="adm-intel-head">
                <span class="adm-intel-title">联系方式状态：暂未主动留资</span>
                <span class="adm-badge ${profile.intentLevel.badge}">${escapeHtml(profile.intentLevel.label)}</span>
              </div>
              <p style="font-size:12.2px;color:var(--nordic-muted);line-height:1.55;">
                该访客尚未点击下载 PDF 解锁或提交询盘框。可通过下方「公网 IP 企业/机构反查」挖掘所属公司采购人，或配合 Google/Meta 再营销广告追投。
              </p>
            </div>`
      }

      <div class="adm-intel-box" id="vd-ip-intel-box">
        <div class="adm-intel-head">
          <span class="adm-intel-title">公网 IP 所属公司 / 机构网络反查</span>
          <span class="adm-badge adm-badge-gray" id="vd-ip-badge">正在反查 ASN...</span>
        </div>
        <div id="vd-ip-body" style="font-size:12.5px;color:var(--nordic-muted);">
          正在查询 IP <code>${escapeHtml(profile.ipAddress)}</code> 的注册机构与企业专线归属...
        </div>
      </div>

      <div class="adm-intel-box">
        <div class="adm-intel-head">
          <span class="adm-intel-title">浏览偏好与采购意向画像</span>
          <span style="font-family:var(--font-mono);font-size:11.5px;color:var(--nordic-muted);">
            意向分 ${profile.score} · 累计动作 ${profile.events.length} 次${profile.spanSec ? ` · 活跃约 ${profile.spanSec}s` : ''}
          </span>
        </div>
        <div style="font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
          <div>
            <span style="color:var(--nordic-muted);">进站渠道：</span>
            <strong>${escapeHtml(profile.sourceLabel)}</strong>
            <span style="color:var(--nordic-muted);margin-left:8px;">终端：${escapeHtml(profile.deviceType)}</span>
          </div>
          <div>
            <span style="color:var(--nordic-muted);">查看商品：</span>
            ${
              profile.models.length
                ? profile.models.map((m) => `<span class="adm-mini-tag is-sku" style="margin-right:4px;">${escapeHtml(m)}</span>`).join('')
                : '<span style="color:var(--nordic-muted);">暂未点开具体静音舱</span>'
            }
          </div>
          ${
            profile.faqs.length
              ? `<div>
                  <span style="color:var(--nordic-muted);">重点阅读 B2B 问答：</span>
                  <div style="margin-top:4px;display:flex;flex-direction:column;gap:4px;">
                    ${profile.faqs.map((q) => `<span class="adm-mini-tag is-hot">？ ${escapeHtml(q)}</span>`).join('')}
                  </div>
                </div>`
              : ''
          }
          <div style="font-family:var(--font-mono);font-size:11.2px;color:var(--nordic-muted);">
            首次进站：${escapeHtml(firstDt.text)} · 最后活跃：${escapeHtml(lastDt.text)}
          </div>
        </div>
      </div>

      <div>
        <strong style="font-size:13.5px;display:block;">按时间顺序完整行为回放（${profile.events.length} 步）</strong>
        <div class="adm-timeline">
          ${profile.events
            .map((evRow, idx) => {
              const dt = formatLocalDateTime(evRow.createdAtIso);
              const meta = EVENT_META[evRow.eventType] || { label: evRow.eventType, badge: 'adm-badge-gray' };
              return `
              <div class="adm-tl-item">
                <div class="adm-tl-top">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <span style="font-family:var(--font-mono);font-size:11px;color:var(--nordic-muted);">#${idx + 1}</span>
                    <span class="adm-badge ${meta.badge}">${escapeHtml(meta.label)}</span>
                    ${evRow.targetCode ? `<strong style="font-family:var(--font-mono);font-size:12px;">${escapeHtml(evRow.targetCode)}</strong>` : ''}
                  </div>
                  <span class="adm-tl-time">${escapeHtml(dt.text)}</span>
                </div>
                <div class="adm-tl-path">页面：${escapeHtml(evRow.pagePath)}</div>
              </div>
            `;
            })
            .join('')}
        </div>
      </div>
    `,
    footHtml: `
      ${waHref ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener" class="adm-btn adm-btn-wa" style="margin-right:auto;">发 WhatsApp 跟进 ↗</a>` : ''}
      <button type="button" class="adm-btn adm-btn-primary" data-act="close">关闭档案</button>
    `,
    onMount({ bodyEl, footEl, close }) {
      footEl.querySelector('[data-act="close"]')?.addEventListener('click', close);
      bodyEl.querySelector('#vd-copy-mail')?.addEventListener('click', () => {
        copyText(profile.capturedEmail, `已复制邮箱：${profile.capturedEmail}`);
      });
      bodyEl.querySelector('#vd-go-crm')?.addEventListener('click', () => {
        close();
        if (typeof navigate === 'function') navigate('inquiries');
      });

      // 异步执行公网 IP 企业/机构反查
      lookupIpOrganization(profile.ipAddress).then((intel) => {
        const boxEl = bodyEl.querySelector('#vd-ip-intel-box');
        const badgeEl = bodyEl.querySelector('#vd-ip-badge');
        const contentEl = bodyEl.querySelector('#vd-ip-body');
        if (!contentEl || !badgeEl) return;

        if (intel.isLocal || intel.networkType === 'local') {
          badgeEl.className = 'adm-badge adm-badge-gray';
          badgeEl.textContent = '本地环回测试';
          contentEl.innerHTML = `当前为本地测试环境（<code>${escapeHtml(profile.ipAddress)}</code>）。线上真实海外客户访问时，此处会自动显示其企业专线或电信网络注册名。`;
          return;
        }

        if (intel.networkType === 'scanner' || intel.networkType === 'cloud') {
          badgeEl.className = 'adm-badge adm-badge-red';
          badgeEl.textContent = '云机房 / 自动扫描探针';
          contentEl.innerHTML = `
            <div style="color:var(--nordic-ink);line-height:1.65;">
              <div>机房 / 探针归属：<strong>${escapeHtml(intel.org || '未知机房')}</strong> ${intel.asn ? `<span class="adm-mini-tag">${escapeHtml(intel.asn)}</span>` : ''}</div>
              ${intel.domain ? `<div>机房域名：<code style="font-family:var(--font-mono);color:#a1261e;">${escapeHtml(intel.domain)}</code></div>` : ''}
              <div style="font-size:12px;color:#a1261e;margin-top:5px;background:#fef3f2;padding:8px 10px;border-radius:8px;">
                识别为云服务器数据中心或网络安全扫描节点（如 AWS、Palo Alto、VPS 探针）。此类访问通常为新注册 HTTPS 域名自动巡检，扫一眼首页即退，非真人买家，无需耗费精力跟进。
              </div>
            </div>
          `;
          return;
        }

        const prospect = buildB2BProspectingLinks({
          org: intel.org,
          domain: intel.domain,
          country: intel.country || profile.country,
          city: intel.city || profile.city,
          networkType: intel.networkType,
        });

        if (intel.networkType === 'corporate') {
          boxEl?.classList.add('is-corp');
          badgeEl.className = 'adm-badge adm-badge-gold';
          badgeEl.textContent = '疑似企业 / 机构专线';
        } else {
          badgeEl.className = 'adm-badge adm-badge-gray';
          badgeEl.textContent = '常规运营商宽带 / 移动网';
        }

        contentEl.innerHTML = `
          <div style="color:var(--nordic-ink);line-height:1.65;">
            <div>注册网络 / 机构：<strong>${escapeHtml(intel.org || '未知')}</strong> ${intel.asn ? `<span class="adm-mini-tag">${escapeHtml(intel.asn)}</span>` : ''}</div>
            ${intel.domain ? `<div>关联企业域名：<code style="font-family:var(--font-mono);color:#244ea8;">${escapeHtml(intel.domain)}</code></div>` : ''}
            <div style="font-size:11.8px;color:var(--nordic-muted);margin-top:3px;">
              ${
                prospect.isDirectCompany
                  ? '检测到非纯运营商注册名，可直接在 LinkedIn 定位该机构采购/行政负责人，或在 Google 反查其公开邮箱与电话：'
                  : '该客户使用当地公共宽带/手机流量上网（无法直接从 IP 读出私人公司），可一键按其所在城市反搜当地办公家具经销商与工程总包：'
              }
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
            <a href="${escapeHtml(prospect.linkedinUrl)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-primary">
              去 LinkedIn 搜「${escapeHtml(prospect.targetName.slice(0, 22))}」采购 ↗
            </a>
            <a href="${escapeHtml(prospect.googleContactUrl)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-ghost">
              去 Google 挖邮箱 / WhatsApp ↗
            </a>
            ${
              prospect.domainUrl
                ? `<a href="${escapeHtml(prospect.domainUrl)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-ghost">打开关联企业官网 ↗</a>`
                : ''
            }
          </div>
        `;
      });
    },
  });
}

export function renderVisitors(container, { navigate, setTopActions }) {
  const state = getState();
  const allLogs = state.visitors || [];
  const adminLogsCount = allLogs.filter((v) => v.isAdminDevice).length;

  setTopActions(`
    ${
      adminLogsCount
        ? `<button type="button" class="adm-btn adm-btn-ghost" id="vis-clear-admin">清理 [管理员本机] (${adminLogsCount})</button>`
        : ''
    }
    <button type="button" class="adm-btn adm-btn-ghost" id="vis-export-csv">导出 CSV</button>
    <button type="button" class="adm-btn adm-btn-primary" id="vis-refresh">↻ 刷新访客日志</button>
  `);

  if (state.visitorTableMissing) {
    container.innerHTML = `
      <div class="adm-notice" style="background:#fff8eb;border-color:rgba(181,71,8,0.35);color:#7a2e0e;flex-direction:column;align-items:flex-start;gap:12px;">
        <div>
          <strong style="font-size:14px;color:#5c2008;">需在 Supabase 执行一次访客日志建表 SQL（约 10 秒）：</strong>
          <p style="margin-top:4px;line-height:1.55;">
            代码已全部就绪，只差在 Supabase <code>SQL Editor</code> 新建查询粘贴下方 SQL 并点 <code>Run</code>，即可立即开启公网 IP、国家城市与跳转来源记录。
          </p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="adm-btn adm-btn-primary" id="vis-copy-sql">一键复制建表 SQL</button>
          <button type="button" class="adm-btn adm-btn-ghost" id="vis-recheck-sql">我已执行 Run，立即重新检测 →</button>
        </div>
        <pre class="adm-code-box" style="width:100%;max-height:210px;">${escapeHtml(VISITOR_SQL_SNIPPET)}</pre>
      </div>
    `;
    container.querySelector('#vis-copy-sql')?.addEventListener('click', () => {
      copyText(VISITOR_SQL_SNIPPET, '已复制访客日志建表 SQL，去 Supabase SQL Editor 粘贴点击 Run 即可');
    });
    container.querySelector('#vis-recheck-sql')?.addEventListener('click', async () => {
      try {
        await syncFromSupabase();
        showToast(getState().visitorTableMissing ? '尚未检测到 visitor_logs 表，请确认已在 SQL Editor 点击 Run' : '访客日志表已激活！');
      } catch (err) {
        showToast(`检测失败：${err.message}`, 4000);
      }
    });
    document.getElementById('vis-refresh')?.addEventListener('click', () => {
      container.querySelector('#vis-recheck-sql')?.click();
    });
    return;
  }

  const today = todayIso();
  const externalLogs = allLogs.filter((v) => !v.isAdminDevice && v.eventType !== 'admin_login');
  const todayExternalLogs = externalLogs.filter((v) => formatLocalDateTime(v.createdAtIso).day === today);
  const todayExternalIps = new Set(todayExternalLogs.map((v) => v.ipAddress || v.visitorId)).size;
  const totalExternalIps = new Set(externalLogs.map((v) => v.ipAddress || v.visitorId)).size;

  // 默认优先基于外部真实客户统计漏斗与商品热度；若暂无外部访客则回退用全量记录方便本机验收效果
  const statBase = externalLogs.length > 0 ? externalLogs : allLogs;
  const analyticsBase = computeBehaviorAnalytics(statBase, state.inquiries || []);
  const allAnalytics = computeBehaviorAnalytics(allLogs, state.inquiries || []);

  const productViewCount = statBase.filter((v) => v.eventType === 'view_product').length;
  const realPhotoViewCount = statBase.filter((v) => v.eventType === 'view_real_photo').length;
  const pdfUnlockCount = statBase.filter((v) => v.eventType === 'unlock_pdf').length;
  const pdfDownloadTotal = statBase.filter((v) => ['unlock_pdf', 'download_pdf'].includes(v.eventType)).length;
  const quoteCapturedCount = analyticsBase.profiles.filter((p) => p.hasCapturedLead).length;
  const openQuoteCount = statBase.filter((v) =>
    ['open_quote', 'submit_quote', 'draft_contact', 'copy_contact'].includes(v.eventType)
  ).length;
  const sourceMap = new Map();
  const countryMap = new Map();
  statBase.forEach((v) => {
    const src = v.sourceLabel || '直接访问';
    sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
    const c = v.country || '未识别地区';
    countryMap.set(c, (countryMap.get(c) || 0) + 1);
  });
  const topSources = Array.from(sourceMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxSrc = Math.max(1, ...topSources.map((x) => x[1]));
  const topCountries = Array.from(countryMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxCountry = Math.max(1, ...topCountries.map((x) => x[1]));

  const kw = viewState.keyword.trim().toLowerCase();
  const filtered = allLogs.filter((v) => {
    const isAdminRow = v.isAdminDevice || v.eventType === 'admin_login';
    if (viewState.scope === 'external' && isAdminRow) return false;
    if (viewState.scope === 'admin' && !isAdminRow) return false;

    if (viewState.eventFilter === 'quote') {
      if (!['open_quote', 'submit_quote', 'draft_contact', 'copy_contact', 'click_email'].includes(v.eventType)) {
        return false;
      }
    } else if (viewState.eventFilter === 'pdf') {
      if (!['open_pdf_gate', 'unlock_pdf', 'download_pdf'].includes(v.eventType)) return false;
    } else if (viewState.eventFilter === 'product') {
      if (!['view_product', 'view_real_photo', 'explore_all_pods', 'select_wall_tier'].includes(v.eventType)) {
        return false;
      }
    } else if (viewState.eventFilter === 'deep') {
      if (!['read_faq', 'deep_read', 'view_walls', 'view_factory', 'view_space'].includes(v.eventType)) {
        return false;
      }
    } else if (viewState.eventFilter !== 'all' && v.eventType !== viewState.eventFilter) {
      return false;
    }

    if (kw) {
      const hay = `${v.ipAddress} ${v.country} ${v.city} ${v.sourceLabel} ${v.referrerUrl} ${v.targetCode} ${v.pagePath} ${v.visitorId} ${v.deviceType}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const filteredProfiles = allAnalytics.profiles.filter((p) => {
    if (viewState.scope === 'external' && p.isAdminDevice) return false;
    if (viewState.scope === 'admin' && !p.isAdminDevice) return false;

    if (viewState.eventFilter === 'quote') {
      if (!p.openedQuote && !p.submittedQuote && !p.draftSaved && !p.copiedContact) return false;
    } else if (viewState.eventFilter === 'pdf') {
      if (!p.clickedPdfGate && !p.downloadedPdf && !p.unlockedPdf) return false;
    } else if (viewState.eventFilter === 'product') {
      if (p.models.length === 0 && !p.sawRealPhoto) return false;
    } else if (viewState.eventFilter === 'deep') {
      if (!p.isDeepRead && p.faqs.length === 0 && !p.sawWallsOrFactory) return false;
    } else if (viewState.eventFilter !== 'all') {
      if (!p.events.some((ev) => ev.eventType === viewState.eventFilter)) return false;
    }

    if (kw) {
      const hay = `${p.ipAddress} ${p.country} ${p.city} ${p.sourceLabel} ${p.referrerUrl} ${p.models.join(' ')} ${p.faqs.join(' ')} ${p.visitorId} ${p.capturedPhone} ${p.capturedEmail} ${p.deviceType}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const topProducts = analyticsBase.productRanking.slice(0, 7);
  const maxProdTouches = Math.max(1, ...topProducts.map((x) => x.totalTouches));
  const funnelSteps = analyticsBase.funnelSteps;
  const maxFunnel = Math.max(1, funnelSteps[0]?.count || 1);

  const deviceAdminFlag = isCurrentDeviceAdmin();
  const statModeHint = externalLogs.length ? '仅统计外部真实客户' : '当前为本机演示统计，有外部客户后自动切换';

  container.innerHTML = `
    <div class="adm-kpi-grid">
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">外部真实客户（独立 IP）</span>
        <strong class="adm-kpi-value" style="color:#146c43;">${totalExternalIps}</strong>
        <span class="adm-kpi-hint">今日新增 ${todayExternalIps} 个 IP · 排除本机 ${adminLogsCount} 次动作</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">商品点击 &amp; 切看实拍图</span>
        <strong class="adm-kpi-value">${productViewCount} <small style="font-size:15px;color:#826227;">/ 实拍 ${realPhotoViewCount}</small></strong>
        <span class="adm-kpi-hint">${statModeHint} · 切实拍代表强验厂意愿</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">2026 PDF 留资解锁 / 下载</span>
        <strong class="adm-kpi-value" style="color:#826227;">${pdfUnlockCount} <small style="font-size:15px;color:var(--nordic-muted);">/ 共 ${pdfDownloadTotal} 次</small></strong>
        <span class="adm-kpi-hint">策略 A 已启用：必须填 WA 或邮箱才可下画册</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">成功捕获联系方式访客</span>
        <strong class="adm-kpi-value" style="color:#146c43;">${quoteCapturedCount}</strong>
        <span class="adm-kpi-hint">询盘互动 ${openQuoteCount} 次（含正式发送、PDF留资、半途挽回）</span>
      </div>
    </div>

    <div class="adm-grid-equal">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">最受关注静音舱排行（点击 + 看实拍 + 选询盘）</h2>
            <p class="adm-panel-sub">${statModeHint} · 一眼锁定当前广告/搜索最吸睛的主力型号</p>
          </div>
        </div>
        ${
          topProducts.length
            ? `<div class="adm-bar-list">
                ${topProducts
                  .map(
                    (item) => `
                  <div class="adm-bar-row" style="grid-template-columns:105px minmax(0,1fr) 150px;">
                    <span class="adm-bar-label" style="font-family:var(--font-mono);font-weight:700;">${escapeHtml(item.code)}</span>
                    <div class="adm-bar-track">
                      <div class="adm-bar-fill is-gold" style="width:${Math.round((item.totalTouches / maxProdTouches) * 100)}%"></div>
                    </div>
                    <span style="font-family:var(--font-mono);font-size:11.5px;text-align:right;color:#3c414b;white-space:nowrap;">
                      看 <strong>${item.views}</strong> · 实拍 <strong style="color:#826227;">${item.realViews}</strong> · 询 <strong style="color:#146c43;">${item.quoteHits}</strong>
                    </span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">暂无商品点击记录，在前台点击任意静音舱卡片或独立产品页后自动呈现。</div>`
        }
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">B2B 站内行为转化漏斗（按独立访客）</h2>
            <p class="adm-panel-sub">诊断客户从进站、看商品、验实拍、下 PDF 到留资的每一步转化率</p>
          </div>
        </div>
        <div class="adm-bar-list">
          ${funnelSteps
            .map((st) => {
              const pct = funnelSteps[0].count ? Math.round((st.count / maxFunnel) * 100) : 0;
              return `
              <div class="adm-bar-row" style="grid-template-columns:152px minmax(0,1fr) 82px;">
                <span class="adm-bar-label">${escapeHtml(st.label)}</span>
                <div class="adm-bar-track">
                  <div class="adm-bar-fill ${st.bar}" style="width:${pct}%"></div>
                </div>
                <span class="adm-bar-num">${st.count} <small style="font-weight:500;color:var(--nordic-muted);">(${pct}%)</small></span>
              </div>
            `;
            })
            .join('')}
        </div>
      </section>
    </div>

    <div class="adm-grid-equal">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">跳转来源网站 / 渠道排行</h2>
            <p class="adm-panel-sub">${externalLogs.length ? '仅统计外部访客真实来源' : '当前仅含本机测试来源，有外部客户后自动切换'}</p>
          </div>
        </div>
        ${
          topSources.length
            ? `<div class="adm-bar-list">
                ${topSources
                  .map(
                    ([lbl, cnt]) => `
                  <div class="adm-bar-row" style="grid-template-columns:150px minmax(0,1fr) 40px;">
                    <span class="adm-bar-label" title="${escapeHtml(lbl)}">${escapeHtml(lbl)}</span>
                    <div class="adm-bar-track">
                      <div class="adm-bar-fill is-blue" style="width:${Math.round((cnt / maxSrc) * 100)}%"></div>
                    </div>
                    <span class="adm-bar-num">${cnt}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">暂无访问来源数据。</div>`
        }
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">访客 IP 所在国家 / 地区</h2>
            <p class="adm-panel-sub">由 Vercel 边缘节点根据公网 IP 自动识别</p>
          </div>
        </div>
        ${
          topCountries.length
            ? `<div class="adm-bar-list">
                ${topCountries
                  .map(
                    ([c, cnt]) => `
                  <div class="adm-bar-row" style="grid-template-columns:150px minmax(0,1fr) 40px;">
                    <span class="adm-bar-label" title="${escapeHtml(c)}">${escapeHtml(c)}</span>
                    <div class="adm-bar-track">
                      <div class="adm-bar-fill is-green" style="width:${Math.round((cnt / maxCountry) * 100)}%"></div>
                    </div>
                    <span class="adm-bar-num">${cnt}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">暂无访客地区数据。</div>`
        }
      </section>
    </div>

    <div class="adm-tabs" style="margin-bottom:12px;">
      <button type="button" class="adm-tab ${viewState.mode === 'profiles' ? 'is-active' : ''}" data-vmode="profiles">
        按客户画像聚合 &amp; 挖客（${filteredProfiles.length} 位访客）
      </button>
      <button type="button" class="adm-tab ${viewState.mode === 'stream' ? 'is-active' : ''}" data-vmode="stream">
        原始动作时间流水（${filtered.length} 条记录）
      </button>
    </div>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <select id="vf-scope" class="adm-select">
          <option value="all" ${viewState.scope === 'all' ? 'selected' : ''}>全部访客 · 含 [管理员本机] (${allLogs.length})</option>
          <option value="external" ${viewState.scope === 'external' ? 'selected' : ''}>仅看外部真实客户 (${externalLogs.length})</option>
          <option value="admin" ${viewState.scope === 'admin' ? 'selected' : ''}>仅看 [管理员本机] / 后台登录 (${allLogs.length - externalLogs.length})</option>
        </select>

        <select id="vf-event" class="adm-select">
          <option value="all" ${viewState.eventFilter === 'all' ? 'selected' : ''}>全部站内行为</option>
          <option value="product" ${viewState.eventFilter === 'product' ? 'selected' : ''}>查看商品 / 切看实拍 / 选墙体</option>
          <option value="pdf" ${viewState.eventFilter === 'pdf' ? 'selected' : ''}>点击 / 留资解锁 2026 PDF</option>
          <option value="quote" ${viewState.eventFilter === 'quote' ? 'selected' : ''}>打开询盘 / 半途留资 / 提交报价</option>
          <option value="deep" ${viewState.eventFilter === 'deep' ? 'selected' : ''}>深度停留 / 展开 FAQ / 看工厂</option>
          <option value="page_view" ${viewState.eventFilter === 'page_view' ? 'selected' : ''}>进站访问</option>
          <option value="admin_login" ${viewState.eventFilter === 'admin_login' ? 'selected' : ''}>后台登录 IP 审计</option>
        </select>

        <input id="vf-kw" class="adm-input adm-search" placeholder="搜 IP、国家、来源网址、型号、留资号码..." value="${escapeHtml(viewState.keyword)}" />
      </div>

      <div class="adm-toolbar-right">
        <label class="adm-switch" title="开启后，你用当前浏览器打开官网会自动标为 [管理员本机]，不污染外部客户统计">
          <input type="checkbox" id="vf-admin-flag" ${deviceAdminFlag ? 'checked' : ''} />
          <span style="font-size:12.2px;">本机访问标为 <strong>[管理员本机]</strong></span>
        </label>
      </div>
    </div>

    <div class="adm-panel" style="padding:0;overflow:hidden;">
      ${
        viewState.mode === 'profiles'
          ? filteredProfiles.length
            ? `<div class="adm-table-wrap">
                <table class="adm-table">
                  <thead>
                    <tr>
                      <th>最后活跃</th>
                      <th>访客 IP &amp; 国家城市</th>
                      <th>跳转来源渠道</th>
                      <th>意向评级</th>
                      <th>关注商品 &amp; 关键行为信号</th>
                      <th>已捕获联系方式</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredProfiles
                      .map((p) => {
                        const dt = formatLocalDateTime(p.lastSeenIso);
                        const waQuick = p.capturedPhone ? buildWaLink(p.capturedPhone) : '';
                        const signals = [];
                        if (p.sawRealPhoto) signals.push(['切实拍', 'is-hot']);
                        if (p.unlockedPdf) signals.push(['留资下PDF', 'is-ok']);
                        else if (p.downloadedPdf || p.clickedPdfGate) signals.push(['点PDF', 'is-hot']);
                        if (p.submittedQuote) signals.push(['已发询盘', 'is-ok']);
                        else if (p.draftSaved) signals.push(['半途挽回', 'is-ok']);
                        else if (p.openedQuote) signals.push(['开询盘框', 'is-hot']);
                        if (p.copiedContact) signals.push(['复制联系', 'is-hot']);
                        if (p.exploredAllPods) signals.push(['展开全系7款', '']);
                        if (p.sawFactory) signals.push(['看工厂车间', '']);
                        if (p.sawWalls) signals.push(['看四级墙体', '']);
                        if (p.sawSpaces) signals.push(['看商用场景', '']);
                        if (p.faqs.length) signals.push([`读FAQ×${p.faqs.length}`, '']);
                        if (p.maxDwellSec >= 90) signals.push(['深读90s+', 'is-hot']);
                        else if (p.isDeepRead) signals.push(['停留30s+/深滑', '']);
                        const lastLandingPath = p.events[p.events.length - 1]?.pagePath || '/';

                        return `
                        <tr style="${p.isAdminDevice ? 'background:#faf8f3;' : ''}">
                          <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap;">
                            <div>${escapeHtml(dt.text)}</div>
                            <span style="font-size:10.8px;color:var(--nordic-muted);">${p.events.length} 步动作</span>
                          </td>
                          <td>
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                              ${
                                p.isAdminDevice
                                  ? `<span class="adm-badge adm-badge-gold">[管理员本机]</span>`
                                  : `<span class="adm-badge adm-badge-green">外部访客</span>`
                              }
                              <strong style="font-family:var(--font-mono);font-size:12.5px;">${escapeHtml(p.ipAddress)}</strong>
                            </div>
                            <div style="font-size:11.8px;color:var(--nordic-muted);margin-top:2px;">
                              ${escapeHtml([p.city, p.country].filter(Boolean).join(', ') || '—')} · ${escapeHtml(p.deviceType)}
                            </div>
                            <div data-ip-inline="${escapeHtml(p.ipAddress)}" style="margin-top:3px;font-size:11px;color:var(--nordic-muted);"></div>
                          </td>
                          <td style="max-width:210px;">
                            <div style="font-weight:600;font-size:12.5px;">${escapeHtml(p.sourceLabel)}</div>
                            ${
                              p.referrerUrl
                                ? `<button type="button" data-copy-ref="${escapeHtml(p.referrerUrl)}" style="background:none;border:none;padding:0;margin-top:2px;font-family:var(--font-mono);font-size:11px;color:#244ea8;text-decoration:underline;cursor:pointer;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;" title="点击复制完整来源链接">
                                    ${escapeHtml(p.referrerUrl)}
                                  </button>`
                                : `<span style="font-size:11px;color:var(--nordic-muted);">直接进站</span>`
                            }
                          </td>
                          <td>
                            <span class="adm-badge ${p.intentLevel.badge}">${escapeHtml(p.intentLevel.label)}</span>
                            <div style="font-family:var(--font-mono);font-size:10.8px;color:var(--nordic-muted);margin-top:3px;">意向分 ${p.score}</div>
                          </td>
                          <td style="max-width:290px;">
                            <div class="adm-tag-row">
                              ${
                                p.models.length
                                  ? p.models.map((m) => `<span class="adm-mini-tag is-sku">${escapeHtml(m)}</span>`).join('')
                                  : signals.length
                                    ? `<span style="font-size:11.5px;color:var(--nordic-muted);">浏览页面板块（未点单舱）</span>`
                                    : `<span style="font-size:11.5px;color:var(--nordic-muted);">仅打开首屏 (${escapeHtml(lastLandingPath)}) · 未点击内容</span>`
                              }
                            </div>
                            ${
                              signals.length
                                ? `<div class="adm-tag-row" style="margin-top:5px;">
                                    ${signals.map(([txt, cls]) => `<span class="adm-mini-tag ${cls}">${escapeHtml(txt)}</span>`).join('')}
                                  </div>`
                                : ''
                            }
                          </td>
                          <td>
                            ${
                              p.capturedPhone || p.capturedEmail
                                ? `<div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:#146c43;">
                                    ${escapeHtml(p.capturedPhone || p.capturedEmail)}
                                  </div>
                                  ${
                                    p.capturedPhone && p.capturedEmail
                                      ? `<div style="font-family:var(--font-mono);font-size:11px;color:var(--nordic-muted);">${escapeHtml(p.capturedEmail)}</div>`
                                      : ''
                                  }`
                                : `<span style="font-size:11.5px;color:var(--nordic-muted);">未留资 · 可点右侧反查IP</span>`
                            }
                          </td>
                          <td>
                            <div class="adm-cell-actions">
                              <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-vprof="${escapeHtml(p.key)}">轨迹 &amp; 挖客</button>
                              ${waQuick ? `<a href="${escapeHtml(waQuick)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-wa">WA</a>` : ''}
                            </div>
                          </td>
                        </tr>
                      `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<div class="adm-empty">暂无符合筛选条件的访客画像。打开前台官网体验点击商品、切看实拍或下载 PDF 后即可查看聚合画像。</div>`
          : filtered.length
            ? `<div class="adm-table-wrap">
                <table class="adm-table">
                  <thead>
                    <tr>
                      <th>时间（本地）</th>
                      <th>身份标识 &amp; 访客 IP</th>
                      <th>国家 / 城市</th>
                      <th>跳转来源网站（Referrer / UTM）</th>
                      <th>站内动作 &amp; 查看对象</th>
                      <th>终端设备</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered
                      .map((v) => {
                        const dt = formatLocalDateTime(v.createdAtIso);
                        const ev = EVENT_META[v.eventType] || { label: v.eventType, badge: 'adm-badge-gray' };
                        const isAdminRow = v.isAdminDevice || v.eventType === 'admin_login';
                        return `
                        <tr style="${isAdminRow ? 'background:#faf8f3;' : ''}">
                          <td style="font-family:var(--font-mono);font-size:12px;white-space:nowrap;">
                            ${escapeHtml(dt.text)}
                          </td>
                          <td>
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                              ${
                                isAdminRow
                                  ? `<span class="adm-badge adm-badge-gold">[管理员本机]</span>`
                                  : `<span class="adm-badge adm-badge-green">外部访客</span>`
                              }
                              <strong style="font-family:var(--font-mono);font-size:12.5px;">${escapeHtml(v.ipAddress)}</strong>
                            </div>
                            ${
                              v.visitorId
                                ? `<div style="font-family:var(--font-mono);font-size:10.8px;color:var(--nordic-muted);margin-top:2px;">会话 ${escapeHtml(v.visitorId)}</div>`
                                : ''
                            }
                          </td>
                          <td>
                            <div>${escapeHtml(v.country || '—')}</div>
                            ${v.city ? `<div style="font-size:11.5px;color:var(--nordic-muted);">${escapeHtml(v.city)}</div>` : ''}
                          </td>
                          <td style="max-width:250px;">
                            <div style="font-weight:600;font-size:12.5px;">${escapeHtml(v.sourceLabel)}</div>
                            ${
                              v.referrerUrl
                                ? `<button type="button" data-copy-ref="${escapeHtml(v.referrerUrl)}" style="background:none;border:none;padding:0;margin-top:2px;font-family:var(--font-mono);font-size:11px;color:#244ea8;text-decoration:underline;cursor:pointer;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block;" title="点击复制完整来源链接：${escapeHtml(v.referrerUrl)}">
                                    ${escapeHtml(v.referrerUrl)}
                                  </button>`
                                : `<span style="font-size:11px;color:var(--nordic-muted);">无外部 Referrer</span>`
                            }
                          </td>
                          <td>
                            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                              <span class="adm-badge ${ev.badge}">${escapeHtml(ev.label)}</span>
                              ${v.targetCode ? `<strong style="font-family:var(--font-mono);font-size:12px;">${escapeHtml(v.targetCode)}</strong>` : ''}
                            </div>
                            <div style="font-family:var(--font-mono);font-size:11px;color:var(--nordic-muted);margin-top:2px;">
                              ${escapeHtml(v.pagePath)}
                            </div>
                          </td>
                          <td style="font-size:12px;white-space:nowrap;">${escapeHtml(v.deviceType)}</td>
                          <td>
                            <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-vdel="${escapeHtml(v.id)}">删</button>
                          </td>
                        </tr>
                      `;
                      })
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<div class="adm-empty">暂无符合筛选条件的访问记录。打开前台官网点击任意产品即可实时捕获。</div>`
      }
    </div>
  `;

  const rerender = () => renderVisitors(container, { navigate, setTopActions });

  document.getElementById('vis-refresh')?.addEventListener('click', async () => {
    try {
      await syncFromSupabase();
      showToast('已同步最新访客与 IP 记录');
    } catch (err) {
      showToast(`刷新失败：${err.message}`, 4000);
    }
  });

  document.getElementById('vis-clear-admin')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '清理 [管理员本机] 访问记录',
      message: `将从云端删除全部 ${adminLogsCount} 条标记为 [管理员本机] 的自测访问记录，外部真实客户访问记录将完整保留。确定清理？`,
      confirmLabel: '确认清理',
      danger: true,
    });
    if (!ok) return;
    try {
      await clearAdminDeviceVisitorLogs();
      showToast('已清理 [管理员本机] 测试记录');
    } catch (err) {
      showToast(`清理失败：${err.message}`, 4000);
    }
  });

  document.getElementById('vis-export-csv')?.addEventListener('click', () => {
    const headers = ['时间', '身份', 'IP地址', '访客会话', '国家', '城市', '跳转来源', '完整来源URL', '动作', '目标对象', '页面路径', '终端设备'];
    const rows = filtered.map((v) => [
      formatLocalDateTime(v.createdAtIso).text,
      v.isAdminDevice || v.eventType === 'admin_login' ? '[管理员本机]' : '外部访客',
      v.ipAddress,
      v.visitorId,
      v.country,
      v.city,
      v.sourceLabel,
      v.referrerUrl,
      EVENT_META[v.eventType]?.label || v.eventType,
      v.targetCode,
      v.pagePath,
      v.deviceType,
    ]);
    exportCsv(`kalmacoustics-visitors-${todayIso()}.csv`, headers, rows);
    showToast(`已导出 ${filtered.length} 条访客日志 CSV`);
  });

  container.querySelectorAll('[data-vmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.mode = btn.dataset.vmode;
      rerender();
    });
  });

  container.querySelectorAll('[data-vprof]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = filteredProfiles.find((p) => p.key === btn.dataset.vprof);
      if (target) openVisitorProfileDrawer(target, { navigate });
    });
  });

  container.querySelector('#vf-scope')?.addEventListener('change', (e) => {
    viewState.scope = e.target.value;
    rerender();
  });
  container.querySelector('#vf-event')?.addEventListener('change', (e) => {
    viewState.eventFilter = e.target.value;
    rerender();
  });
  container.querySelector('#vf-kw')?.addEventListener('input', (e) => {
    viewState.keyword = e.target.value;
    const pos = e.target.selectionStart;
    rerender();
    const inp = container.querySelector('#vf-kw');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });
  container.querySelector('#vf-admin-flag')?.addEventListener('change', (e) => {
    markCurrentDeviceAsAdmin(e.target.checked);
    showToast(
      e.target.checked
        ? '已开启：当前浏览器访问官网将自动标为 [管理员本机]'
        : '已临时关闭：当前浏览器访问官网将模拟“外部访客”记录'
    );
  });

  container.querySelectorAll('[data-copy-ref]').forEach((btn) => {
    btn.addEventListener('click', () => {
      copyText(btn.dataset.copyRef, '已复制完整跳转来源链接');
    });
  });

  container.querySelectorAll('[data-vdel]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await deleteVisitorLog(btn.dataset.vdel);
        showToast('已删除该条访问记录');
      } catch (err) {
        showToast(`删除失败：${err.message}`, 4000);
      }
    });
  });

  // 列表内自动静默反查前 12 个公网 IP 的网络/机构归属，一眼区分「机房探针」与「真实企业/宽带」
  const inlineIpEls = Array.from(container.querySelectorAll('[data-ip-inline]'));
  const uniquePublicIps = Array.from(
    new Set(
      inlineIpEls
        .map((el) => el.dataset.ipInline)
        .filter((ip) => ip && !/127\.0\.0\.1|::1|本地|未知/.test(ip))
    )
  ).slice(0, 12);

  uniquePublicIps.forEach((ip) => {
    lookupIpOrganization(ip).then((intel) => {
      if (!intel || !intel.ok || intel.isLocal) return;
      container.querySelectorAll(`[data-ip-inline="${CSS.escape(ip)}"]`).forEach((el) => {
        if (intel.networkType === 'scanner' || intel.networkType === 'cloud') {
          el.innerHTML = `<span class="adm-badge adm-badge-red" style="font-size:10.5px;padding:1px 7px;">机房/扫描探针</span> <span style="font-family:var(--font-mono);">${escapeHtml(intel.org.slice(0, 32))}</span>`;
        } else if (intel.networkType === 'corporate') {
          el.innerHTML = `<span class="adm-badge adm-badge-gold" style="font-size:10.5px;padding:1px 7px;">企业/机构专线</span> <strong style="color:#5c4720;">${escapeHtml(intel.org.slice(0, 32))}</strong>`;
        } else {
          el.innerHTML = `<span style="color:var(--nordic-muted);">宽带/移动网：${escapeHtml(intel.org.slice(0, 30))}</span>`;
        }
      });
    });
  });
}
