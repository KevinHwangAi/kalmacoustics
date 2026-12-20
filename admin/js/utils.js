/**
 * 管理后台通用工具集：XSS 转义、路径解析、自定义抽屉/弹窗/Toast、CSV/JSON 导出、图片压缩
 */

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 将前台根路径（./assets/...）统一解析为站点根相对路径（/assets/...），
 * 确保访问 /admin、/admin/ 或 /admin/index.html 时图片都能准确加载。
 */
export function resolveAssetUrl(src) {
  const s = String(src || '').trim();
  if (!s) return '';
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:')) {
    return s;
  }
  if (s.startsWith('../')) {
    return `/${s.slice(3).replace(/^\/+/, '')}`;
  }
  if (s.startsWith('./')) {
    return `/${s.slice(2).replace(/^\/+/, '')}`;
  }
  return `/${s.replace(/^\/+/, '')}`;
}

export function slugify(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(iso) {
  if (!iso) return '—';
  return String(iso).slice(0, 10);
}

export function buildWaLink(phoneRaw, message = '') {
  const digits = String(phoneRaw || '').replace(/\D+/g, '');
  if (!digits) return '';
  const query = message ? `?text=${encodeURIComponent(message.trim())}` : '';
  return `https://wa.me/${digits}${query}`;
}

export function showToast(msg, duration = 2800) {
  const host = document.getElementById('adm-toast-host');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'adm-toast';
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

export async function copyText(text, successMsg = '已复制到剪贴板') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(successMsg);
  }
}

export function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportCsv(filename, headers, rows) {
  const escapeCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escapeCell).join(',')];
  rows.forEach((r) => lines.push(r.map(escapeCell).join(',')));
  // 加 UTF-8 BOM 防止 Excel 打开中文乱码
  downloadTextFile(filename, `\uFEFF${lines.join('\r\n')}`, 'text/csv;charset=utf-8');
}

/**
 * 将本地上传图片压缩为轻量 JPEG DataURL，避免撑爆浏览器 localStorage 额度。
 */
export function compressImageFile(file, maxWidth = 960, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片格式无法解析'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* 自定义滑出抽屉 */
export function openDrawer({ eyebrow = '编辑', title = '', bodyHtml = '', footHtml = '', onMount }) {
  const backdrop = document.getElementById('adm-drawer-backdrop');
  const eyebrowEl = document.getElementById('adm-drawer-eyebrow');
  const titleEl = document.getElementById('adm-drawer-title');
  const bodyEl = document.getElementById('adm-drawer-body');
  const footEl = document.getElementById('adm-drawer-foot');
  if (!backdrop || !bodyEl || !footEl) return;

  eyebrowEl.textContent = eyebrow;
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footEl.innerHTML = footHtml;

  backdrop.classList.add('is-open');
  if (typeof onMount === 'function') {
    onMount({ bodyEl, footEl, close: closeDrawer });
  }
}

export function closeDrawer() {
  const backdrop = document.getElementById('adm-drawer-backdrop');
  if (backdrop) backdrop.classList.remove('is-open');
}

/* 自定义确认弹窗（替代浏览器原生 confirm / alert） */
export function confirmDialog({ title, message, confirmLabel = '确认执行', cancelLabel = '取消', danger = false }) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('adm-modal-backdrop');
    const modal = document.getElementById('adm-modal');
    if (!backdrop || !modal) {
      resolve(false);
      return;
    }

    modal.innerHTML = `
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <div class="adm-modal-actions">
        <button type="button" class="adm-btn adm-btn-ghost" data-act="cancel">${escapeHtml(cancelLabel)}</button>
        <button type="button" class="adm-btn ${danger ? 'adm-btn-danger' : 'adm-btn-primary'}" data-act="ok">${escapeHtml(confirmLabel)}</button>
      </div>
    `;
    backdrop.classList.add('is-open');

    const cleanup = (result) => {
      backdrop.classList.remove('is-open');
      modal.innerHTML = '';
      backdrop.removeEventListener('click', onBackdrop);
      resolve(result);
    };

    const onBackdrop = (e) => {
      if (e.target === backdrop) cleanup(false);
    };

    backdrop.addEventListener('click', onBackdrop);
    modal.querySelector('[data-act="cancel"]').addEventListener('click', () => cleanup(false));
    modal.querySelector('[data-act="ok"]').addEventListener('click', () => cleanup(true));
  });
}

export function alertDialog({ title, message, okLabel = '知道了' }) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('adm-modal-backdrop');
    const modal = document.getElementById('adm-modal');
    if (!backdrop || !modal) {
      resolve();
      return;
    }
    modal.innerHTML = `
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
      <div class="adm-modal-actions">
        <button type="button" class="adm-btn adm-btn-primary" data-act="ok">${escapeHtml(okLabel)}</button>
      </div>
    `;
    backdrop.classList.add('is-open');
    modal.querySelector('[data-act="ok"]').addEventListener('click', () => {
      backdrop.classList.remove('is-open');
      modal.innerHTML = '';
      resolve();
    });
  });
}
