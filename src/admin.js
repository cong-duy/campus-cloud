const roles = {
  admin: 'Quản trị viên',
  staff: 'Cán bộ quản lý',
  teacher: 'Giảng viên',
  student: 'Sinh viên'
};

const entities = {
  students: 'Sinh viên',
  faculties: 'Khoa',
  classes: 'Lớp',
  subjects: 'Môn học',
  grades: 'Kết quả học tập',
  accounts: 'Tài khoản',
  backups: 'Sao lưu',
  session: 'Phiên đăng nhập'
};

const pages = {
  accounts: {
    title: 'Tài khoản',
    description: 'Quản lý người dùng, vai trò và phạm vi truy cập.',
    endpoint: '/api/accounts',
    collection: 'accounts'
  },
  audit: {
    title: 'Nhật ký hoạt động',
    description: 'Tra cứu lịch sử đăng nhập và thay đổi dữ liệu trong hệ thống.',
    endpoint: '/api/audit',
    collection: 'activity'
  },
  backup: {
    title: 'Sao lưu và khôi phục',
    description: 'Tạo bản sao dữ liệu học vụ và kiểm tra khả năng phục hồi.',
    endpoint: '/api/backups',
    collection: 'backups'
  }
};

const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh'
});
const numberFormat = new Intl.NumberFormat('vi-VN');
const state = new Map();
let owner = '';

function pageState(page, user) {
  const username = user?.username || '';
  if (username !== owner) {
    state.clear();
    owner = username;
  }
  if (!state.has(page)) state.set(page, {items: null, loading: false, updatedAt: 0, error: '', search: '', filter: ''});
  return state.get(page);
}

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replaceAll('đ', 'd');
}

function fieldOptions(options, selected, escape) {
  return options.map(([value, label]) =>
    `<option value="${escape(value)}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`
  ).join('');
}

function formatTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '—' : timeFormat.format(date);
}

function formatSize(value) {
  if (!Number.isFinite(Number(value))) return '—';
  const bytes = Number(value);
  if (bytes >= 1048576) return `${numberFormat.format(Math.round(bytes / 10485.76) / 100)} MB`;
  if (bytes >= 1024) return `${numberFormat.format(Math.round(bytes / 102.4) / 10)} KB`;
  return `${numberFormat.format(bytes)} B`;
}

function resultsMarkup(context, current) {
  const {page, escape, icon} = context;
  if (current.error) {
    return `<div class="admin-empty" role="alert"><p>${escape(current.error)}</p><button class="btn btn-outline" type="button" data-admin-action="retry">Thử lại</button></div>`;
  }
  if (!current.items) return '<div class="admin-empty" role="status"><p>Đang tải dữ liệu…</p></div>';

  const query = normalize(current.search.trim());
  let items = current.items;
  if (page === 'accounts') {
    items = items.filter(account =>
      (!current.filter || account.role === current.filter) &&
      normalize(`${account.username} ${account.name} ${account.studentId || ''}`).includes(query)
    );
  }
  if (page === 'audit') {
    items = items.filter(entry =>
      (!current.filter || entry.action === current.filter) &&
      normalize(`${entry.username} ${entry.action} ${entry.detail} ${entities[entry.entity] || entry.entity}`).includes(query)
    );
  }
  if (items.length === 0) {
    const message = current.items.length > 0 ? 'Không tìm thấy bản ghi phù hợp.' :
      page === 'accounts' ? 'Chưa có tài khoản.' : page === 'audit' ? 'Chưa có hoạt động.' : 'Chưa có bản sao lưu.';
    return `<div class="admin-empty"><div class="admin-empty-icon">${icon(page === 'backup' ? 'database' : 'search', 20)}</div><p>${message}</p></div>`;
  }
  if (page === 'accounts') return accountsTable(context, items);
  if (page === 'audit') return auditTable(context, items);
  return backupTable(context, items);
}

function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(-2)
    .map(word => [...word][0] || '').join('').toLocaleUpperCase('vi');
}

