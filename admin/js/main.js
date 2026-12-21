/**
 * KalmAcoustics 管理后台主入口：Supabase Auth 登录门禁 + 云端数据同步 + Hash 路由
 */
import { getState, subscribe, syncFromSupabase } from './store.js';
import { closeDrawer, showToast } from './utils.js';
import {
  signInWithPassword,
  signOut,
  verifyAdminAccess,
} from '../../js/data/supabase-client.js';
import {
  markCurrentDeviceAsAdmin,
  trackVisitorEvent,
} from '../../js/data/visitor-tracker.js';
import { renderDashboard } from './views/dashboard.js';
import { renderVisitors } from './views/visitors.js';
import { renderInquiries } from './views/inquiries.js';
import { renderSeries } from './views/series.js';
import { renderProducts } from './views/products.js';
import { renderSettings } from './views/settings.js';

const ROUTES = {
  dashboard: {
    title: '数据总览',
    sub: 'KalmAcoustics 母品牌 · Supabase 云端实时运营视图',
    render: renderDashboard,
  },
  visitors: {
    title: '访客行为与客户挖掘雷达',
    sub: '监测商品点击热度、实拍查验、PDF 留资漏斗、完整轨迹回放与公网 IP 机构挖客',
    render: renderVisitors,
  },
  inquiries: {
    title: '询盘线索 CRM',
    sub: '实时接收官网 B2B 询盘 · 4 步跟进流转与 WhatsApp 一键回复',
    render: renderInquiries,
  },
  series: {
    title: '产品系列管理',
    sub: '管理 KalmSpace（静音舱）、KalmDesign（板材）及未来扩展系列',
    render: renderSeries,
  },
  products: {
    title: '产品与扩品库',
    sub: '云端产品上架、动态规格参数、Supabase Storage 图片直传与单品直链',
    render: renderProducts,
  },
  settings: {
    title: '站点配置与备份',
    sub: '母品牌联系方式、双企业邮箱、Meta Pixel、工厂图库与云端 JSON 备份',
    render: renderSettings,
  },
};

let currentRoute = 'dashboard';
let pendingParams = null;

function updateBadges() {
  const s = getState();
  const activeInq = s.inquiries.filter((i) => !['won', 'lost'].includes(i.stage)).length;
  const externalIps = new Set(
    (s.visitors || [])
      .filter((v) => !v.isAdminDevice && v.eventType !== 'admin_login')
      .map((v) => v.ipAddress || v.visitorId)
  ).size;
  const visBadge = document.getElementById('nav-badge-visitors');
  const inqBadge = document.getElementById('nav-badge-inquiries');
  const srBadge = document.getElementById('nav-badge-series');
  const prBadge = document.getElementById('nav-badge-products');
  if (visBadge) visBadge.textContent = String(externalIps);
  if (inqBadge) inqBadge.textContent = String(activeInq);
  if (srBadge) srBadge.textContent = String(s.series.length);
  if (prBadge) prBadge.textContent = String(s.products.length);
}

function closeMobileSidebar() {
  document.getElementById('adm-sidebar')?.classList.remove('is-open');
  document.getElementById('adm-sidebar-backdrop')?.classList.remove('is-open');
}

function renderActiveRoute() {
  const appEl = document.getElementById('adm-app');
  if (!appEl || appEl.style.display === 'none') return;

  const meta = ROUTES[currentRoute] || ROUTES.dashboard;
  const titleEl = document.getElementById('adm-page-title');
  const subEl = document.getElementById('adm-page-sub');
  const contentEl = document.getElementById('adm-content');
  const actionsEl = document.getElementById('adm-topbar-actions');
  if (!contentEl || !actionsEl) return;

  titleEl.textContent = meta.title;
  subEl.textContent = meta.sub;
  actionsEl.innerHTML = '';

  document.querySelectorAll('#adm-nav .adm-nav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.route === currentRoute);
  });

  updateBadges();
  const params = pendingParams;
  pendingParams = null;
  meta.render(contentEl, {
    params,
    navigate,
    setTopActions(html) {
      actionsEl.innerHTML = html;
    },
  });
}

function navigate(route, params = null) {
  const next = ROUTES[route] ? route : 'dashboard';
  currentRoute = next;
  pendingParams = params;
  if (window.location.hash !== `#${next}`) {
    history.replaceState(null, '', `#${next}`);
  }
  closeMobileSidebar();
  renderActiveRoute();
}

function showAuthError(msg) {
  const errEl = document.getElementById('adm-auth-error');
  if (!errEl) return;
  if (!msg) {
    errEl.style.display = 'none';
    errEl.textContent = '';
  } else {
    errEl.style.display = 'block';
    errEl.textContent = msg;
  }
}

