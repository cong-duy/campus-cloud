import { icon } from './icons.js';
import { dashboard, bindDashboard, activityList } from './dashboard.js';
import { recordsPage, bindRecords } from './records.js';
import { adminPage, bindAdmin } from './admin.js';

const app = document.getElementById('app');
const dialog = document.getElementById('app-dialog');

const roleName = { admin: 'Quản trị viên', staff: 'Cán bộ quản lý', teacher: 'Giảng viên', student: 'Sinh viên' };
const demoRoles = [
  ['admin', 'admin', 'shield'],
  ['staff', 'canbo', 'users'],
  ['teacher', 'giangvien', 'book-open'],
  ['student', 'sinhvien', 'user'],
];
const primary = [
  ['dashboard', '/dashboard', 'Tổng quan', 'dashboard'],
  ['students', '/students', 'Sinh viên', 'users'],
  ['faculties', '/faculties', 'Khoa', 'building'],
  ['classes', '/classes', 'Lớp học', 'layers'],
  ['subjects', '/subjects', 'Môn học', 'book-open'],
  ['grades', '/grades', 'Kết quả học tập', 'chart'],
];
const management = [
  ['accounts', '/admin/accounts', 'Tài khoản', 'shield'],
  ['backup', '/admin/backup', 'Sao lưu', 'backup'],
  ['audit', '/admin/audit', 'Nhật ký hoạt động', 'history'],
];
const personal = [['profile', '/my-profile', 'Hồ sơ của tôi', 'user']];
const dateFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

const state = {
  user: null,
  csrf: null,
  data: null,
  sidebar: false,
  popover: '',
  loginError: '',
};

const escapeChars = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => escapeChars[char]);
}

function pathName() {
  return window.location.pathname.replace(/\/$/, '') || '/';
}

function homePath() {
  return state.user?.role === 'student' ? '/my-profile' : '/dashboard';
}

function menuGroups() {
  if (state.user.role === 'student') return [['CÁ NHÂN', personal]];
  const groups = [['QUẢN LÝ ĐÀO TẠO', primary]];
  if (state.user.role === 'admin') groups.push(['QUẢN TRỊ HỆ THỐNG', management]);
  return groups;
}

function pageInfo(path) {
  const all = [...primary, ...management, ...personal];
  if (path.startsWith('/students/')) return primary[1];
  return all.find((item) => item[1] === path);
}