function accountsTable({escape, icon, data}, accounts) {
  const classNames = new Map((data.classes || []).map(row => [row.id, row.name]));
  return `<div class="table-scroll"><table class="table admin-table">
    <thead><tr><th scope="col">Người dùng</th><th scope="col">Vai trò</th><th scope="col">Phạm vi</th><th scope="col">Trạng thái</th><th scope="col" class="admin-align-end">Thao tác</th></tr></thead>
    <tbody>${accounts.map(account => {
      const scope = account.scope?.classIds || [];
      const passed = account.status === 'active';
      const scopeText = account.role === 'student' ? account.studentId : scope.length ?
        scope.map(id => classNames.get(id) || id).join(', ') : 'Toàn hệ thống';
      return `<tr>
        <td><div class="admin-person"><span class="admin-avatar" aria-hidden="true">${escape(initials(account.name || account.username))}</span><div><strong>${escape(account.name || account.username)}</strong><span>${escape(account.username)}</span></div></div></td>
        <td><span class="pill admin-role admin-role-${escape(account.role)}">${escape(roles[account.role] || account.role)}</span></td>
        <td><span class="admin-scope">${escape(scopeText || '—')}</span></td>
        <td><span class="pill admin-status ${passed ? 'admin-status-good' : 'admin-status-off'}"><span aria-hidden="true"></span>${passed ? 'Hoạt động' : 'Đã khóa'}</span></td>
        <td class="admin-align-end"><button type="button" class="btn btn-outline admin-table-button" data-admin-action="edit-account" data-id="${escape(account.id)}" aria-label="Chỉnh sửa ${escape(account.username)}">${icon('edit', 15)}<span>Chỉnh sửa</span></button></td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

function auditTable({escape}, entries) {
  return `<div class="table-scroll"><table class="table admin-table">
    <thead><tr><th scope="col">Thời gian</th><th scope="col">Tài khoản</th><th scope="col">Thao tác</th><th scope="col">Phân hệ</th><th scope="col">Chi tiết</th></tr></thead>
    <tbody>${entries.map(entry => `<tr>
      <td class="admin-nowrap">${escape(formatTime(entry.createdAt))}</td>
      <td><strong>${escape(entry.username || 'Hệ thống')}</strong></td>
      <td><span class="pill admin-role">${escape(entry.action)}</span></td>
      <td>${escape(entities[entry.entity] || entry.entity || '—')}</td>
      <td>${escape(entry.detail || '—')}</td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

function backupTable({escape, icon}, backups) {
  return `<div class="table-scroll"><table class="table admin-table">
    <thead><tr><th scope="col">Bản sao lưu</th><th scope="col">Thời gian tạo</th><th scope="col">Dung lượng</th><th scope="col">Trạng thái</th><th scope="col" class="admin-align-end">Thao tác</th></tr></thead>
    <tbody>${backups.map(backup => `<tr>
      <td><div class="admin-person"><span class="admin-avatar admin-file" aria-hidden="true">${icon('file', 17)}</span><div><strong>Bản sao dữ liệu</strong><span>${escape(backup.id)}</span></div></div></td>
      <td class="admin-nowrap">${escape(formatTime(backup.createdAt))}</td>
      <td class="admin-nowrap">${escape(formatSize(backup.size))}</td>
      <td><div class="admin-backup-status">
        <span class="pill admin-status admin-status-good"><span aria-hidden="true"></span>${backup.restoredAt ? 'Đã thử khôi phục' : 'Đã lưu'}</span>
        ${backup.restoredAt ? `<time datetime="${escape(backup.restoredAt)}">${escape(formatTime(backup.restoredAt))}</time>` : ''}
      </div></td>
      <td class="admin-align-end"><div class="admin-table-actions">
        <button type="button" class="btn btn-outline admin-table-button" data-admin-action="download-backup" data-id="${escape(backup.id)}">${icon('download', 15)}<span>Tải xuống</span></button>
        <button type="button" class="btn btn-outline admin-table-button" data-admin-action="verify-backup" data-id="${escape(backup.id)}">Thử khôi phục</button>
      </div></td>
    </tr>`).join('')}</tbody>
  </table></div>`;
}

export function adminPage(context) {
  const {page, user, escape, icon} = context;
  const config = pages[page];
  if (!config) return '';
  if (user?.role !== 'admin') return '<section class="panel admin-empty"><h1>Không có quyền truy cập</h1><p>Chức năng này dành cho quản trị viên.</p></section>';
  const current = pageState(page, user);
  const isBackup = page === 'backup';
  const isAccounts = page === 'accounts';
  const filterOptions = isAccounts ? Object.entries(roles) :
    [...new Set((current.items || []).map(entry => entry.action))]
      .filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi')).map(action => [action, action]);

  return `<div data-admin-page="${page}">
    <header class="admin-heading">
      <div><h1>${config.title}</h1><p>${config.description}</p></div>
      ${isAccounts ? `<button class="btn btn-primary" type="button" data-admin-action="create-account">${icon('plus', 18)} Thêm tài khoản</button>` : ''}
      ${isBackup ? `<button class="btn btn-primary" type="button" data-admin-action="create-backup">${icon('plus', 18)} Tạo bản sao lưu</button>` : ''}
      ${page === 'audit' ? `<button class="btn btn-outline" type="button" data-admin-action="refresh">${icon('refresh', 17)} Làm mới</button>` : ''}
    </header>
    ${isBackup ? `<aside class="admin-note"><span class="admin-note-icon" aria-hidden="true">${icon('shield', 19)}</span><div><strong>Khôi phục trong môi trường kiểm thử</strong><p>Kiểm tra dữ liệu từ bản sao trong vùng tách biệt để giữ nguyên dữ liệu đang sử dụng.</p></div></aside>` : ''}
    <section class="panel admin-panel" aria-label="${config.title}">
      <div class="admin-toolbar">
        <h2>${isAccounts ? 'Danh sách tài khoản' : isBackup ? 'Lịch sử sao lưu' : 'Lịch sử hoạt động'} ${current.items ? `<span class="admin-count">${current.items.length}</span>` : ''}</h2>
        ${isBackup ? '' : `<div class="admin-filters">
          <label class="search-field admin-search">${icon('search', 17)}<input data-admin-search type="search" aria-label="${isAccounts ? 'Tìm tài khoản' : 'Tìm hoạt động'}" placeholder="${isAccounts ? 'Tìm tài khoản…' : 'Tìm hoạt động…'}" value="${escape(current.search)}"></label>
          <select class="admin-filter" data-admin-filter aria-label="${isAccounts ? 'Lọc theo vai trò' : 'Lọc theo thao tác'}">${fieldOptions([['', isAccounts ? 'Tất cả vai trò' : 'Tất cả thao tác'], ...filterOptions], current.filter, escape)}</select>
        </div>`}
      </div>
      <div data-admin-results>${resultsMarkup(context, current)}</div>
    </section>
  </div>`;
}

async function loadPage(context, current) {
  const config = pages[context.page];
  if (current.loading) return;
  current.loading = true;
  current.error = '';
  try {
    const payload = await context.api(config.endpoint);
    current.items = payload[config.collection] || [];
    current.updatedAt = Date.now();
  } catch (error) {
    current.error = error.message || 'Không tải được dữ liệu.';
  } finally {
    current.loading = false;
    if (state.get(context.page) === current && document.querySelector(`[data-admin-page="${context.page}"]`)) {
      context.render();
    }
  }
}

function scopeChoices(rows, selected, name, escape) {
  if (!rows.length) return '<p class="admin-help">Chưa có dữ liệu để chọn.</p>';
  return `<div class="admin-choices">${rows.map(row => `<label class="admin-choice">
    <input type="checkbox" name="${name}" value="${escape(row.id)}"${selected.includes(row.id) ? ' checked' : ''}>
    <span>${escape(row.name)} <small>${escape(row.id)}</small></span>
  </label>`).join('')}</div>`;
}

function showAccountDialog(context, account, refresh) {
  const {escape, data, user, openDialog, api, notify} = context;
  const role = account?.role || 'staff';
  const studentOptions = [['', 'Chọn sinh viên'], ...(data.students || []).filter(row => row.status !== 'deleted').map(row => [row.id, `${row.id} · ${row.name}`])];
  const editingSelf = Boolean(account && account.username === user.username);

  openDialog({
    title: account ? 'Chỉnh sửa tài khoản' : 'Thêm tài khoản',
    description: 'Chọn vai trò và phạm vi dữ liệu người dùng được truy cập.',
    submitLabel: account ? 'Lưu thay đổi' : 'Tạo tài khoản',
    body: `<div class="admin-account-fields">
      <div class="field-grid">
        <label class="field"><span>Tên đăng nhập</span><input name="username" value="${escape(account?.username || '')}" required autocomplete="off" maxlength="32" pattern="[A-Za-z0-9._\\-]{3,32}" title="Dùng từ 3 đến 32 chữ cái, chữ số, dấu chấm, gạch ngang hoặc gạch dưới." ${account ? 'readonly' : ''}></label>
        <label class="field"><span>Họ và tên</span><input name="name" required maxlength="100" value="${escape(account?.name || '')}"></label>
        <label class="field"><span>Vai trò</span><select name="role" ${editingSelf ? 'disabled' : ''}>${fieldOptions(Object.entries(roles), role, escape)}</select></label>
        <label class="field"><span>Trạng thái</span><select name="status" ${editingSelf ? 'disabled' : ''}>${fieldOptions([['active', 'Hoạt động'], ['disabled', 'Đã khóa']], account?.status || 'active', escape)}</select></label>
      </div>
      <label class="field"><span>${account ? 'Mật khẩu mới' : 'Mật khẩu'}</span><input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" ${account ? '' : 'required'} placeholder="${account ? 'Để trống nếu giữ nguyên' : 'Ít nhất 8 ký tự'}"></label>
      <label class="field" data-account-student${role === 'student' ? '' : ' hidden'}><span>Hồ sơ sinh viên liên kết</span><select name="studentId"${role === 'student' ? ' required' : ''}>${fieldOptions(studentOptions, account?.studentId || '', escape)}</select></label>
      <fieldset class="admin-scope-fields" data-account-classes${['staff', 'teacher'].includes(role) ? '' : ' hidden'}>
        <legend>Phạm vi lớp</legend>
        <p class="admin-help" data-account-class-help>${role === 'teacher' ? 'Giảng viên cần có ít nhất một lớp được phân công.' : 'Để trống để cán bộ quản lý tất cả lớp.'}</p>
        ${scopeChoices(data.classes || [], account?.scope?.classIds || [], 'classIds', escape)}
      </fieldset>
      <fieldset class="admin-scope-fields" data-account-subjects${role === 'teacher' ? '' : ' hidden'}>
        <legend>Môn học phụ trách</legend><p class="admin-help">Để trống để giảng viên nhập điểm mọi môn trong các lớp được phân công.</p>
        ${scopeChoices(data.subjects || [], account?.scope?.subjectIds || [], 'subjectIds', escape)}
      </fieldset>
    </div>`,
    onSubmit: async form => {
      const nextRole = form.get('role') || role;
      const classIds = form.getAll('classIds');
      if (nextRole === 'teacher' && !classIds.length) throw new Error('Hãy phân công ít nhất một lớp cho giảng viên.');
      const scope = nextRole === 'teacher'
        ? {classIds, subjectIds: form.getAll('subjectIds')}
        : nextRole === 'staff' && classIds.length ? {classIds, subjectIds: []} : null;
      const body = {
        username: String(form.get('username')).trim(),
        name: String(form.get('name')).trim(),
        role: nextRole,
        status: form.get('status') || account?.status || 'active',
        studentId: nextRole === 'student' ? form.get('studentId') : null,
        scope
      };
      const password = form.get('password');
      if (password) body.password = password;
      await api(account ? `/api/accounts/${encodeURIComponent(account.id)}` : '/api/accounts', {
        method: account ? 'PATCH' : 'POST',
        body
      });
      notify(account ? 'Đã cập nhật tài khoản.' : 'Đã tạo tài khoản.');
      void refresh();
    }
  });

  const fields = document.querySelector('.admin-account-fields');
  if (!fields) return;
  fields.querySelector('[name="role"]').addEventListener('change', event => {
    const nextRole = event.target.value;
    fields.querySelector('[data-account-student]').hidden = nextRole !== 'student';
    fields.querySelector('[name="studentId"]').required = nextRole === 'student';
    fields.querySelector('[data-account-classes]').hidden = !['staff', 'teacher'].includes(nextRole);
    fields.querySelector('[data-account-subjects]').hidden = nextRole !== 'teacher';
    fields.querySelector('[data-account-class-help]').textContent = nextRole === 'teacher'
      ? 'Giảng viên cần có ít nhất một lớp được phân công.'
      : 'Để trống để cán bộ quản lý tất cả lớp.';
  });
}

async function downloadBackup({api, notify}, backup) {
  const result = await api(`/api/backups/${encodeURIComponent(backup.id)}`);
  const snapshot = result.snapshot;
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sao-luu-${String(backup.id).replace(/[^a-zA-Z0-9_-]/g, '-')}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify('Đã chuẩn bị tệp sao lưu.');
}

function showVerifyDialog({openDialog, api, escape, notify}, backup, refresh) {
  openDialog({
    title: 'Thử khôi phục bản sao',
    description: 'Dữ liệu sẽ được kiểm tra trong vùng tách biệt. Dữ liệu đang sử dụng được giữ nguyên.',
    body: `<p class="admin-verify-info">Bản sao tạo lúc <strong>${escape(formatTime(backup.createdAt))}</strong>.</p>`,
    submitLabel: 'Kiểm tra khôi phục',
    onSubmit: async () => {
      const result = await api(`/api/backups/${encodeURIComponent(backup.id)}/verify`, {method: 'POST', body: {}});
      if (!result.verified) throw new Error('Bản sao chưa vượt qua kiểm tra khôi phục.');
      const total = Object.values(result.counts || {}).reduce((sum, count) => sum + Number(count), 0);
      notify(`Khôi phục thử thành công. Đã kiểm tra ${numberFormat.format(total)} bản ghi.`);
      void refresh();
    }
  });
}

export function bindAdmin(context) {
  const {page, user, openDialog, api, notify} = context;
  if (!pages[page] || user?.role !== 'admin') return;
  const root = document.querySelector(`[data-admin-page="${page}"]`);
  if (!root) return;
  const current = pageState(page, user);
  const refresh = () => loadPage(context, current);
  const results = root.querySelector('[data-admin-results]');
  const updateResults = () => { results.innerHTML = resultsMarkup(context, current); };
  root.querySelector('[data-admin-search]')?.addEventListener('input', event => {
    current.search = event.target.value;
    updateResults();
  });
  root.querySelector('[data-admin-filter]')?.addEventListener('change', event => {
    current.filter = event.target.value;
    updateResults();
  });
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-admin-action]');
    if (!button) return;
    const action = button.dataset.adminAction;
    if (action === 'retry') {
      current.items = null;
      current.error = '';
      updateResults();
      void refresh();
      return;
    }
    if (action === 'refresh') {
      button.disabled = true;
      try {
        await refresh();
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (action === 'create-account') {
      showAccountDialog(context, null, refresh);
      return;
    }
    if (action === 'create-backup') {
      openDialog({
        title: 'Tạo bản sao lưu',
        description: 'Lưu bản sao hồ sơ sinh viên, khoa, lớp, môn học và kết quả học tập.',
        body: '',
        submitLabel: 'Tạo bản sao',
        onSubmit: async () => {
          await api('/api/backups', {method: 'POST', body: {}});
          notify('Đã tạo bản sao lưu.');
          void refresh();
        }
      });
      return;
    }
    const item = current.items?.find(row => String(row.id) === button.dataset.id);
    if (!item) return;
    if (action === 'edit-account') showAccountDialog(context, item, refresh);
    if (action === 'verify-backup') showVerifyDialog(context, item, refresh);
    if (action === 'download-backup') {
      button.disabled = true;
      try {
        await downloadBackup(context, item);
      } catch (error) {
        notify(error.message || 'Không tải được bản sao lưu.');
      } finally {
        button.disabled = false;
      }
    }
  });
  if (!current.error && Date.now() - current.updatedAt > 10000) void refresh();
}
