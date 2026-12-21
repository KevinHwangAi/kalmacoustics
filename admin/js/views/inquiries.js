/**
 * B2B 询盘线索 CRM 视图
 * 严格贴合「1. 批发/零售 -> 2. 市场/量 -> 3. 使用场景 -> 4. 报价」跟进流程
 */
import {
  getState,
  upsertInquiry,
  updateInquiryStage,
  deleteInquiry,
  syncFromSupabase,
} from '../store.js';
import { INQUIRY_STAGES, FOLLOW_UP_TEMPLATES } from '../seed.js';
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

const CHANNEL_META = {
  whatsapp: { label: 'WA 正式询盘', badge: 'adm-badge-green' },
  email: { label: '邮件正式询盘', badge: 'adm-badge-blue' },
  pdf_unlock: { label: 'PDF 解锁留资', badge: 'adm-badge-gold' },
  draft: { label: '半途未发·挽回', badge: 'adm-badge-red' },
  manual: { label: '手动登记', badge: 'adm-badge-gray' },
};

const viewState = {
  stage: 'all',
  channel: 'all',
  keyword: '',
};

export function renderInquiries(container, { setTopActions }) {
  const state = getState();
  const stageMap = new Map(INQUIRY_STAGES.map((s) => [s.id, s]));

  setTopActions(`
    <button type="button" class="adm-btn adm-btn-ghost" id="inq-refresh">↻ 刷新最新询盘</button>
    <button type="button" class="adm-btn adm-btn-ghost" id="inq-export-csv">导出 CSV</button>
    <button type="button" class="adm-btn adm-btn-gold" id="inq-add">+ 手动登记线索</button>
  `);

  const openInquiryDrawer = (existing = null) => {
    const isNew = !existing;
    const item = existing
      ? JSON.parse(JSON.stringify(existing))
      : {
          id: `inq-${Date.now()}`,
          customerName: '',
          phone: '',
          email: '',
          country: '',
          city: '',
          buyerRole: '批发/经销商',
          seriesIds: ['kalmspace'],
          models: [],
          wallTier: 'Tier 02 · Standard (48mm)',
          volume: '3–9 台（商用批量）',
          scene: '写字楼/政务大厅',
          source: 'WhatsApp 进线',
          stage: 'new',
          nextFollowUp: todayIso(),
          notes: '',
          createdAt: todayIso(),
        };

    const waHref = buildWaLink(item.phone, FOLLOW_UP_TEMPLATES[0].body);

    openDrawer({
      eyebrow: isNew ? '登记新线索' : `跟进线索 · ${item.createdAt}`,
      title: isNew ? '新增 B2B 询盘记录' : item.customerName || '编辑线索',
      bodyHtml: `
        <div class="adm-form-row">
          <div class="adm-field">
            <label>客户称呼 / 公司名 *</label>
            <input id="iq-name" class="adm-input" placeholder="如：Riyadh Office Fit-Out Co." value="${escapeHtml(item.customerName)}" />
          </div>
          <div class="adm-field">
            <label>跟进阶段</label>
            <select id="iq-stage" class="adm-select">
              ${INQUIRY_STAGES.map((s) => `<option value="${s.id}" ${item.stage === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>WhatsApp / 电话</label>
            <input id="iq-phone" class="adm-input" placeholder="+966 50 ..." value="${escapeHtml(item.phone)}" />
          </div>
          <div class="adm-field">
            <label>客户邮箱</label>
            <input id="iq-email" class="adm-input" placeholder="buyer@company.com" value="${escapeHtml(item.email)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>① 买家身份（批发/总包/自用）</label>
            <select id="iq-role" class="adm-select">
              ${['批发/经销商', '装修/工程总包', '企业/机构自用', '待确认']
                .map((r) => `<option value="${r}" ${item.buyerRole === r ? 'selected' : ''}>${r}</option>`)
                .join('')}
            </select>
          </div>
          <div class="adm-field">
            <label>② 目标市场（国家 / 城市）</label>
            <div style="display:flex;gap:6px;">
              <input id="iq-country" class="adm-input" style="flex:1;" placeholder="国家" value="${escapeHtml(item.country)}" />
              <input id="iq-city" class="adm-input" style="flex:1;" placeholder="城市" value="${escapeHtml(item.city)}" />
            </div>
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>采购量级</label>
            <input id="iq-vol" class="adm-input" placeholder="如：3–9 台 / 500 sqm" value="${escapeHtml(item.volume)}" />
          </div>
          <div class="adm-field">
            <label>③ 使用场景</label>
            <input id="iq-scene" class="adm-input" placeholder="写字楼 / 医院 / 直播间 / 半户外" value="${escapeHtml(item.scene)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>意向型号（逗号分隔，可跨系列组合）</label>
            <input id="iq-models" class="adm-input" placeholder="如：KS-L, KS-ALU, KD-SLAT-01" value="${escapeHtml((item.models || []).join(', '))}" />
          </div>
          <div class="adm-field">
            <label>墙体 / 规格档位</label>
            <input id="iq-tier" class="adm-input" placeholder="Tier 02 / Full-Aluminum" value="${escapeHtml(item.wallTier)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>线索来源（广告 / 目录 / 官网）</label>
            <input id="iq-source" class="adm-input" placeholder="Meta Ads · 中东" value="${escapeHtml(item.source)}" />
          </div>
          <div class="adm-field">
            <label>下次跟进提醒日期</label>
            <input id="iq-follow" type="date" class="adm-input" value="${escapeHtml(item.nextFollowUp)}" />
          </div>
        </div>

        ${
          item.briefMessage
            ? `<div class="adm-field">
                <label>客户在官网提交的原始英文简报（渠道：${escapeHtml(item.channel || 'whatsapp')}）</label>
                <pre class="adm-code-box" style="max-height:140px;white-space:pre-wrap;">${escapeHtml(item.briefMessage)}</pre>
              </div>`
            : ''
        }

        <div class="adm-field">
          <label>跟进备注 / 报价记录</label>
          <textarea id="iq-notes" class="adm-textarea" placeholder="记录客户关切点、是否问过代理权、已发过哪版报价...">${escapeHtml(item.notes)}</textarea>
        </div>

        <div class="adm-field" style="margin-bottom:0;">
          <label>4 步“人话”英文话术快捷复制</label>
          <div class="adm-tpl-grid">
            ${FOLLOW_UP_TEMPLATES.map(
              (tpl, i) => `
              <div class="adm-tpl-card">
                <strong>${escapeHtml(tpl.title)}</strong>
                <p>${escapeHtml(tpl.body)}</p>
                <div style="display:flex;gap:6px;margin-top:auto;">
                  <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-tpl-copy="${i}">复制话术</button>
                  ${item.phone ? `<a href="${escapeHtml(buildWaLink(item.phone, tpl.body))}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-wa">发 WA</a>` : ''}
                </div>
              </div>
            `
            ).join('')}
          </div>
        </div>
      `,
      footHtml: `
        ${waHref ? `<a href="${escapeHtml(waHref)}" target="_blank" rel="noopener" class="adm-btn adm-btn-wa" style="margin-right:auto;">打开 WhatsApp 对话 ↗</a>` : ''}
        <button type="button" class="adm-btn adm-btn-ghost" data-act="cancel">取消</button>
        <button type="button" class="adm-btn adm-btn-primary" data-act="save">保存线索</button>
      `,
      onMount({ bodyEl, footEl, close }) {
        bodyEl.querySelectorAll('[data-tpl-copy]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tpl = FOLLOW_UP_TEMPLATES[Number(btn.dataset.tplCopy)];
            if (tpl) copyText(tpl.body, `已复制：${tpl.title}`);
          });
        });

        footEl.querySelector('[data-act="cancel"]').addEventListener('click', close);
        footEl.querySelector('[data-act="save"]').addEventListener('click', async () => {
          const customerName = bodyEl.querySelector('#iq-name').value.trim();
          if (!customerName) {
            showToast('请填写客户称呼或公司名');
            return;
          }
          const models = bodyEl
            .querySelector('#iq-models')
            .value.split(/[,，/\s]+/)
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean);

          const seriesIds = [];
          if (models.some((m) => m.startsWith('KS'))) seriesIds.push('kalmspace');
          if (models.some((m) => m.startsWith('KD'))) seriesIds.push('kalmdesign');
          if (!seriesIds.length) seriesIds.push('kalmspace');

          try {
            await upsertInquiry({
              ...item,
              customerName,
              stage: bodyEl.querySelector('#iq-stage').value,
              phone: bodyEl.querySelector('#iq-phone').value.trim(),
              email: bodyEl.querySelector('#iq-email').value.trim(),
              buyerRole: bodyEl.querySelector('#iq-role').value,
              country: bodyEl.querySelector('#iq-country').value.trim(),
              city: bodyEl.querySelector('#iq-city').value.trim(),
              volume: bodyEl.querySelector('#iq-vol').value.trim(),
              scene: bodyEl.querySelector('#iq-scene').value.trim(),
              models,
              seriesIds,
              wallTier: bodyEl.querySelector('#iq-tier').value.trim(),
              source: bodyEl.querySelector('#iq-source').value.trim(),
              nextFollowUp: bodyEl.querySelector('#iq-follow').value,
              notes: bodyEl.querySelector('#iq-notes').value.trim(),
            });
            close();
            showToast(isNew ? `已同步新增线索：${customerName}` : `已同步更新线索：${customerName}`);
          } catch (err) {
            showToast(`保存失败：${err.message}`, 4200);
          }
        });
      },
    });
  };

  const kw = viewState.keyword.trim().toLowerCase();
  const filtered = state.inquiries.filter((i) => {
    if (viewState.stage !== 'all' && i.stage !== viewState.stage) return false;
    if (viewState.channel !== 'all' && (i.channel || 'whatsapp') !== viewState.channel) return false;
    if (kw) {
      const hay = `${i.customerName} ${i.country} ${i.city} ${i.phone} ${i.email} ${(i.models || []).join(' ')} ${i.notes} ${i.source}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const pdfLeadsCount = state.inquiries.filter((i) => i.channel === 'pdf_unlock').length;
  const draftLeadsCount = state.inquiries.filter((i) => i.channel === 'draft').length;

  container.innerHTML = `
    <div class="adm-tabs">
      <button type="button" class="adm-tab ${viewState.stage === 'all' ? 'is-active' : ''}" data-st="all">
        全部（${state.inquiries.length}）
      </button>
      ${INQUIRY_STAGES.map((st) => {
        const cnt = state.inquiries.filter((i) => i.stage === st.id).length;
        return `<button type="button" class="adm-tab ${viewState.stage === st.id ? 'is-active' : ''}" data-st="${st.id}">${escapeHtml(st.label)}（${cnt}）</button>`;
      }).join('')}
    </div>

    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <select id="iqf-channel" class="adm-select">
          <option value="all" ${viewState.channel === 'all' ? 'selected' : ''}>全部获客渠道（${state.inquiries.length}）</option>
          <option value="whatsapp" ${viewState.channel === 'whatsapp' ? 'selected' : ''}>WhatsApp 正式提交</option>
          <option value="email" ${viewState.channel === 'email' ? 'selected' : ''}>Email 正式提交</option>
          <option value="pdf_unlock" ${viewState.channel === 'pdf_unlock' ? 'selected' : ''}>PDF 画册解锁留资（${pdfLeadsCount}）</option>
          <option value="draft" ${viewState.channel === 'draft' ? 'selected' : ''}>半途填号未发·自动挽回（${draftLeadsCount}）</option>
          <option value="manual" ${viewState.channel === 'manual' ? 'selected' : ''}>后台手动登记</option>
        </select>
        <input id="iqf-kw" class="adm-input adm-search" placeholder="搜索客户、国家、手机号、邮箱、型号..." value="${escapeHtml(viewState.keyword)}" />
      </div>
      <div class="adm-toolbar-right" style="font-size:12px;color:var(--nordic-muted);">
        共筛选出 <strong>${filtered.length}</strong> 条线索 · 含 PDF 留资 <strong>${pdfLeadsCount}</strong> 条 / 半途挽回 <strong>${draftLeadsCount}</strong> 条
      </div>
    </div>

    <div class="adm-panel" style="padding:0;overflow:hidden;">
      ${
        filtered.length
          ? `<div class="adm-table-wrap">
              <table class="adm-table">
                <thead>
                  <tr>
                    <th>客户 / 联系方式</th>
                    <th>市场与身份</th>
                    <th>意向产品 / 量级</th>
                    <th>阶段（快捷流转）</th>
                    <th>下次跟进</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered
                    .map((i) => {
                      const isPassiveLead = i.channel === 'pdf_unlock' || i.channel === 'draft';
                      const defaultTpl = isPassiveLead
                        ? FOLLOW_UP_TEMPLATES[4]?.body || FOLLOW_UP_TEMPLATES[0].body
                        : FOLLOW_UP_TEMPLATES[0].body;
                      const wa = buildWaLink(i.phone, defaultTpl);
                      const mailHref = i.email
                        ? `mailto:${encodeURIComponent(i.email)}?subject=${encodeURIComponent('KalmSpace 2026 Soundproof Pod Specifications — KalmAcoustics Factory')}&body=${encodeURIComponent(defaultTpl)}`
                        : '';
                      const st = stageMap.get(i.stage) || INQUIRY_STAGES[0];
                      const ch = CHANNEL_META[i.channel] || CHANNEL_META.whatsapp;
                      return `
                      <tr>
                        <td>
                          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span class="adm-badge ${ch.badge}" style="font-size:10.5px;">${escapeHtml(ch.label)}</span>
                            <strong>${escapeHtml(i.customerName)}</strong>
                          </div>
                          <span style="font-family:var(--font-mono);font-size:11.5px;color:#145337;display:block;margin-top:3px;font-weight:600;">
                            ${escapeHtml([i.phone, i.email].filter(Boolean).join(' · ') || '未留联系方式')}
                          </span>
                          <div style="font-size:11px;color:var(--nordic-muted);margin-top:2px;">来源：${escapeHtml(i.source || '—')}</div>
                        </td>
                        <td>
                          <div>${escapeHtml([i.city, i.country].filter(Boolean).join(', ') || '—')}</div>
                          <span class="adm-badge adm-badge-gray" style="margin-top:4px;">${escapeHtml(i.buyerRole || '待确认')}</span>
                        </td>
                        <td>
                          <div style="font-family:var(--font-mono);font-size:12px;font-weight:700;">
                            ${escapeHtml((i.models || []).join(' · ') || '待定')}
                          </div>
                          <div style="font-size:12px;color:var(--nordic-muted);margin-top:2px;">${escapeHtml(i.volume || '—')}</div>
                        </td>
                        <td>
                          <select class="adm-select" data-stage-sel="${escapeHtml(i.id)}" style="padding:5px 8px;font-size:12px;">
                            ${INQUIRY_STAGES.map((opt) => `<option value="${opt.id}" ${opt.id === i.stage ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
                          </select>
                          <div style="margin-top:4px;"><span class="adm-badge ${st.badge}" style="font-size:10.5px;">${escapeHtml(st.label)}</span></div>
                        </td>
                        <td style="font-family:var(--font-mono);font-size:12px;">${escapeHtml(i.nextFollowUp || '—')}</td>
                        <td>
                          <div class="adm-cell-actions">
                            <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-iedit="${escapeHtml(i.id)}">跟进/详情</button>
                            ${wa ? `<a href="${escapeHtml(wa)}" target="_blank" rel="noopener" class="adm-btn adm-btn-sm adm-btn-wa" title="一键带破冰话术打开 WhatsApp">WA</a>` : ''}
                            ${!wa && mailHref ? `<a href="${escapeHtml(mailHref)}" class="adm-btn adm-btn-sm adm-btn-ghost" title="一键带破冰话术发邮件">发信</a>` : ''}
                            <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-idel="${escapeHtml(i.id)}">删</button>
                          </div>
                        </td>
                      </tr>
                    `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
          : `<div class="adm-empty">当前筛选条件下没有线索记录，可点击右上角「+ 新增询盘线索」。</div>`
      }
    </div>
  `;

  const rerender = () => renderInquiries(container, { setTopActions });

  document.getElementById('inq-add')?.addEventListener('click', () => openInquiryDrawer(null));
  document.getElementById('inq-refresh')?.addEventListener('click', async () => {
    try {
      await syncFromSupabase();
      showToast('已拉取最新云端询盘记录');
    } catch (err) {
      showToast(`刷新失败：${err.message}`, 4000);
    }
  });
  document.getElementById('inq-export-csv')?.addEventListener('click', () => {
    const headers = ['日期', '客户名称', '电话/WA', '邮箱', '国家', '城市', '身份', '意向型号', '墙体规格', '采购量', '场景', '来源', '阶段', '下次跟进', '备注'];
    const rows = filtered.map((i) => [
      i.createdAt,
      i.customerName,
      i.phone,
      i.email,
      i.country,
      i.city,
      i.buyerRole,
      (i.models || []).join(' / '),
      i.wallTier,
      i.volume,
      i.scene,
      i.source,
      stageMap.get(i.stage)?.label || i.stage,
      i.nextFollowUp,
      i.notes,
    ]);
    exportCsv(`kalmacoustics-inquiries-${todayIso()}.csv`, headers, rows);
    showToast(`已导出 ${filtered.length} 条线索（CSV，支持 Excel 直接打开）`);
  });

  container.querySelectorAll('[data-st]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewState.stage = btn.dataset.st;
      rerender();
    });
  });
  container.querySelector('#iqf-channel')?.addEventListener('change', (e) => {
    viewState.channel = e.target.value;
    rerender();
  });
  container.querySelector('#iqf-kw')?.addEventListener('input', (e) => {
    viewState.keyword = e.target.value;
    const pos = e.target.selectionStart;
    rerender();
    const inp = container.querySelector('#iqf-kw');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });
  container.querySelectorAll('[data-stage-sel]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      try {
        await updateInquiryStage(sel.dataset.stageSel, sel.value);
        showToast(`已同步阶段：${stageMap.get(sel.value)?.label || sel.value}`);
      } catch (err) {
        showToast(`阶段更新失败：${err.message}`, 4200);
      }
    });
  });
  container.querySelectorAll('[data-iedit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.inquiries.find((i) => i.id === btn.dataset.iedit);
      if (target) openInquiryDrawer(target);
    });
  });
  container.querySelectorAll('[data-idel]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.inquiries.find((i) => i.id === btn.dataset.idel);
      if (!target) return;
      const ok = await confirmDialog({
        title: `删除线索「${target.customerName}」`,
        message: '确定从 Supabase 云端删除该条询盘记录吗？建议删除前先导出 CSV 备份。',
        confirmLabel: '确认删除',
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteInquiry(target.id);
        showToast('已从云端删除线索记录');
      } catch (err) {
        showToast(`删除失败：${err.message}`, 4200);
      }
    });
  });
}
