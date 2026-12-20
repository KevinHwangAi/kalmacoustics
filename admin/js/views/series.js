/**
 * 产品系列管理视图（KalmSpace / KalmDesign / 未来任意新增声学系列）
 */
import { getState, upsertSeries, deleteSeries, uploadCloudAsset } from '../store.js';
import {
  escapeHtml,
  resolveAssetUrl,
  slugify,
  openDrawer,
  confirmDialog,
  alertDialog,
  showToast,
} from '../utils.js';

export function renderSeries(container, { navigate, setTopActions }) {
  const state = getState();

  setTopActions(`
    <button type="button" class="adm-btn adm-btn-gold" id="btn-add-series">+ 新增产品系列</button>
  `);

  const openSeriesEditor = (existing = null) => {
    const isNew = !existing;
    const item = existing || {
      id: '',
      slug: '',
      name: '',
      categoryLabel: '',
      tagline: '',
      coverImage: '',
      pdfUrl: '',
      status: 'draft',
      sortOrder: state.series.length + 1,
    };

    openDrawer({
      eyebrow: isNew ? '新增子系列' : '编辑产品系列',
      title: isNew ? '创建新的声学产品线' : item.name,
      bodyHtml: `
        <div class="adm-form-row">
          <div class="adm-field">
            <label>系列名称（对外展示） *</label>
            <input id="sr-name" class="adm-input" placeholder="如：KalmCeiling / KalmFloor" value="${escapeHtml(item.name)}" />
          </div>
          <div class="adm-field">
            <label>URL 路径标识（slug） *</label>
            <input id="sr-slug" class="adm-input" placeholder="如：kalmceiling" value="${escapeHtml(item.slug)}" ${isNew ? '' : 'readonly style="background:#f1eee8;"'} />
            <span class="adm-form-hint">访问地址：${escapeHtml(state.settings.domain)}/&lt;slug&gt;</span>
          </div>
        </div>
        <div class="adm-field">
          <label>品类中文说明 *</label>
          <input id="sr-cat" class="adm-input" placeholder="如：声学吊顶 / 静音门 / 隔音棉" value="${escapeHtml(item.categoryLabel)}" />
        </div>
        <div class="adm-field">
          <label>英文定位副标（Tagline）</label>
          <input id="sr-tag" class="adm-input" placeholder="如：Architectural Acoustic Ceiling Baffles & Clouds" value="${escapeHtml(item.tagline)}" />
        </div>
        <div class="adm-form-row">
          <div class="adm-field">
            <label>发布状态</label>
            <select id="sr-status" class="adm-select">
              <option value="published" ${item.status === 'published' ? 'selected' : ''}>已上线（前台可见）</option>
              <option value="draft" ${item.status !== 'published' ? 'selected' : ''}>草稿筹备（前台隐藏）</option>
            </select>
          </div>
          <div class="adm-field">
            <label>排序权重（数字越小越靠前）</label>
            <input id="sr-order" type="number" class="adm-input" value="${escapeHtml(item.sortOrder)}" min="1" />
          </div>
        </div>
        <div class="adm-field">
          <label>封面图路径或 URL（支持直传 Supabase 云存储）</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="sr-cover" class="adm-input" style="flex:1;" placeholder="./assets/... 或 https://..." value="${escapeHtml(item.coverImage)}" />
            <label class="adm-btn adm-btn-sm adm-btn-ghost" style="cursor:pointer;">
              上传封面
              <input type="file" accept="image/*" id="sr-cover-file" style="display:none;" />
            </label>
          </div>
        </div>
        <div class="adm-field">
          <label>专属 PDF 产品画册路径或 URL（支持直传云存储）</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="sr-pdf" class="adm-input" style="flex:1;" placeholder="./assets/docs/..." value="${escapeHtml(item.pdfUrl)}" />
            <label class="adm-btn adm-btn-sm adm-btn-ghost" style="cursor:pointer;">
              上传 PDF
              <input type="file" accept="application/pdf" id="sr-pdf-file" style="display:none;" />
            </label>
          </div>
        </div>
      `,
      footHtml: `
        <button type="button" class="adm-btn adm-btn-ghost" data-act="cancel">取消</button>
        <button type="button" class="adm-btn adm-btn-primary" data-act="save">保存系列</button>
      `,
      onMount({ bodyEl, footEl, close }) {
        const nameIn = bodyEl.querySelector('#sr-name');
        const slugIn = bodyEl.querySelector('#sr-slug');
        if (isNew) {
          nameIn.addEventListener('input', () => {
            if (!slugIn.dataset.manual) {
              slugIn.value = slugify(nameIn.value);
            }
          });
          slugIn.addEventListener('input', () => {
            slugIn.dataset.manual = '1';
          });
        }

        bodyEl.querySelector('#sr-cover-file')?.addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          showToast('正在上传封面图到 Supabase 云存储...');
          try {
            const url = await uploadCloudAsset(file, 'series');
            bodyEl.querySelector('#sr-cover').value = url;
            showToast('封面图已上传云端');
          } catch (err) {
            showToast(`上传失败：${err.message}`, 4200);
          }
        });

        bodyEl.querySelector('#sr-pdf-file')?.addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          showToast('正在上传 PDF 画册到 Supabase 云存储...');
          try {
            const url = await uploadCloudAsset(file, 'catalogs');
            bodyEl.querySelector('#sr-pdf').value = url;
            showToast('PDF 画册已上传云端');
          } catch (err) {
            showToast(`上传失败：${err.message}`, 4200);
          }
        });

        footEl.querySelector('[data-act="cancel"]').addEventListener('click', close);
        footEl.querySelector('[data-act="save"]').addEventListener('click', async () => {
          const name = nameIn.value.trim();
          const slug = slugify(slugIn.value || name);
          const categoryLabel = bodyEl.querySelector('#sr-cat').value.trim();
          if (!name || !slug) {
            showToast('请填写系列名称和 URL 路径标识');
            return;
          }
          if (isNew && state.series.some((s) => s.slug === slug || s.id === slug)) {
            showToast(`路径标识 "${slug}" 已存在，请换一个`);
            return;
          }
          try {
            await upsertSeries({
              id: isNew ? slug : item.id,
              slug: isNew ? slug : item.slug,
              name,
              categoryLabel: categoryLabel || '声学产品系列',
              tagline: bodyEl.querySelector('#sr-tag').value.trim(),
              coverImage: bodyEl.querySelector('#sr-cover').value.trim(),
              pdfUrl: bodyEl.querySelector('#sr-pdf').value.trim(),
              status: bodyEl.querySelector('#sr-status').value,
              sortOrder: Number(bodyEl.querySelector('#sr-order').value) || 99,
            });
            close();
            showToast(isNew ? `已同步新增系列：${name}` : `已同步更新系列：${name}`);
          } catch (err) {
            showToast(`保存失败：${err.message}`, 4200);
          }
        });
      },
    });
  };

  container.innerHTML = `
    <div class="adm-notice">
      <span>
        <strong>母子品牌架构：</strong>
        母品牌 <strong>${escapeHtml(state.settings.parentBrand)}</strong> 统管所有分系列页面。<strong>KalmSpace</strong> 为当前主力静音舱系列（已上线），<strong>KalmDesign</strong> 为后续隔音板/吸音板系列（草稿态），随时可新增第 3、第 4 个声学系列。
      </span>
    </div>

    <div class="adm-series-grid">
      ${state.series
        .map((s) => {
          const total = state.products.filter((p) => p.seriesId === s.id).length;
          const live = state.products.filter((p) => p.seriesId === s.id && p.status === 'published').length;
          const cover = resolveAssetUrl(s.coverImage);
          return `
          <article class="adm-series-card">
            <div class="adm-series-cover">
              ${
                cover
                  ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(s.name)}" />`
                  : `<div class="adm-series-cover-placeholder">
                      <strong>${escapeHtml(s.name.toUpperCase())}</strong>
                      <span style="font-size:11px;color:#9da5b4;">待上传系列封面</span>
                    </div>`
              }
              <span class="adm-series-status adm-badge ${s.status === 'published' ? 'adm-badge-green' : 'adm-badge-gold'}">
                ${s.status === 'published' ? '● 已上线' : '○ 草稿筹备'}
              </span>
            </div>
            <div class="adm-series-body">
              <h3>
                <span>${escapeHtml(s.name)}</span>
                <span class="adm-series-slug">/${escapeHtml(s.slug)}</span>
              </h3>
              <div style="font-size:12.5px;font-weight:600;color:var(--gold-deep);">${escapeHtml(s.categoryLabel)}</div>
              <p class="adm-series-desc">${escapeHtml(s.tagline || '暂未填写英文副标题')}</p>
              <div class="adm-series-meta">
                <span>产品数：<strong>${total}</strong>（上架 ${live}）</span>
                <span>排序：#${escapeHtml(s.sortOrder)}</span>
                <span>更新：${escapeHtml(s.updatedAt || '—')}</span>
              </div>
            </div>
            <div class="adm-series-foot">
              <button type="button" class="adm-btn adm-btn-sm adm-btn-primary" data-prod="${escapeHtml(s.id)}">管理产品</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-edit="${escapeHtml(s.id)}">编辑</button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" data-toggle="${escapeHtml(s.id)}">
                ${s.status === 'published' ? '转草稿' : '设为上线'}
              </button>
              <button type="button" class="adm-btn adm-btn-sm adm-btn-danger" data-del="${escapeHtml(s.id)}">删除</button>
            </div>
          </article>
        `;
        })
        .join('')}
    </div>
  `;

  document.getElementById('btn-add-series')?.addEventListener('click', () => openSeriesEditor(null));

  container.querySelectorAll('[data-prod]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('products', { seriesId: btn.dataset.prod }));
  });
  container.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = state.series.find((s) => s.id === btn.dataset.edit);
      if (target) openSeriesEditor(target);
    });
  });
  container.querySelectorAll('[data-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.series.find((s) => s.id === btn.dataset.toggle);
      if (!target) return;
      const next = target.status === 'published' ? 'draft' : 'published';
      try {
        await upsertSeries({ ...target, status: next });
        showToast(`${target.name} 已切换为「${next === 'published' ? '已上线' : '草稿筹备'}」`);
      } catch (err) {
        showToast(`更新失败：${err.message}`, 4200);
      }
    });
  });
  container.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = state.series.find((s) => s.id === btn.dataset.del);
      if (!target) return;
      const count = state.products.filter((p) => p.seriesId === target.id).length;
      if (count > 0) {
        await alertDialog({
          title: `无法删除「${target.name}」`,
          message: `该系列下仍有 ${count} 款产品。请先在「产品与扩品库」中删除或将它们迁移至其他系列后再试。`,
        });
        return;
      }
      const ok = await confirmDialog({
        title: `删除系列「${target.name}」`,
        message: '将从 Supabase 云端数据库永久删除该空系列。确定删除吗？',
        confirmLabel: '确认删除',
        danger: true,
      });
      if (!ok) return;
      try {
        await deleteSeries(target.id);
        showToast(`已从云端删除系列：${target.name}`);
      } catch (err) {
        await alertDialog({ title: '删除失败', message: err.message });
      }
    });
  });
}
