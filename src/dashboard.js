import { icon } from './icons.js';

const vietnameseNumber = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const statuses = {
  active: ['Đang học', 'active'],
  paused: ['Bảo lưu', 'paused'],
  graduated: ['Tốt nghiệp', 'graduated'],
};

const actionLabels = {
  create: 'Thêm mới', update: 'Cập nhật', delete: 'Xóa mềm',
  login: 'Đăng nhập', logout: 'Đăng xuất', backup: 'Tạo bản sao', restore: 'Kiểm tra khôi phục',
};

const entityLabels = {
  students: 'hồ sơ sinh viên', faculties: 'khoa', classes: 'lớp',
  subjects: 'môn học', grades: 'kết quả học tập', accounts: 'tài khoản',
};

const actionKeys = {
  'Thêm mới': 'create', 'Cập nhật': 'update', 'Xóa mềm': 'delete',
  'Đăng nhập': 'login', 'Đăng xuất': 'logout', 'Tạo bản sao': 'backup', 'Khôi phục thử': 'restore',
};

const actionIcons = {
  create: ['user-plus', 'mint'],
  update: ['pencil', 'blue'],
  delete: ['trash', 'amber'],
  login: ['shield', 'mint'],
  logout: ['logout', 'purple'],
  backup: ['backup', 'blue'],
  restore: ['refresh', 'purple'],
};

function metric(title, value, caption, mark, tone) {
  return `<article class="panel metric">
    <div class="metric-label"><span class="metric-icon tone-${tone}">${icon(mark, 22)}</span><span>${title}</span></div>
    <strong>${vietnameseNumber.format(value)}</strong>
    <div class="metric-caption">${caption}</div>
  </article>`;
}

function departmentLabel(faculty) {
  return ({
    CNTT: 'CNTT',
    HTTT: 'HTTT',
    KHMT: 'KHMT',
    DTVT: 'ĐTVT',
    TKDH: 'TKĐH',
    KT: 'Kỹ thuật',
  })[faculty.id] ?? faculty.id;
}

function chart({ students, faculties, classes }, grouping, escape) {
  const perFaculty = grouping === 'faculties';
  const items = perFaculty ? faculties : classes;
  const classFaculties = new Map(classes.map((item) => [item.id, item.facultyId]));
  const counts = items.map((item) => ({
    label: perFaculty ? departmentLabel(item) : item.id,
    name: item.name,
    value: students.filter((student) => (perFaculty ? classFaculties.get(student.classId) : student.classId) === item.id).length,
  }));
  if (!counts.length) return '<p class="panel-empty">Chưa có dữ liệu thống kê.</p>';
  const max = Math.max(...counts.map((item) => item.value));
  const step = Math.max(1, Math.ceil(max / 4));
  const bars = counts.map(({ label, name, value }, index) => `<div class="chart-column">
    <div class="chart-bar-space" tabindex="0" aria-label="${escape(name)} · ${value} sinh viên">
      <span class="chart-value">${value}</span>
      <div class="chart-bar tone-bar-${index % 4}" style="--bar-height:${(100 * value / (4 * step)).toFixed(1)}%"></div>
      <span class="chart-tooltip">${escape(name)} · ${value} sinh viên</span>
    </div>
    <span class="chart-label" title="${escape(name)}">${escape(label)}</span>
  </div>`).join('');
  return `<div class="chart-scroll"><div class="chart-layout" style="--chart-width:${Math.max(0, counts.length * 64)}px">
    <div class="chart-axis" aria-hidden="true">${[4, 3, 2, 1, 0].map((index) => `<span>${index * step}</span>`).join('')}</div>
    <div class="chart-plot">
      <div class="chart-guides" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="chart-columns">${bars}</div>
    </div>
  </div></div>`;
}

function formatActivity(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes >= 0 && minutes < 1) return 'Vừa xong';
  if (minutes >= 1 && minutes < 60) return `${minutes} phút trước`;
  if (minutes < 1440 && minutes >= 60) return `${Math.floor(minutes / 60)} giờ trước`;
  return new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

export function activityList(activity, escape, limit = 4) {
  if (!activity.length) return '<p class="panel-empty">Chưa có hoạt động gần đây.</p>';
  return `<ul class="activity-list">${activity.slice(0, limit).map((entry) => {
    const [mark, tone] = actionIcons[actionKeys[entry.action] ?? entry.action] ?? ['history', 'mint'];
    const title = [actionLabels[entry.action] ?? entry.action, entityLabels[entry.entity]].filter(Boolean).join(' ');
    return `<li>
      <span class="activity-icon tone-${tone}">${icon(mark, 17)}</span>
      <div><strong>${escape(title)}</strong><span>${escape(entry.detail || entry.username || '')}</span></div>
      <time datetime="${escape(entry.createdAt || '')}">${escape(formatActivity(entry.createdAt))}</time>
    </li>`;
  }).join('')}</ul>`;
}