async function api(path, { method = 'GET', body, ...options } = {}) {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (state.csrf && method.toUpperCase() !== 'GET') headers.set('X-CSRF-Token', state.csrf);
  const response = await fetch(path, {
    ...options, method, headers, credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const isJson = response.headers.get('Content-Type')?.includes('application/json');
  const data = isJson ? await response.json() : response.ok ? await response.blob() : null;
  if (!response.ok) {
    const error = new Error(data?.error || 'Yêu cầu chưa được xử lý. Vui lòng thử lại.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function notify(message) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.innerHTML = `<span class="toast-icon">${icon('check', 17)}</span><span>${escape(message)}</span>`;
  document.getElementById('toast-region').append(node);
  window.setTimeout(() => node.remove(), 4200);
}

function openDialog({ title, description = '', body, submitLabel = 'Lưu thay đổi', onSubmit }) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = `<form id="dialog-form">
    <header class="dialog-heading"><div><h2 id="dialog-title">${escape(title)}</h2>${description ? `<p>${escape(description)}</p>` : ''}</div><button type="button" class="icon-button" data-close-dialog aria-label="Đóng">${icon('x')}</button></header>
    <div class="dialog-body">${body}<p class="form-error" id="dialog-error" role="alert" hidden></p></div>
    ${submitLabel ? `<footer class="dialog-footer"><button type="button" class="btn btn-outline" data-close-dialog>Hủy</button><button type="submit" class="btn btn-primary">${escape(submitLabel)}</button></footer>` : ''}
  </form>`;
  dialog.querySelectorAll('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => dialog.close()));
  const form = dialog.querySelector('form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!onSubmit) return;
    const submit = form.querySelector('[type="submit"]');
    const error = form.querySelector('#dialog-error');
    if (submit?.disabled) return;
    if (submit) submit.disabled = true;
    error.hidden = true;
    try {
      await onSubmit(new FormData(form));
      if (dialog.open && dialog.contains(form)) dialog.close();
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
    } finally {
      if (submit) submit.disabled = false;
    }
  });
  dialog.showModal();
  dialog.querySelector('[autofocus], input:not([type="hidden"]), select, textarea')?.focus();
  return dialog;
}

function brand(extraClass = '') {
  return `<a href="${state.user ? homePath() : '/login'}" data-route class="brand ${extraClass}">
    <span class="brand-icon">${icon('logo', 27)}</span>
    <span><strong>Quản lý<span>Sinh viên</span></strong><small>ĐẠI HỌC THÁI NGUYÊN</small></span>
  </a>`;
}

function loginPage() {
  return `<main class="login-layout" id="page-content">
    <section class="login-visual" aria-label="Hệ thống quản lý và lưu trữ dữ liệu sinh viên">
      ${brand('brand-dark')}
      <div class="login-hero-copy">
        <span class="login-kicker"><i></i> CỔNG QUẢN LÝ ĐÀO TẠO</span>
        <h1>Quản lý<br>sinh viên<span>.</span></h1>
        <p>Hệ thống quản lý và lưu trữ dữ liệu sinh viên trên nền tảng điện toán đám mây.</p>
      </div>
      <span class="login-visual-caption">${icon('logo', 21)} Điện toán đám mây · Đồ án học phần</span>
    </section>
    <section class="login-content" aria-labelledby="login-title">
      <div class="login-mobile-brand">${brand()}</div>
      <div class="login-inner">
        <div class="login-emblem">${icon('lock', 24)}</div>
        <h2 id="login-title">Đăng nhập</h2>
        <p class="login-lead">Nhập tài khoản để truy cập hệ thống quản lý sinh viên.</p>
        <form id="login-form" class="login-form">
          <label class="field" for="login-username"><span>Tên đăng nhập</span><span class="login-input-wrap">${icon('user', 19)}<input id="login-username" name="username" placeholder="Nhập tên đăng nhập" required autocomplete="username" maxlength="64"></span></label>
          <label class="field" for="login-password"><span>Mật khẩu</span><span class="login-input-wrap">${icon('lock', 19)}<input id="login-password" name="password" type="password" placeholder="Nhập mật khẩu" required autocomplete="current-password" maxlength="128"><button type="button" id="toggle-password" class="icon-button" aria-label="Hiện mật khẩu" aria-pressed="false">${icon('eye', 19)}</button></span></label>
          <p id="login-error" class="form-error" role="alert" ${state.loginError ? '' : 'hidden'}>${escape(state.loginError)}</p>
          <button class="btn btn-primary login-submit" type="submit">Đăng nhập</button>
        </form>
        <div class="demo-roles">
          <div class="demo-rule"><span>Tài khoản dùng thử</span></div>
          <div class="demo-grid">${demoRoles.map(([role, username, mark]) => `<button type="button" class="demo-role" data-demo="${username}" aria-pressed="false">${icon(mark, 18)}<span>${roleName[role]}</span></button>`).join('')}</div>
          <p>Chọn một vai trò để điền sẵn thông tin đăng nhập.</p>
        </div>
      </div>
      <div class="login-footer">${icon('info', 16)} Mô hình học tập sử dụng dữ liệu giả lập</div>
    </section>
  </main>`;
}

function bindLogin() {
  const form = document.getElementById('login-form');
  if (!form) return;
  const username = form.elements.username;
  const password = form.elements.password;
  const error = document.getElementById('login-error');
  const toggle = document.getElementById('toggle-password');
  toggle.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    toggle.innerHTML = icon(show ? 'eye-off' : 'eye', 19);
  });
  const roleButtons = app.querySelectorAll('[data-demo]');
  roleButtons.forEach((button) => button.addEventListener('click', () => {
    username.value = button.dataset.demo;
    password.value = 'Demo@2026';
    error.hidden = true;
    roleButtons.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    form.querySelector('[type="submit"]').focus();
  }));
  username.addEventListener('input', () => roleButtons.forEach((button) => button.setAttribute('aria-pressed', 'false')));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Đang đăng nhập…';
    error.hidden = true;
    try {
      const data = await api('/api/login', { method: 'POST', body: { username: username.value, password: password.value } });
      state.user = data.user;
      state.csrf = data.csrf;
      state.loginError = '';
      navigate(homePath(), { replace: true });
      try {
        await reload();
      } catch (problem) {
        showDataError(problem);
      }
    } catch (problem) {
      error.textContent = problem.message;
      error.hidden = false;
      submit.disabled = false;
      submit.textContent = 'Đăng nhập';
    }
  });
}

function navItem([page, path, label, mark], current) {
  return `<a href="${path}" data-route class="nav-item ${page === current ? 'selected' : ''}" ${page === current ? 'aria-current="page"' : ''}>${icon(mark, 20)}<span>${label}</span>${page === current ? '<i></i>' : ''}</a>`;
}

