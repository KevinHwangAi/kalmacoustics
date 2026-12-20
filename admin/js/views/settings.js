/**
 * 站点全局配置与备份导出中心
 */
import {
  getState,
  updateSettings,
  exportStateJson,
  importStateJson,
  resetToSeed,
  uploadCloudAsset,
} from '../store.js';
import {
  escapeHtml,
  resolveAssetUrl,
  todayIso,
  copyText,
  downloadTextFile,
  confirmDialog,
  showToast,
} from '../utils.js';

function buildSiteConfigSnippet(s) {
  return `// 由 KalmAcoustics 本地后台导出（可覆盖至 js/data/site-config.js 中 SITE_CONFIG 对象）
export const SITE_CONFIG = {
  parentBrand: '${s.parentBrand}',
  domain: '${s.domain}',
  whatsappNumberRaw: '${s.whatsappNumberRaw}',
  whatsappDisplay: '${s.whatsappDisplay}',
  generalEmail: '${s.generalEmail}',
  directorEmail: '${s.directorEmail}',
  contactPerson: '${s.contactPerson}',
  factoryBase: '${s.factoryBase}',
  productionLeadTime: '${s.productionLeadTime}',
  catalogPdfUrl: '${s.catalogPdfUrl}',
  metaPixelId: '${s.metaPixelId || ''}',
  googleTagId: '${s.googleTagId || ''}',
  googleAdsSendTo: '${s.googleAdsSendTo || ''}',
};`;
}