async function enterAuthenticatedConsole(adminEmail) {
  // 登录过后台的设备自动持久打上 [管理员本机] 标记
  if (localStorage.getItem('kalmacoustics_admin_device_v1') === null) {
    markCurrentDeviceAsAdmin(true);
  }
  const authScreen = document.getElementById('adm-auth-screen');
  const appEl = document.getElementById('adm-app');
  const emailEl = document.getElementById('adm-admin-email');

  if (emailEl) emailEl.textContent = adminEmail || 'Supabase 已连接';
  if (authScreen) authScreen.style.display = 'none';
  if (appEl) appEl.style.display = 'flex';

  try {
    await syncFromSupabase();
  } catch (err) {
    showToast(`拉取云端数据异常：${err.message}`, 4500);
  }
  renderActiveRoute();
}

function showLoginScreen(errMsg = '') {
  const authScreen = document.getElementById('adm-auth-screen');
  const appEl = document.getElementById('adm-app');
  if (appEl) appEl.style.display = 'none';
  if (authScreen) authScreen.style.display = 'flex';
  showAuthError(errMsg);
}

async function boot() {
  const initialHash = window.location.hash.replace(/^#/, '').trim();
  if (ROUTES[initialHash]) currentRoute = initialHash;

  document.querySelectorAll('#adm-nav .adm-nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  document.getElementById('adm-menu-toggle')?.addEventListener('click', () => {
    document.getElementById('adm-sidebar')?.classList.add('is-open');
    document.getElementById('adm-sidebar-backdrop')?.classList.add('is-open');
  });
  document.getElementById('adm-sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  document.getElementById('adm-drawer-close')?.addEventListener('click', closeDrawer);
  document.getElementById('adm-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'adm-drawer-backdrop') closeDrawer();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeDrawer();
      closeMobileSidebar();
    }
  });

  document.getElementById('adm-sync-btn')?.addEventListener('click', async () => {
    try {
      await syncFromSupabase();
      showToast('已从 Supabase 同步最新数据');
    } catch (err) {
      showToast(`同步失败：${err.message}`, 4000);
    }
  });

  document.getElementById('adm-logout-btn')?.addEventListener('click', async () => {
    await signOut();
    showLoginScreen();
    showToast('已安全退出管理后台');
  });

  const authForm = document.getElementById('adm-auth-form');
  const loginBtn = document.getElementById('adm-login-btn');
  authForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    const email = document.getElementById('adm-login-email')?.value.trim();
    const pass = document.getElementById('adm-login-pass')?.value || '';
    if (!email || !pass) return;

    if (loginBtn) {
      loginBtn.disabled = true;
      loginBtn.textContent = '正在验证身份...';
    }
    try {
      await signInWithPassword(email, pass);
      const check = await verifyAdminAccess();
      if (!check.ok) {
        if (check.reason === 'SCHEMA_MISSING') {
          showAuthError('系统数据尚未初始化，请联系管理员。');
        } else if (check.reason === 'FORBIDDEN') {
          await signOut();
          showAuthError('该账号无后台管理权限。');
        } else {
          showAuthError('登录会话无效，请重试。');
        }
        return;
      }
      markCurrentDeviceAsAdmin(true);
      trackVisitorEvent('admin_login', check.email);
      await enterAuthenticatedConsole(check.email);
      showToast('登录成功');
    } catch {
      showAuthError('邮箱或密码错误，请核对后重试。');
    } finally {
      if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.textContent = '登录管理后台 →';
      }
    }
  });

  window.addEventListener('hashchange', () => {
    const h = window.location.hash.replace(/^#/, '').trim();
    if (ROUTES[h] && h !== currentRoute) {
      currentRoute = h;
      renderActiveRoute();
    }
  });

  subscribe(() => renderActiveRoute());

  // 切回后台浏览器标签页时自动静默同步最新访客行为与询盘（不打断正在打开的编辑抽屉或搜索框输入）
  let lastAutoSyncAt = 0;
  const autoSyncOnFocus = async () => {
    const appEl = document.getElementById('adm-app');
    if (!appEl || appEl.style.display === 'none') return;
    if (document.visibilityState === 'hidden') return;
    if (document.getElementById('adm-drawer-backdrop')?.classList.contains('is-open')) return;
    if (document.getElementById('adm-modal-backdrop')?.classList.contains('is-open')) return;
    const activeTag = document.activeElement?.tagName || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)) return;

    const now = Date.now();
    if (now - lastAutoSyncAt < 4000) return;
    lastAutoSyncAt = now;
    try {
      await syncFromSupabase();
    } catch {
      /* 静默容错 */
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') autoSyncOnFocus();
  });
  window.addEventListener('focus', autoSyncOnFocus);

  // 自动恢复已有管理员登录态
  const initialCheck = await verifyAdminAccess();
  if (initialCheck.ok) {
    await enterAuthenticatedConsole(initialCheck.email);
  } else if (initialCheck.reason === 'SCHEMA_MISSING') {
    showLoginScreen('系统数据尚未初始化，请联系管理员。');
  } else {
    showLoginScreen();
  }
}

document.addEventListener('DOMContentLoaded', boot);
