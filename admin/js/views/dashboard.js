/**
 * 数据总览看板视图
 */
import { getState, syncFromSupabase } from '../store.js';
import { INQUIRY_STAGES } from '../seed.js';
import { escapeHtml, todayIso, showToast } from '../utils.js';

export function renderDashboard(container, { navigate, setTopActions }) {
  const state = getState();
  const publishedSeries = state.series.filter((s) => s.status === 'published');
  const publishedProducts = state.products.filter((p) => p.status === 'published');
  const draftProducts = state.products.filter((p) => p.status !== 'published');
  const activeInquiries = state.inquiries.filter((i) => !['won', 'lost'].includes(i.stage));

  const today = todayIso();
  const dueFollowUps = activeInquiries
    .filter((i) => i.nextFollowUp && i.nextFollowUp <= today)
    .sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp));

  const externalVisitors = (state.visitors || []).filter(
    (v) => !v.isAdminDevice && v.eventType !== 'admin_login'
  );
  const externalUniqueIps = new Set(externalVisitors.map((v) => v.ipAddress || v.visitorId)).size;
  const adminSelfLogs = (state.visitors || []).length - externalVisitors.length;

  setTopActions(`
    <button type="button" class="adm-btn adm-btn-ghost" id="dash-go-series">+ 新增产品系列</button>
    <button type="button" class="adm-btn adm-btn-primary" id="dash-go-inq">管理询盘线索 →</button>
  `);

  // 统计各阶段询盘
  const stageCounts = INQUIRY_STAGES.map((st) => ({
    ...st,
    count: state.inquiries.filter((i) => i.stage === st.id).length,
  }));
  const maxStage = Math.max(1, ...stageCounts.map((s) => s.count));

  // 统计各型号询盘热度
  const modelMap = new Map();
  state.inquiries.forEach((inq) => {
    (inq.models || []).forEach((m) => {
      modelMap.set(m, (modelMap.get(m) || 0) + 1);
    });
  });
  const topModels = Array.from(modelMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxModel = Math.max(1, ...topModels.map((m) => m[1]));

  // 统计来源国家
  const countryMap = new Map();
  state.inquiries.forEach((inq) => {
    const key = inq.country || '未填写';
    countryMap.set(key, (countryMap.get(key) || 0) + 1);
  });
  const topCountries = Array.from(countryMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const maxCountry = Math.max(1, ...topCountries.map((c) => c[1]));

  // 统计各系列产品数
  const seriesStats = state.series.map((s) => ({
    ...s,
    total: state.products.filter((p) => p.seriesId === s.id).length,
    live: state.products.filter((p) => p.seriesId === s.id && p.status === 'published').length,
  }));

  container.innerHTML = `
    <div class="adm-notice" style="background:#eefaf3;border-color:rgba(31,143,95,0.3);color:#145337;">
      <span>
        <strong style="color:#0f3f29;">● Supabase 云端数据库已连接：</strong>
        亚太节点（<code>wbhtriawmyermoecktst</code>）· 官网客户提交 4 步询盘将实时写入此后台 · 上次同步：<strong>${escapeHtml(state.lastSyncedAt || '刚刚')}</strong>
      </span>
      <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="dash-refresh-cloud">↻ 立即刷新</button>
    </div>

    <div class="adm-kpi-grid">
      <div class="adm-kpi-card" style="cursor:pointer;" data-nav="visitors" title="点击查看访客公网 IP 与跳转来源明细">
        <span class="adm-kpi-label">外部访客（独立 IP）</span>
        <strong class="adm-kpi-value" style="color:#146c43;">${state.visitorTableMissing ? '待激活' : externalUniqueIps}</strong>
        <span class="adm-kpi-hint">${
          state.visitorTableMissing
            ? '点击进入激活访客日志表 →'
            : `外部动作 ${externalVisitors.length} 次 · 本机记录 ${adminSelfLogs} 次`
        }</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">在库 SKU 产品</span>
        <strong class="adm-kpi-value">${state.products.length}</strong>
        <span class="adm-kpi-hint">${state.series.length} 个系列（已上架 ${publishedProducts.length} 款 · 草稿 ${draftProducts.length} 款）</span>
      </div>
      <div class="adm-kpi-card" style="cursor:pointer;" data-nav="inquiries" title="点击查看正式询盘、PDF解锁留资与半途挽回线索">
        <span class="adm-kpi-label">跟进中 B2B 线索</span>
        <strong class="adm-kpi-value">${activeInquiries.length}</strong>
        <span class="adm-kpi-hint">累计 ${state.inquiries.length} 条（含 PDF 留资 ${state.inquiries.filter((i) => i.channel === 'pdf_unlock').length} · 半途挽回 ${state.inquiries.filter((i) => i.channel === 'draft').length}）</span>
      </div>
      <div class="adm-kpi-card">
        <span class="adm-kpi-label">今日待跟进提醒</span>
        <strong class="adm-kpi-value" style="color:${dueFollowUps.length ? '#b54708' : '#146c43'};">${dueFollowUps.length}</strong>
        <span class="adm-kpi-hint">统计基准日期：${today}</span>
      </div>
    </div>

    <div class="adm-grid-2">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">B2B 询盘跟进漏斗</h2>
            <p class="adm-panel-sub">严格对应「确认批发/自用 → 市场/量 → 场景 → 报价」流程</p>
          </div>
          <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-nav="inquiries">进入 CRM</button>
        </div>
        <div class="adm-bar-list">
          ${stageCounts
            .map(
              (st) => `
            <div class="adm-bar-row">
              <span class="adm-bar-label">${escapeHtml(st.label)}</span>
              <div class="adm-bar-track">
                <div class="adm-bar-fill ${st.bar}" style="width:${Math.round((st.count / maxStage) * 100)}%"></div>
              </div>
              <span class="adm-bar-num">${st.count}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">今日 / 逾期待跟进</h2>
            <p class="adm-panel-sub">点击即可跳至询盘列表回复客户</p>
          </div>
        </div>
        ${
          dueFollowUps.length
            ? `<div class="adm-todo-list">
                ${dueFollowUps
                  .slice(0, 5)
                  .map(
                    (i) => `
                  <div class="adm-todo-item">
                    <div>
                      <strong>${escapeHtml(i.customerName)}</strong>
                      <span>${escapeHtml(i.city || i.country || '未填地区')} · ${escapeHtml((i.models || []).join(' / ') || '待定型号')} · 提醒日 ${escapeHtml(i.nextFollowUp)}</span>
                    </div>
                    <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-nav="inquiries">跟进</button>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">当前没有到期或逾期跟进任务。</div>`
        }
      </section>
    </div>

    <div class="adm-grid-equal">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">热门咨询型号排行</h2>
            <p class="adm-panel-sub">基于当前询盘库统计（支持跨系列组合）</p>
          </div>
        </div>
        ${
          topModels.length
            ? `<div class="adm-bar-list">
                ${topModels
                  .map(
                    ([code, cnt]) => `
                  <div class="adm-bar-row">
                    <span class="adm-bar-label">${escapeHtml(code)}</span>
                    <div class="adm-bar-track">
                      <div class="adm-bar-fill is-gold" style="width:${Math.round((cnt / maxModel) * 100)}%"></div>
                    </div>
                    <span class="adm-bar-num">${cnt}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">暂无询盘型号数据。</div>`
        }
      </section>

      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">客户市场分布</h2>
            <p class="adm-panel-sub">用于核对 Meta 广告投放国家质量</p>
          </div>
        </div>
        ${
          topCountries.length
            ? `<div class="adm-bar-list">
                ${topCountries
                  .map(
                    ([c, cnt]) => `
                  <div class="adm-bar-row">
                    <span class="adm-bar-label">${escapeHtml(c)}</span>
                    <div class="adm-bar-track">
                      <div class="adm-bar-fill is-green" style="width:${Math.round((cnt / maxCountry) * 100)}%"></div>
                    </div>
                    <span class="adm-bar-num">${cnt}</span>
                  </div>
                `
                  )
                  .join('')}
              </div>`
            : `<div class="adm-empty">暂无国家分布数据。</div>`
        }
      </section>
    </div>

    <section class="adm-panel">
      <div class="adm-panel-head">
        <div>
          <h2 class="adm-panel-title">母品牌多系列布局（${escapeHtml(state.settings.parentBrand)}）</h2>
          <p class="adm-panel-sub">统一域名前缀：${escapeHtml(state.settings.domain)}/&lt;series-slug&gt;</p>
        </div>
        <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-nav="series">管理所有系列</button>
      </div>
      <div class="adm-table-wrap">
        <table class="adm-table" style="min-width:560px;">
          <thead>
            <tr>
              <th>系列名称</th>
              <th>访问路径</th>
              <th>品类定位</th>
              <th>状态</th>
              <th>已上架 / 总 SKU</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${seriesStats
              .map(
                (s) => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td style="font-family:var(--font-mono);font-size:12px;">/${escapeHtml(s.slug)}</td>
                <td>${escapeHtml(s.categoryLabel)}</td>
                <td>
                  <span class="adm-badge ${s.status === 'published' ? 'adm-badge-green' : 'adm-badge-gold'}">
                    ${s.status === 'published' ? '已上线' : '草稿筹备'}
                  </span>
                </td>
                <td style="font-family:var(--font-mono);">${s.live} / ${s.total}</td>
                <td>
                  <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-go-prod="${escapeHtml(s.id)}">查看产品 →</button>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('dash-go-series')?.addEventListener('click', () => navigate('series'));
  document.getElementById('dash-go-inq')?.addEventListener('click', () => navigate('inquiries'));
  document.getElementById('dash-refresh-cloud')?.addEventListener('click', async () => {
    try {
      await syncFromSupabase();
      showToast('已同步最新云端数据');
    } catch (err) {
      showToast(`同步失败：${err.message}`, 4000);
    }
  });
  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
  container.querySelectorAll('[data-go-prod]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('products', { seriesId: btn.dataset.goProd }));
  });
}