export function renderSettings(container, { setTopActions }) {
  const state = getState();
  const s = state.settings;

  setTopActions(`
    <button type="button" class="adm-btn adm-btn-gold" id="st-save-top">保存全局配置</button>
  `);

  container.innerHTML = `
    <div class="adm-notice" style="background:#eefaf3;border-color:rgba(31,143,95,0.3);color:#145337;">
      <span>
        <strong style="color:#0f3f29;">Supabase 云端架构：</strong>
        PostgreSQL（<code>wbhtriawmyermoecktst.supabase.co</code>）+ Storage 存储桶（<code>kalm-media</code>）· 保存配置后前台官网将自动读取最新号码、邮箱与画册链接。
      </span>
    </div>

    <div class="adm-grid-equal">
      <section class="adm-panel">
        <div class="adm-panel-head">
          <div>
            <h2 class="adm-panel-title">母品牌与外贸联系方式</h2>
            <p class="adm-panel-sub">统一管理全站所有系列共用的域名、WhatsApp 与双企业邮箱</p>
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>母品牌名称</label>
            <input id="st-brand" class="adm-input" value="${escapeHtml(s.parentBrand)}" />
          </div>
          <div class="adm-field">
            <label>官方主域名</label>
            <input id="st-domain" class="adm-input" value="${escapeHtml(s.domain)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>WhatsApp 号码（纯数字含区号）</label>
            <input id="st-wa-raw" class="adm-input" value="${escapeHtml(s.whatsappNumberRaw)}" />
          </div>
          <div class="adm-field">
            <label>WhatsApp 展示格式</label>
            <input id="st-wa-disp" class="adm-input" value="${escapeHtml(s.whatsappDisplay)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>总询盘公共邮箱</label>
            <input id="st-mail-gen" class="adm-input" value="${escapeHtml(s.generalEmail)}" />
          </div>
          <div class="adm-field">
            <label>出口总监直联邮箱</label>
            <input id="st-mail-dir" class="adm-input" value="${escapeHtml(s.directorEmail)}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>负责人姓名</label>
            <input id="st-person" class="adm-input" value="${escapeHtml(s.contactPerson)}" />
          </div>
          <div class="adm-field">
            <label>Meta (Facebook) Pixel ID</label>
            <input id="st-pixel" class="adm-input" placeholder="留空表示暂未启用 Meta 像素" value="${escapeHtml(s.metaPixelId || '')}" />
          </div>
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>Google Tag ID（GA4 或 Google Ads）</label>
            <input id="st-gtag" class="adm-input" placeholder="例：G-XXXXXXXXXX 或 AW-XXXXXXXXXX" value="${escapeHtml(s.googleTagId || '')}" />
          </div>
          <div class="adm-field">
            <label>Google Ads 询盘转化 Send To（可选）</label>
            <input id="st-gads-sendto" class="adm-input" placeholder="例：AW-123456789/AbCdEfGh" value="${escapeHtml(s.googleAdsSendTo || '')}" />
          </div>
        </div>

        <div class="adm-field">
          <label>工厂生产基地描述</label>
          <input id="st-factory" class="adm-input" value="${escapeHtml(s.factoryBase)}" />
        </div>

        <div class="adm-form-row">
          <div class="adm-field">
            <label>默认交货周期</label>
            <input id="st-lead" class="adm-input" value="${escapeHtml(s.productionLeadTime)}" />
          </div>
          <div class="adm-field">
            <label>默认 2026 PDF 画册路径（支持直传新版 PDF）</label>
            <div style="display:flex;gap:6px;align-items:center;">
              <input id="st-pdf" class="adm-input" style="flex:1;" value="${escapeHtml(s.catalogPdfUrl)}" />
              <label class="adm-btn adm-btn-sm adm-btn-ghost" style="cursor:pointer;">
                上传 PDF
                <input type="file" accept="application/pdf" id="st-pdf-file" style="display:none;" />
              </label>
            </div>
          </div>
        </div>

        <button type="button" class="adm-btn adm-btn-primary" id="st-save-btn">保存全局配置</button>
      </section>

      <section class="adm-panel" style="display:flex;flex-direction:column;gap:14px;">
        <div class="adm-panel-head" style="margin-bottom:0;">
          <div>
            <h2 class="adm-panel-title">数据备份、导入与配置导出</h2>
            <p class="adm-panel-sub">方便换电脑同步或将修改导出回独立站源码</p>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="adm-btn adm-btn-primary" id="st-export-json">下载全站 JSON 备份</button>
          <label class="adm-btn adm-btn-ghost" style="cursor:pointer;">
            导入 JSON 备份
            <input type="file" accept="application/json" id="st-import-file" style="display:none;" />
          </label>
          <button type="button" class="adm-btn adm-btn-danger" id="st-reset">重写初始 7 款产品</button>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:12.5px;">前台 site-config.js 同步片段预览</strong>
            <button type="button" class="adm-btn adm-btn-sm adm-btn-ghost" id="st-copy-cfg">复制代码</button>
          </div>
          <pre class="adm-code-box" id="st-code-preview">${escapeHtml(buildSiteConfigSnippet(s))}</pre>
        </div>

        <div style="border-top:1px solid var(--nordic-border);padding-top:12px;">
          <strong style="font-size:12.5px;display:block;margin-bottom:6px;">四级声学墙体配置参考</strong>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${(s.wallTiersSummary || [])
              .map((t) => `<span class="adm-badge adm-badge-gray">${escapeHtml(t.shortChip || t.name)}</span>`)
              .join('')}
          </div>
        </div>
      </section>
    </div>

    <section class="adm-panel">
      <div class="adm-panel-head">
        <div>
          <h2 class="adm-panel-title">源头工厂环境图库（6 张 4:3 实景比例图）</h2>
          <p class="adm-panel-sub">供所有产品系列共用，提升 B2B 买家工厂信任感</p>
        </div>
      </div>
      <div class="adm-factory-grid">
        ${(s.factoryPhotos || [])
          .map(
            (fp, i) => `
          <div class="adm-factory-item">
            <img src="${escapeHtml(resolveAssetUrl(fp.src))}" alt="${escapeHtml(fp.title)}" loading="lazy" />
            <div class="adm-factory-item-meta">
              <strong style="font-size:12px;">${escapeHtml(fp.step)}</strong>
              <input class="adm-input" style="padding:5px 8px;font-size:12px;" data-fp-title="${i}" value="${escapeHtml(fp.title)}" />
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    </section>
  `;

  const handleSave = async () => {
    const photos = (s.factoryPhotos || []).map((fp, i) => {
      const inp = container.querySelector(`[data-fp-title="${i}"]`);
      return { ...fp, title: inp ? inp.value.trim() : fp.title };
    });

    const nextSettings = {
      parentBrand: container.querySelector('#st-brand').value.trim() || 'KalmAcoustics',
      domain: container.querySelector('#st-domain').value.trim() || 'kalmacoustics.com',
      whatsappNumberRaw: container.querySelector('#st-wa-raw').value.replace(/\D+/g, ''),
      whatsappDisplay: container.querySelector('#st-wa-disp').value.trim(),
      generalEmail: container.querySelector('#st-mail-gen').value.trim(),
      directorEmail: container.querySelector('#st-mail-dir').value.trim(),
      contactPerson: container.querySelector('#st-person').value.trim(),
      metaPixelId: container.querySelector('#st-pixel').value.trim(),
      googleTagId: container.querySelector('#st-gtag').value.trim(),
      googleAdsSendTo: container.querySelector('#st-gads-sendto').value.trim(),
      factoryBase: container.querySelector('#st-factory').value.trim(),
      productionLeadTime: container.querySelector('#st-lead').value.trim(),
      catalogPdfUrl: container.querySelector('#st-pdf').value.trim(),
      factoryPhotos: photos,
    };

    try {
      const res = await updateSettings(nextSettings);
      if (res?.googleColumnsMissing && (nextSettings.googleTagId || nextSettings.googleAdsSendTo)) {
        showToast(
          '基础配置已保存；如需云端持久化 Google Tag 字段，请在 Supabase 运行 supabase/add_google_tag.sql',
          5200
        );
      } else {
        showToast('全局站点配置已同步保存至 Supabase 云端');
      }
    } catch (err) {
      showToast(`保存失败：${err.message}`, 4200);
    }
  };

  container.querySelector('#st-pdf-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast('正在上传新版 PDF 画册到 Supabase 云存储...');
    try {
      const url = await uploadCloudAsset(file, 'catalogs');
      container.querySelector('#st-pdf').value = url;
      showToast('PDF 上传完成，请点击“保存全局配置”使其生效');
    } catch (err) {
      showToast(`PDF 上传失败：${err.message}`, 4200);
    }
  });

  document.getElementById('st-save-top')?.addEventListener('click', handleSave);
  container.querySelector('#st-save-btn')?.addEventListener('click', handleSave);
  container.querySelector('#st-copy-cfg')?.addEventListener('click', () => {
    copyText(buildSiteConfigSnippet(getState().settings), '已复制 site-config.js 片段');
  });
  container.querySelector('#st-export-json')?.addEventListener('click', () => {
    downloadTextFile(
      `kalmacoustics-admin-backup-${todayIso()}.json`,
      exportStateJson(),
      'application/json;charset=utf-8'
    );
    showToast('已下载全站 JSON 备份文件');
  });
  container.querySelector('#st-import-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await importStateJson(String(reader.result || ''));
        showToast('备份已成功导入至 Supabase 云端');
      } catch (err) {
        showToast(`导入失败：${err.message}`, 4000);
      }
    };
    reader.readAsText(file, 'utf-8');
  });
  container.querySelector('#st-reset')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: '同步初始产品与全局配置到云端',
      message: '将把源码内置的 2 个初始系列、7 款真实静音舱与全局配置重新写入 Supabase（不会删除已有的真实客户询盘）。确定继续？',
      confirmLabel: '确认同步',
      danger: true,
    });
    if (!ok) return;
    try {
      await resetToSeed();
      showToast('已将初始产品与配置同步至云端');
    } catch (err) {
      showToast(`同步失败：${err.message}`, 4200);
    }
  });
}
