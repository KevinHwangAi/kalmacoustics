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
  copyText,
  exportCsv,
  confirmDialog,
  showToast,
} from '../utils.js';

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

export const EVENT_META = {
  page_view: { label: '进站访问', badge: 'adm-badge-blue' },
  view_product: { label: '查看单品', badge: 'adm-badge-gold' },
  view_walls: { label: '查看四级墙体', badge: 'adm-badge-gray' },
  view_factory: { label: '查看工厂环境', badge: 'adm-badge-gray' },
  view_space: { label: '查看商用场景', badge: 'adm-badge-gray' },
  download_pdf: { label: '下载 2026 PDF', badge: 'adm-badge-dark' },
  open_quote: { label: '打开询盘框', badge: 'adm-badge-gold' },
  submit_quote: { label: '提交 B2B 询盘', badge: 'adm-badge-green' },
  click_email: { label: '点击邮箱发信', badge: 'adm-badge-green' },
  admin_login: { label: '登录管理后台', badge: 'adm-badge-red' },
};

const viewState = {
  scope: 'all', // 'all' | 'external' | 'admin'
  eventFilter: 'all',
  keyword: '',
};

function formatLocalDateTime(iso) {
  if (!iso) return { day: '', text: '—' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '', text: String(iso).slice(0, 19) };
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return {
    day: `${y}-${m}-${day}`,
    text: `${m}-${day} ${hh}:${mm}:${ss}`,
  };
}

export function renderVisitors(container, { setTopActions }) {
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
  const externalRefCount = externalLogs.filter((v) => !/直接/.test(v.sourceLabel)).length;
  const highIntentCount = externalLogs.filter((v) =>
    ['download_pdf', 'open_quote', 'submit_quote', 'click_email'].includes(v.eventType)
  ).length;

  // 统计跳转来源分布（默认按外部客户统计；若尚无外部客户则按当前筛选集展示）
  const statBase = externalLogs.length > 0 ? externalLogs : allLogs;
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
      if (!['open_quote', 'submit_quote', 'click_email'].includes(v.eventType)) return false;
    } else if (viewState.eventFilter !== 'all' && v.eventType !== viewState.eventFilter) {
      return false;
    }

    if (kw) {
      const hay = `${v.ipAddress} ${v.country} ${v.city} ${v.sourceLabel} ${v.referrerUrl} ${v.targetCode} ${v.pagePath} ${v.visitorId} ${v.deviceType}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const deviceAdminFlag = isCurrentDeviceAdmin();

  container.innerHTML = `
    <div class="adm-kpi-grid">
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">今日外部访客（独立 IP）</span>
        <strong class="adm-kpi-value" style="color:#146c43;">${todayExternalIps}</strong>
        <span class="adm-kpi-hint">今日外部动作 ${todayExternalLogs.length} 次 · 已排除本机</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">累计外部客户（独立 IP）</span>
        <strong class="adm-kpi-value">${totalExternalIps}</strong>
        <span class="adm-kpi-hint">外部总浏览 ${externalLogs.length} 次 · 本机记录 ${adminLogsCount} 次</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">外部网站 / 广告跳转进站</span>
        <strong class="adm-kpi-value">${externalRefCount}</strong>
        <span class="adm-kpi-hint">含 FB/IG 广告、Google、WhatsApp 与外链</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">高意向动作（下 PDF / 点询盘）</span>
        <strong class="adm-kpi-value" style="color:#826227;">${highIntentCount}</strong>
        <span class="adm-kpi-hint">下载画册、打开或提交 4 步询盘</span>
      </div>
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

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <select id="vf-scope" class="adm-select">
          <option value="all" ${viewState.scope === 'all' ? 'selected' : ''}>全部记录 · 含 [管理员本机] (${allLogs.length})</option>
          <option value="external" ${viewState.scope === 'external' ? 'selected' : ''}>仅看外部真实客户 (${externalLogs.length})</option>
          <option value="admin" ${viewState.scope === 'admin' ? 'selected' : ''}>仅看 [管理员本机] / 后台登录 (${allLogs.length - externalLogs.length})</option>
        </select>

        <select id="vf-event" class="adm-select">
          <option value="all" ${viewState.eventFilter === 'all' ? 'selected' : ''}>全部站内动作</option>
          <option value="page_view" ${viewState.eventFilter === 'page_view' ? 'selected' : ''}>进站访问</option>
          <option value="view_product" ${viewState.eventFilter === 'view_product' ? 'selected' : ''}>查看单品详情</option>
          <option value="download_pdf" ${viewState.eventFilter === 'download_pdf' ? 'selected' : ''}>下载 2026 PDF</option>
          <option value="quote" ${viewState.eventFilter === 'quote' ? 'selected' : ''}>打开 / 提交询盘</option>
          <option value="admin_login" ${viewState.eventFilter === 'admin_login' ? 'selected' : ''}>后台登录 IP 审计</option>
        </select>

        <input id="vf-kw" class="adm-input adm-search" placeholder="搜 IP、国家、来源网址、产品型号..." value="${escapeHtml(viewState.keyword)}" />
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
        filtered.length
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

  const rerender = () => renderVisitors(container, { setTopActions });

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
}