function shell(current, title, content) {
  const groups = menuGroups();
  const { user } = state;
  const initials = user.name?.split(/\s+/).slice(-2).map((word) => word[0]).join('') || user.username.slice(0, 2).toUpperCase();
  return `<div class="workspace-shell ${state.sidebar ? 'menu-open' : ''}">
    <button type="button" class="mobile-overlay" data-sidebar aria-label="Đóng menu"></button>
    <aside class="sidebar" aria-label="Thanh bên">
      ${brand()}
      <nav aria-label="Điều hướng chính">${groups.map(([label, links]) => `<div class="nav-group"><p>${label}</p>${links.map((item) => navItem(item, current)).join('')}</div>`).join('')}</nav>
      <div class="sidebar-bottom">
        <div class="demo-note"><span class="demo-icon">${icon('cloud', 19)}</span><span><strong>Môi trường thử nghiệm</strong><small>Dữ liệu giả lập</small></span></div>
        <button class="nav-item logout-action" type="button" data-sign-out>${icon('logout', 19)}<span>Đăng xuất</span></button>
      </div>
    </aside>
    <div class="workspace-main">
      <header class="topbar">
        <div class="topbar-left"><button type="button" class="icon-button topbar-menu" data-sidebar aria-label="Mở menu" aria-expanded="${state.sidebar}">${icon('menu', 22)}</button><div class="breadcrumb"><span>Quản lý đào tạo</span>${icon('chevron-right', 15)}<strong>${escape(title)}</strong></div></div>
        <div class="topbar-actions">
          ${user.role === 'student' ? '' : `<button type="button" class="icon-button topbar-search" id="global-search" aria-label="Tìm sinh viên" title="Tìm sinh viên">${icon('search', 21)}</button>`}
          <time class="top-date" datetime="${new Date().toISOString()}">${icon('calendar', 19)} ${dateFormatter.format(Date.now())}</time>
          ${user.role === 'admin' ? `<div class="topbar-control"><button type="button" class="icon-button notification-button" data-popover="notifications" aria-label="Hoạt động gần đây" aria-expanded="false">${icon('bell', 21)}${state.data?.activity?.length ? '<span></span>' : ''}</button><div class="topbar-popover notification-popover" data-panel="notifications" hidden><h2>Hoạt động gần đây</h2>${activityList(state.data?.activity ?? [], escape, 3)}<a href="/admin/audit" class="text-link" data-route>Xem nhật ký hoạt động</a></div></div>` : ''}
          <div class="topbar-control profile-control">
            <button type="button" class="profile-button" data-popover="account" aria-expanded="false"><span class="profile-avatar">${escape(initials)}</span><span class="profile-text"><strong>${escape(user.name || user.username)}</strong><small>${roleName[user.role] || ''}</small></span>${icon('chevron-down', 16)}</button>
            <div class="topbar-popover profile-popover" data-panel="account" hidden><strong>${escape(user.name || user.username)}</strong><small>@${escape(user.username)}</small><button type="button" class="nav-item logout-action" data-sign-out>${icon('logout', 19)} Đăng xuất</button></div>
          </div>
        </div>
      </header>
      <main class="page-content" id="page-content" tabindex="-1">${content}</main>
    </div>
  </div>`;
}

function searchDialog() {
  const search = openDialog({
    title: 'Tìm sinh viên',
    body: `<label class="field"><span>Họ tên hoặc mã sinh viên</span><span class="search-field">${icon('search', 19)}<input id="quick-search" type="search" placeholder="Ví dụ SV001" autocomplete="off" autofocus></span></label><div id="quick-results" class="quick-results" aria-live="polite"></div>`,
    submitLabel: '',
  });
  const input = search.querySelector('#quick-search');
  const results = search.querySelector('#quick-results');
  const normalized = (name) => name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
  const update = () => {
    const term = normalized(input.value.trim());
    if (!term) {
      results.innerHTML = '';
      return;
    }
    const filtered = (state.data?.students ?? []).filter((student) => normalized(student.name + ' ' + student.id).includes(term)).slice(0, 8);
    results.innerHTML = filtered.length ? filtered.map((student) => `<a href="/students/${encodeURIComponent(student.id)}" class="quick-result" data-route><strong>${escape(student.name)}</strong><span>${escape(student.id)}</span></a>`).join('') : '<p class="panel-empty">Không tìm thấy sinh viên phù hợp.</p>';
  };
  input.addEventListener('input', update);
}

function popover(name) {
  state.popover = state.popover === name ? '' : name;
  app.querySelectorAll('[data-popover]').forEach((button) => button.setAttribute('aria-expanded', String(button.dataset.popover === state.popover)));
  app.querySelectorAll('[data-panel]').forEach((panel) => { panel.hidden = panel.dataset.panel !== state.popover; });
}