function recentStudents(students, classes, escape) {
  const classNames = new Map(classes.map((entry) => [entry.id, entry.name]));
  if (!students.length) return '<p class="panel-empty">Chưa có hồ sơ sinh viên.</p>';
  return `<div class="table-scroll"><table class="table recent-table">
    <thead><tr><th scope="col">Sinh viên</th><th scope="col">Mã sinh viên</th><th scope="col">Lớp</th><th scope="col">Trạng thái</th><th scope="col"><span class="sr-only">Hồ sơ</span></th></tr></thead>
    <tbody>${students.map((student, index) => {
      const status = statuses[student.status] ?? [student.status, 'graduated'];
      const initials = student.name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join('');
      const path = '/students/' + encodeURIComponent(student.id);
      return `<tr><th scope="row"><div class="student-cell"><span class="table-avatar tone-${['mint','blue','purple','amber'][index % 4]}">${escape(initials)}</span><div><a href="${path}" data-route>${escape(student.name)}</a><span>${escape(student.email)}</span></div></div></th>
        <td class="identifier">${escape(student.id)}</td><td>${escape(classNames.get(student.classId) || student.classId)}</td>
        <td><span class="pill status-${status[1]}">${escape(status[0])}</span></td>
        <td><a href="${path}" data-route class="icon-button row-link" aria-label="Xem hồ sơ ${escape(student.name)}">${icon('chevron-right', 19)}</a></td></tr>`;
    }).join('')}</tbody></table></div>`;
}

export function dashboard({ data, user, escape }) {
  const { students, faculties, classes, subjects, grades, activity } = data;
  const isAdmin = user.role === 'admin';
  const canEdit = isAdmin || user.role === 'staff';
  const firstName = user.name?.trim();
  const activeStudents = students.filter((student) => student.status === 'active').length;
  const cohorts = new Set(classes.map((item) => item.cohort).filter(Boolean)).size;
  const average = grades.length ? grades.reduce((total, item) => total + Number(item.score), 0) / grades.length : null;
  const recent = [...students].sort((first, second) =>
    String(second.createdAt || '').localeCompare(String(first.createdAt || '')) || first.id.localeCompare(second.id)).slice(0, 5);
  return `
    <section class="dashboard-hero">
      <div class="hero-content">
        <span class="hero-kicker">${icon('logo', 17)} ĐẠI HỌC THÁI NGUYÊN</span>
        <h1>Quản lý sinh viên</h1>
        <p>Xin chào${firstName ? ', ' + escape(firstName) : ''}! Theo dõi hồ sơ và kết quả học tập tại một nơi.</p>
        <div class="hero-actions">
          ${canEdit ? `<a class="btn btn-hero" href="/students/create" data-route>${icon('plus', 19)} Thêm sinh viên</a>` : ''}
          <a class="btn ${canEdit ? 'btn-hero-outline' : 'btn-hero'}" href="/students" data-route>Xem danh sách</a>
        </div>
      </div>
    </section>
    <section class="metric-grid" aria-label="Chỉ số tổng quan">
      ${metric('Sinh viên', students.length, `${activeStudents} đang học`, 'users', 'mint')}
      ${metric('Lớp học', classes.length, `${cohorts} khóa đào tạo`, 'layers', 'blue')}
      ${metric('Khoa đào tạo', faculties.length, 'Trong phạm vi quản lý', 'building', 'purple')}
      ${metric('Môn học', subjects.length, average === null ? 'Chưa có điểm' : 'Điểm TB ' + vietnameseNumber.format(average) + '/10', 'book-open', 'amber')}
    </section>
    <div class="insights-grid">
      <section class="panel chart-card" aria-labelledby="chart-title">
        <div class="panel-heading">
          <div><h2 id="chart-title">Phân bố sinh viên</h2><p>Số lượng hồ sơ theo đơn vị đào tạo</p></div>
          <label class="chart-select"><span class="sr-only">Nhóm thống kê</span><select id="chart-group"><option value="faculties">Theo khoa</option><option value="classes">Theo lớp</option></select></label>
        </div>
        <div id="chart-content">${chart(data, 'faculties', escape)}</div>
        <div class="chart-legend"><span></span>Số sinh viên</div>
      </section>
      <section class="panel activity-card" aria-labelledby="activity-title">
        <div class="panel-heading"><div><h2 id="activity-title">Hoạt động gần đây</h2><p>Cập nhật trong hệ thống</p></div>
          ${isAdmin ? '<a class="text-link" href="/admin/audit" data-route>Xem tất cả</a>' : ''}
        </div>
        ${activityList(activity, escape)}
      </section>
    </div>
    <section class="panel recent-card" aria-labelledby="recent-title">
      <div class="panel-heading"><div><h2 id="recent-title">Sinh viên cập nhật gần đây</h2><p>Hồ sơ mới trong danh sách quản lý</p></div><a class="btn btn-outline" href="/students" data-route>Xem danh sách</a></div>
      ${recentStudents(recent, classes, escape)}
    </section>`;
}

export function bindDashboard({ data, escape }) {
  const select = document.getElementById('chart-group');
  select?.addEventListener('change', () => {
    document.getElementById('chart-content').innerHTML = chart(data, select.value, escape);
  });
}
