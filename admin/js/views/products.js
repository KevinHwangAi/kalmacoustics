/**
 * 产品与扩品 CMS 视图
 * 支持多系列筛选、动态规格键值对（兼容静音舱与吸音板/隔音板）、场景/实拍图上传与预览、单品深链接复制
 */
import { getState, upsertProduct, deleteProduct, duplicateProduct, uploadCloudAsset } from '../store.js';
import { SPEC_PRESETS } from '../seed.js';
import {
  escapeHtml,
  resolveAssetUrl,
  slugify,
  copyText,
  openDrawer,
  confirmDialog,
  showToast,
} from '../utils.js';

const viewState = {
  seriesId: 'all',
  status: 'all',
  keyword: '',
  mode: 'grid', // 'grid' | 'table'
};

export function renderProducts(container, { params, setTopActions }) {
  if (params?.seriesId) {
    viewState.seriesId = params.seriesId;
  }

  const state = getState();
  const seriesMap = new Map(state.series.map((s) => [s.id, s]));

  setTopActions(`
    <button type="button" class="adm-btn adm-btn-gold" id="btn-add-prod">+ 新增产品 / 扩品</button>
  `);

  const openProductEditor = (existing = null) => {
    const isNew = !existing;
    const defaultSeriesId = viewState.seriesId !== 'all' ? viewState.seriesId : state.series[0]?.id || 'kalmspace';
    const item = existing
      ? JSON.parse(JSON.stringify(existing))
      : {
          id: '',
          seriesId: defaultSeriesId,
          code: '',
          category: '',
          badge: '',
          name: '',
          subtitle: '',
          moq: '',
          featured: false,
          status: 'draft',
          sortOrder: state.products.length + 1,
          scenePhoto: '',
          realPhotos: [],
          highlights: [''],
          specs: JSON.parse(JSON.stringify(SPEC_PRESETS[defaultSeriesId] || SPEC_PRESETS.default)),
        };

    const renderDynamicRows = (bodyEl) => {
      const specHost = bodyEl.querySelector('#pr-specs-host');
      specHost.innerHTML = (item.specs || [])
        .map(
          (sp, i) => `
          <div class="adm-kv-row" data-sp-idx="${i}">
            <input class="adm-input" data-sp-k value="${escapeHtml(sp.key)}" placeholder="参数名（如：厚度 / 外径）" />
            <input class="adm-input" data-sp-v value="${escapeHtml(sp.value)}" placeholder="参数值（如：12mm / NRC 0.85）" />
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-sp-del="${i}">删</button>
          </div>
        `
        )
        .join('');

      specHost.querySelectorAll('[data-sp-k]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.closest('[data-sp-idx]').dataset.spIdx);
          item.specs[idx].key = inp.value;
        });
      });
      specHost.querySelectorAll('[data-sp-v]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.closest('[data-sp-idx]').dataset.spIdx);
          item.specs[idx].value = inp.value;
        });
      });
      specHost.querySelectorAll('[data-sp-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          item.specs.splice(Number(btn.dataset.spDel), 1);
          renderDynamicRows(bodyEl);
        });
      });

      const realHost = bodyEl.querySelector('#pr-reals-host');
      realHost.innerHTML = (item.realPhotos || [])
        .map(
          (rp, i) => `
          <div class="adm-img-row" data-rp-idx="${i}">
            ${
              rp.src
                ? `<img src="${escapeHtml(resolveAssetUrl(rp.src))}" class="adm-row-thumb" style="width:44px;height:44px;" alt="" />`
                : `<div class="adm-row-thumb" style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;font-size:10px;color:#888;">无图</div>`
            }
            <input class="adm-input" data-rp-src value="${escapeHtml(rp.src)}" placeholder="./assets/... 或图片 URL" />
            <input class="adm-input" data-rp-lbl value="${escapeHtml(rp.label)}" placeholder="实拍图说明" />
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-rp-del="${i}">删</button>
          </div>
        `
        )
        .join('');

      realHost.querySelectorAll('[data-rp-src]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.closest('[data-rp-idx]').dataset.rpIdx);
          item.realPhotos[idx].src = inp.value;
        });
      });
      realHost.querySelectorAll('[data-rp-lbl]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const idx = Number(inp.closest('[data-rp-idx]').dataset.rpIdx);
          item.realPhotos[idx].label = inp.value;
        });
      });
      realHost.querySelectorAll('[data-rp-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          item.realPhotos.splice(Number(btn.dataset.rpDel), 1);
          renderDynamicRows(bodyEl);
        });
      });
    };

    openDrawer({
      eyebrow: isNew ? '新增 SKU 产品' : `编辑产品 · ${item.code}`,
      title: isNew ? '录入静音舱 / 吸音板 / 隔音板' : item.name,
      bodyHtml: `
        <div class="adm-form-row">
          <div class="adm-field">
            <label>所属系列 *</label>
            <select id="pr-series" class="adm-select">
              ${state.series
                .map((s) => `<option value="${escapeHtml(s.id)}" ${item.seriesId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}（${escapeHtml(s.categoryLabel)}）</option>`)
                .join('')}
            </select>
          </div>
          <div class="adm-field">
            <label>型号编码（SKU） *</label>
            <input id="pr-code" class="adm-input" placeholder="如：KS-L / KD-SLAT-01" value="${escapeHtml(item.code)}" />
          </div>
        </div>

        <div class="adm-field">
          <label>产品名称 *</label>
          <input id="pr-name" class="adm-input" placeholder="如：4-Person Acoustic Meeting Pod 或 木格栅吸音板" value="${escapeHtml(item.name)}" />
        </div>

        <div class="adm-field">
          <label>副标题 / 简短卖点说明</label>
          <input id="pr-sub" class="adm-input" value="${escapeHtml(item.subtitle)}" />
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>细分分类</label>
            <input id="pr-cat" class="adm-input" placeholder="如：多人会议舱 / 吸音板 / 隔音板" value="${escapeHtml(item.category)}" />
          </div>
          <div class="adm-field">
            <label>角标标签（Badge）</label>
            <input id="pr-badge" class="adm-input" placeholder="如：Flagship 4-Person" value="${escapeHtml(item.badge)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>起订量 / B2B 供货说明（MOQ）</label>
            <input id="pr-moq" class="adm-input" placeholder="MOQ: 1 Unit / 100 sqm" value="${escapeHtml(item.moq)}" />
          </div>
          <div class="adm-field">
            <label>发布状态与排序</label>
            <div style="display:flex;gap:8px;">
              <select id="pr-status" class="adm-select" style="flex:1;">
                <option value="published" ${item.status === 'published' ? 'selected' : ''}>已上架</option>
                <option value="draft" ${item.status !== 'published' ? 'selected' : ''}>草稿隐藏</option>
              </select>
              <input id="pr-order" type="number" class="adm-input" style="width:76px;" value="${escapeHtml(item.sortOrder)}" min="1" title="排序权重" />
            </div>
          </div>
        </div>

        <div class="adm-field" style="flex-direction:row;align-items:center;gap:18px;padding:4px 0 6px;">
          <label class="adm-switch">
            <input type="checkbox" id="pr-featured" ${item.featured ? 'checked' : ''} />
            <span>设为首页精选推荐（Featured）</span>
          </label>
        </div>

        <hr style="border:none;border-top:1px solid var(--nordic-border);margin:14px 0 16px;" />

        <div class="adm-field">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <label>动态规格参数（适配静音舱 / 板材等任意品类）</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="pr-preset-pod">套用静音舱模板</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="pr-preset-panel">套用吸音板模板</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="pr-add-spec">+ 加一行</button>
            </div>
          </div>
          <div id="pr-specs-host" style="margin-top:6px;"></div>
        </div>

        <hr style="border:none;border-top:1px solid var(--nordic-border);margin:14px 0 16px;" />

        <div class="adm-field">
          <label>主场景图（路径 / URL，或直传 Supabase Storage 云存储）</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="pr-scene" class="adm-input" style="flex:1;" placeholder="./assets/products/clean/... 或云存储 URL" value="${escapeHtml(item.scenePhoto)}" />
            <label class="adm-btn adm-btn-sm adm-btn-ghost" style="cursor:pointer;">
              上传云端
              <input type="file" accept="image/*" id="pr-scene-file" style="display:none;" />
            </label>
          </div>
          <span class="adm-form-hint">上传后将直接存入 Supabase <code>kalm-media</code> 全球公开 CDN 存储桶，已上架产品同步至官网。</span>
        </div>

        <div class="adm-field">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <label>工厂 / 展厅实拍图组</label>
            <div style="display:flex;gap:6px;">
              <label class="adm-btn adm-btn-sm adm-btn-ghost" style="cursor:pointer;">
                上传实拍图
                <input type="file" accept="image/*" multiple id="pr-real-files" style="display:none;" />
              </label>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="pr-add-real">+ 手填路径</button>
            </div>
          </div>
          <div id="pr-reals-host" style="margin-top:6px;"></div>
        </div>

        <div class="adm-field">
          <label>核心卖点列表（每行一条）</label>
          <textarea id="pr-highlights" class="adm-textarea" placeholder="每行填写一条英文或中文卖点">${escapeHtml((item.highlights || []).join('\n'))}</textarea>
        </div>
      `,
      footHtml: `
        <button type="button" class="adm-btn adm-btn-ghost" data-act="cancel">取消</button>
        <button type="button" class="adm-btn adm-btn-primary" data-act="save">保存产品</button>
      `,
      onMount({ bodyEl, footEl, close }) {
        renderDynamicRows(bodyEl);

        bodyEl.querySelector('#pr-add-spec').addEventListener('click', () => {
          item.specs.push({ key: '', value: '' });
          renderDynamicRows(bodyEl);
        });
        bodyEl.querySelector('#pr-preset-pod').addEventListener('click', () => {
          item.specs = JSON.parse(JSON.stringify(SPEC_PRESETS.kalmspace));
          renderDynamicRows(bodyEl);
          showToast('已套用静音舱规格模板');
        });
        bodyEl.querySelector('#pr-preset-panel').addEventListener('click', () => {
          item.specs = JSON.parse(JSON.stringify(SPEC_PRESETS.kalmdesign));
          renderDynamicRows(bodyEl);
          showToast('已套用吸音板/隔音板规格模板');
        });
        bodyEl.querySelector('#pr-add-real').addEventListener('click', () => {
          item.realPhotos.push({ src: '', label: '' });
          renderDynamicRows(bodyEl);
        });
        bodyEl.querySelector('#pr-scene-file').addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          showToast('正在上传主场景图到 Supabase 云存储...');
          try {
            const publicUrl = await uploadCloudAsset(file, 'products');
            bodyEl.querySelector('#pr-scene').value = publicUrl;
            showToast('主场景图已上传云端并填入 URL');
          } catch (err) {
            showToast(`上传失败：${err.message}`, 4200);
          }
        });

        bodyEl.querySelector('#pr-real-files')?.addEventListener('change', async (e) => {
          const files = Array.from(e.target.files || []);
          if (!files.length) return;
          showToast(`正在上传 ${files.length} 张实拍图到云端...`);
          try {
            for (const f of files) {
              const url = await uploadCloudAsset(f, 'products/real');
              item.realPhotos.push({ src: url, label: f.name.replace(/\.[^.]+$/, '') });
            }
            renderDynamicRows(bodyEl);
            showToast('实拍图上传完成');
          } catch (err) {
            showToast(`实拍图上传失败：${err.message}`, 4200);
          }
        });

        footEl.querySelector('[data-act="cancel"]').addEventListener('click', close);
        footEl.querySelector('[data-act="save"]').addEventListener('click', async () => {
          const code = bodyEl.querySelector('#pr-code').value.trim().toUpperCase();
          const name = bodyEl.querySelector('#pr-name').value.trim();
          if (!code || !name) {
            showToast('请填写型号编码和产品名称');
            return;
          }
          const finalId = isNew ? slugify(code) || `prod-${Date.now()}` : item.id;
          if (isNew && state.products.some((p) => p.id === finalId)) {
            showToast(`产品 ID "${finalId}" 已存在，请更换型号编码`);
            return;
          }
          const highlights = bodyEl
            .querySelector('#pr-highlights')
            .value.split('\n')
            .map((s) => s.trim())
            .filter(Boolean);

          try {
            await upsertProduct({
              ...item,
              id: finalId,
              seriesId: bodyEl.querySelector('#pr-series').value,
              code,
              name,
              subtitle: bodyEl.querySelector('#pr-sub').value.trim(),
              category: bodyEl.querySelector('#pr-cat').value.trim(),
              badge: bodyEl.querySelector('#pr-badge').value.trim(),
              moq: bodyEl.querySelector('#pr-moq').value.trim(),
              status: bodyEl.querySelector('#pr-status').value,
              sortOrder: Number(bodyEl.querySelector('#pr-order').value) || 99,
              featured: bodyEl.querySelector('#pr-featured').checked,
              scenePhoto: bodyEl.querySelector('#pr-scene').value.trim(),
              realPhotos: item.realPhotos.filter((r) => r.src.trim()),
              specs: item.specs.filter((s) => s.key.trim() || s.value.trim()),
              highlights,
            });
            close();
            showToast(isNew ? `已同步新增产品：${code}` : `已同步更新产品：${code}`);
          } catch (err) {
            showToast(`保存失败：${err.message}`, 4200);
          }
        });
      },
    });
  };

  const kw = viewState.keyword.trim().toLowerCase();
  const filtered = state.products.filter((p) => {
    if (viewState.seriesId !== 'all' && p.seriesId !== viewState.seriesId) return false;
    if (viewState.status !== 'all' && p.status !== viewState.status) return false;
    if (kw) {
      const hay = `${p.code} ${p.name} ${p.subtitle} ${p.category}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const renderCards = () =>
    `<div class="adm-prod-grid">
      ${filtered
        .map((p) => {
          const sObj = seriesMap.get(p.seriesId);
          const img = resolveAssetUrl(p.scenePhoto);
          return `
          <article class="adm-prod-card">
            <div class="adm-prod-pic">
              ${
                img
                  ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" loading="lazy" />`
                  : `<div class="adm-prod-pic-placeholder">暂无场景图（点击编辑上传）</div>`
              }
              <div class="adm-prod-tags">
                <span class="adm-badge adm-badge-dark">${escapeHtml(sObj ? sObj.name : p.seriesId)}</span>
                <span class="adm-badge ${p.status === 'published' ? 'adm-badge-green' : 'adm-badge-gold'}">
                  ${p.status === 'published' ? '已上架' : '草稿'}
                </span>
              </div>
            </div>
            <div class="adm-prod-body">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="adm-prod-code">${escapeHtml(p.code)}</span>
                ${p.featured ? `<span class="adm-badge adm-badge-gold" style="font-size:10.5px;">首页精选</span>` : ''}
              </div>
              <h3 class="adm-prod-title">${escapeHtml(p.name)}</h3>
              <div style="font-size:12px;color:var(--nordic-muted);">${escapeHtml(p.category || '未分类')} · 实拍图 ${(p.realPhotos || []).length} 张</div>
              <div class="adm-prod-specs">
                ${(p.specs || [])
                  .slice(0, 3)
                  .map((sp) => `<span class="adm-spec-chip">${escapeHtml(sp.key)}: ${escapeHtml(sp.value)}</span>`)
                  .join('')}
              </div>
            </div>
            <div class="adm-prod-foot">
              <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-pedit="${escapeHtml(p.id)}">编辑</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-plink="${escapeHtml(p.id)}">复制直链</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-pdup="${escapeHtml(p.id)}">复制SKU</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-pdel="${escapeHtml(p.id)}">删</button>
            </div>
          </article>
        `;
        })
        .join('')}
    </div>`;

  const renderTable = () =>
    `<div class="adm-panel" style="padding:0;overflow:hidden;">
      <div class="adm-table-wrap">
        <table class="adm-table">
          <thead>
            <tr>
              <th>产品</th>
              <th>所属系列</th>
              <th>分类</th>
              <th>MOQ</th>
              <th>状态</th>
              <th>实拍数</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((p) => {
                const sObj = seriesMap.get(p.seriesId);
                const img = resolveAssetUrl(p.scenePhoto);
                return `
                <tr>
                  <td>
                    <div class="adm-cell-prod">
                      ${
                        img
                          ? `<img src="${escapeHtml(img)}" class="adm-row-thumb" alt="" />`
                          : `<div class="adm-row-thumb" style="display:flex;align-items:center;justify-content:center;font-size:10px;color:#888;">无图</div>`
                      }
                      <div>
                        <strong style="display:block;">${escapeHtml(p.code)} · ${escapeHtml(p.name)}</strong>
                        <span style="font-size:11.5px;color:var(--nordic-muted);">${p.featured ? '★ 首页精选 · ' : ''}${(p.specs || []).length} 项规格</span>
                      </div>
                    </div>
                  </td>
                  <td><span class="adm-badge adm-badge-dark">${escapeHtml(sObj ? sObj.name : p.seriesId)}</span></td>
                  <td>${escapeHtml(p.category || '—')}</td>
                  <td style="font-size:12px;">${escapeHtml(p.moq || '—')}</td>
                  <td>
                    <span class="adm-badge ${p.status === 'published' ? 'adm-badge-green' : 'adm-badge-gold'}">
                      ${p.status === 'published' ? '已上架' : '草稿'}
                    </span>
                  </td>
                  <td style="font-family:var(--font-mono);">${(p.realPhotos || []).length}</td>
                  <td>
                    <div class="adm-cell-actions">
                      <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-pedit="${escapeHtml(p.id)}">编辑</button>
                      <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-plink="${escapeHtml(p.id)}">直链</button>
                      <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-pdel="${escapeHtml(p.id)}">删</button>
                    </div>
                  </td>
                </tr>
              `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;

  container.innerHTML = `
    <div class="adm-toolbar">
      <div class="adm-toolbar-left">
        <select id="pf-series" class="adm-select">
          <option value="all" ${viewState.seriesId === 'all' ? 'selected' : ''}>全部系列（${state.products.length}）</option>
          ${state.series
            .map((s) => {
              const cnt = state.products.filter((p) => p.seriesId === s.id).length;
              return `<option value="${escapeHtml(s.id)}" ${viewState.seriesId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}（${cnt}）</option>`;
            })
            .join('')}
        </select>

        <select id="pf-status" class="adm-select">
          <option value="all" ${viewState.status === 'all' ? 'selected' : ''}>全部状态</option>
          <option value="published" ${viewState.status === 'published' ? 'selected' : ''}>已上架</option>
          <option value="draft" ${viewState.status === 'draft' ? 'selected' : ''}>草稿隐藏</option>
        </select>

        <input id="pf-kw" class="adm-input adm-search" placeholder="搜索型号、名称、分类..." value="${escapeHtml(viewState.keyword)}" />
      </div>

      <div class="adm-toolbar-right">
        <button type="button" class="adm-btn adm-btn-sm ${viewState.mode === 'grid' ? 'adm-btn-primary' : 'adm-btn-ghost'}" id="pf-grid">卡片</button>
        <button type="button" class="adm-btn adm-btn-sm ${viewState.mode === 'table' ? 'adm-btn-primary' : 'adm-btn-ghost'}" id="pf-table">表格</button>
      </div>
    </div>

    ${filtered.length ? (viewState.mode === 'grid' ? renderCards() : renderTable()) : `<div class="adm-panel adm-empty">当前筛选条件下没有匹配的产品。</div>`}
  `;

  const rerender = () => renderProducts(container, { params: null, setTopActions });

  document.getElementById('btn-add-prod')?.addEventListener('click', () => openProductEditor(null));
  container.querySelector('#pf-series')?.addEventListener('change', (e) => {
    viewState.seriesId = e.target.value;
    rerender();
  });
  container.querySelector('#pf-status')?.addEventListener('change', (e) => {
    viewState.status = e.target.value;
    rerender();
  });
  container.querySelector('#pf-kw')?.addEventListener('input', (e) => {
    viewState.keyword = e.target.value;
    const pos = e.target.selectionStart;
    rerender();
    const inp = container.querySelector('#pf-kw');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(pos, pos);
    }
  });
  container.querySelector('#pf-grid')?.addEventListener('click', () => {
    viewState.mode = 'grid';
    rerender();
  });
  container.querySelector('#pf-table')?.addEventListener('click', () => {
    viewState.mode = 'table';
    rerender();
  });

  container.querySelectorAll('[data-pedit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.products.find((p) => p.id === btn.dataset.pedit);
      if (target) openProductEditor(target);
    });
  });
  container.querySelectorAll('[data-plink]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.products.find((p) => p.id === btn.dataset.plink);
      if (!target) return;
      const url = `https://${state.settings.domain}/#pod=${target.id}`;
      copyText(url, `已复制单品直链：${url}`);
    });
  });
  container.querySelectorAll('[data-pdup]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const copied = await duplicateProduct(btn.dataset.pdup);
        if (copied) showToast(`已复制为云端草稿：${copied.code}`);
      } catch (err) {
        showToast(`复制失败：${err.message}`, 4200);
      }
    });
  });
  container.querySelectorAll('[data-pdel]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.products.find((p) => p.id === btn.dataset.pdel);
      if (!target) return;
      const ok = await confirmDialog({
        title: `删除产品「${target.code}」`,
        message: `确定从 Supabase 云端数据库删除 ${target.name} 吗？删除后需通过 JSON 备份恢复。`,
        confirmLabel: '确认删除',
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteProduct(target.id);
        showToast(`已从云端删除：${target.code}`);
      } catch (err) {
        showToast(`删除失败：${err.message}`, 4200);
      }
    });
  });
}