function render() {
  const path = pathName();
  if (!state.user) {
    app.innerHTML = loginPage();
    bindLogin();
    return;
  }
  const item = pageInfo(path);
  const allowed = menuGroups().some(([, links]) => links.some((link) => link[0] === item?.[0]));
  const page = item?.[0] || 'missing';
  const title = allowed ? item[2] : 'Quản lý Sinh viên';
  const context = { page, path, data: state.data, user: state.user, api, render, reload, notify, escape, icon, openDialog, navigate };
  let content;
  if (!allowed) {
    content = `<div class="panel error-state"><span class="metric-icon tone-amber">${icon(item ? 'lock' : 'info', 24)}</span><h1>${item ? 'Bạn không có quyền truy cập' : 'Không tìm thấy trang'}</h1><a href="${homePath()}" class="btn btn-primary" data-route>Về trang của bạn</a></div>`;
  } else if (!state.data) {
    content = '<div class="boot" role="status"><span class="spinner"></span><span>Đang tải dữ liệu…</span></div>';
  } else if (page === 'dashboard') {
    content = dashboard(context);
  } else if (management.some((entry) => entry[0] === page)) {
    content = adminPage(context);
  } else {
    content = recordsPage(context);
  }
  app.innerHTML = shell(page, title, content);
  state.popover = '';
  app.querySelector('#global-search')?.addEventListener('click', searchDialog);
  if (!allowed || !state.data) return;
  if (page === 'dashboard') bindDashboard(context);
  else if (management.some((entry) => entry[0] === page)) bindAdmin(context);
  else bindRecords(context);
}

async function reload() {
  state.data = await api('/api/data');
  render();
}

function navigate(path, { replace = false, focus = false } = {}) {
  if (dialog.open) dialog.close();
  state.sidebar = false;
  const current = pathName();
  if (current !== path) window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  render();
  window.scrollTo(0, 0);
  if (focus) app.querySelector('#page-content')?.focus({ preventScroll: true });
}

function showDataError(problem) {
  if (problem.status === 401) {
    state.user = null;
    state.csrf = null;
    state.data = null;
    state.loginError = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    navigate('/login', { replace: true });
    return;
  }
  const main = app.querySelector('#page-content');
  if (!main) return;
  main.innerHTML = `<div class="panel error-state"><span class="metric-icon tone-amber">${icon('info', 24)}</span><h1>Không tải được dữ liệu</h1><p>${escape(problem.message)}</p><button type="button" class="btn btn-primary" id="retry-data">Thử lại</button></div>`;
  main.querySelector('#retry-data').addEventListener('click', () => reload().catch(showDataError));
}

async function signOut(button) {
  if (button.disabled) return;
  button.disabled = true;
  try {
    await api('/api/logout', { method: 'POST' });
    state.user = null;
    state.csrf = null;
    state.data = null;
    navigate('/login', { replace: true });
  } catch (problem) {
    if (problem.status === 401) showDataError(problem);
    else notify(problem.message);
  } finally {
    button.disabled = false;
  }
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-route]');
  if (link && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    navigate(link.getAttribute('href'), { focus: true });
    return;
  }
  const sidebar = event.target.closest('[data-sidebar]');
  if (sidebar) {
    state.sidebar = !state.sidebar;
    app.querySelector('.workspace-shell')?.classList.toggle('menu-open', state.sidebar);
    app.querySelector('.topbar-menu')?.setAttribute('aria-expanded', String(state.sidebar));
  }
  const trigger = event.target.closest('[data-popover]');
  if (trigger) popover(trigger.dataset.popover);
  else if (state.popover && !event.target.closest('[data-panel]')) popover(state.popover);
  const signOutButton = event.target.closest('[data-sign-out]');
  if (signOutButton) void signOut(signOutButton);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (state.popover) popover(state.popover);
  if (state.sidebar) app.querySelector('.topbar-menu')?.click();
});

window.addEventListener('popstate', () => {
  if (dialog.open) dialog.close();
  if (!state.user && pathName() !== '/login') navigate('/login', { replace: true });
  else render();
});

async function boot() {
  try {
    const session = await api('/api/session');
    state.user = session.user;
    state.csrf = session.csrf;
    const path = pathName();
    if (!state.user && path !== '/login') navigate('/login', { replace: true });
    else if (state.user && (path === '/' || path === '/login')) navigate(homePath(), { replace: true });
    else render();
    if (state.user) await reload();
  } catch (problem) {
    if (!state.user) {
      state.loginError = 'Chưa kết nối được với hệ thống. Vui lòng thử đăng nhập lại.';
      render();
    } else showDataError(problem);
  }
}

void boot();
