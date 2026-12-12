const pageSize = 10;
const filters = {
  students: { query: "", faculty: "", classId: "", status: "", index: 0 },
  faculties: { query: "", index: 0 },
  classes: { query: "", faculty: "", index: 0 },
  subjects: { query: "", index: 0 },
  grades: { query: "", classId: "", subjectId: "", semester: "", index: 0 },
};
const bindings = new WeakMap();
let filterOwner;

const studentStatuses = {
  active: ["Đang học", "green"],
  paused: ["Bảo lưu", "amber"],
  graduated: ["Đã tốt nghiệp", "blue"],
};

const catalog = {
  faculties: {
    title: "Khoa", singular: "khoa", description: "Quản lý thông tin các khoa phụ trách đào tạo.",
    icon: "building", name: "Tên khoa", code: "Mã khoa", placeholder: "Nhập mã hoặc tên khoa…",
  },
  classes: {
    title: "Lớp học", singular: "lớp", description: "Quản lý lớp học, khóa học và khoa phụ trách.",
    icon: "layers", name: "Tên lớp", code: "Mã lớp", placeholder: "Nhập mã hoặc tên lớp…",
  },
  subjects: {
    title: "Môn học", singular: "môn học", description: "Quản lý danh mục môn học và số tín chỉ.",
    icon: "book", name: "Tên môn học", code: "Mã môn", placeholder: "Nhập mã hoặc tên môn…",
  },
};

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
});

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : dateFormat.format(date);
}

function scoreText(value) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString("vi-VN", {
    minimumFractionDigits: 1, maximumFractionDigits: 2,
  }) : "—";
}

function clearFilterState(state) {
  for (const key of Object.keys(state)) state[key] = key === "index" ? 0 : "";
}

function normalized(value) {
  return String(value ?? "").trim().toLocaleLowerCase("vi-VN").normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

function matches(query, ...fields) {
  return !query || fields.some((field) => normalized(field).includes(normalized(query)));
}

function canManage(user) {
  return user.role === "admin" || user.role === "staff";
}

function canGrade(user) {
  return canManage(user) || user.role === "teacher";
}

function selected(value, expected) {
  return String(value ?? "") === String(expected ?? "") ? " selected" : "";
}

function options(items, value, escape, getTitle = (item) => item.name) {
  return items.map((item) => `<option value="${escape(item.id)}"${selected(item.id, value)}>${escape(getTitle(item))}</option>`).join("");
}

function button(context, label, iconName, attributes = "", variant = "primary") {
  return `<button type="button" class="btn btn-${variant}" ${attributes}>${iconName ? context.icon(iconName) : ""}<span>${label}</span></button>`;
}

function iconButton(context, label, iconName, attributes, extraClass = "") {
  return `<button type="button" class="record-icon-button ${extraClass}" aria-label="${label}" title="${label}" ${attributes}>${context.icon(iconName)}</button>`;
}

function pageHeader(context, title, description, action = "") {
  return `<section class="record-heading">
    <div><h1>${context.escape(title)}</h1><p>${context.escape(description)}</p></div>
    ${action}
  </section>`;
}

function searchField(context, value, placeholder) {
  return `<label class="search-field record-search">${context.icon("search")}
    <span class="record-visually-hidden">Tìm kiếm</span>
    <input type="search" data-record-filter="query" value="${context.escape(value)}" placeholder="${context.escape(placeholder)}" autocomplete="off">
  </label>`;
}

function filterSelect(key, label, choices) {
  return `<label class="record-select">
    <span class="record-visually-hidden">${label}</span>
    <select data-record-filter="${key}" aria-label="${label}">${choices}</select>
  </label>`;
}

function blankOption(label) {
  return `<option value="">${label}</option>`;
}

function statusOptions(value, escape) {
  return options(Object.entries(studentStatuses).map(([id, [name]]) => ({ id, name })), value, escape);
}

function statusBadge(status, escape) {
  const [name, tone] = studentStatuses[status] ?? ["Chưa cập nhật", "gray"];
  return `<span class="record-badge record-badge-${tone}"><span aria-hidden="true"></span>${escape(name)}</span>`;
}

function scoreBadge(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return "—";
  const score = Number(value);
  const tone = score >= 8 ? "green" : score >= 5 ? "blue" : "amber";
  return `<span class="record-badge record-score record-badge-${tone}">${scoreText(score)}</span>`;
}

function avatar(student, large = false) {
  const words = String(student.name ?? "").trim().split(/\s+/).filter(Boolean);
  const monogram = words.slice(-2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase("vi-VN");
  const color = Array.from(String(student.id ?? "")).reduce((sum, char) => sum + char.codePointAt(0), 0) % 5;
  const safeInitials = (monogram.match(/[\p{L}\p{N}]/gu) ?? []).join("") || "SV";
  return `<span class="record-avatar record-avatar-${color}${large ? " record-avatar-large" : ""}" aria-hidden="true">${safeInitials}</span>`;
}

function related(data) {
  return {
    faculty: new Map((data.faculties ?? []).map((item) => [item.id, item])),
    class: new Map((data.classes ?? []).map((item) => [item.id, item])),
    subject: new Map((data.subjects ?? []).map((item) => [item.id, item])),
    student: new Map((data.students ?? []).map((item) => [item.id, item])),
  };
}

function pagination(context, pageFilters, count, noun) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const first = count ? pageFilters.index * pageSize + 1 : 0;
  const last = Math.min(count, (pageFilters.index + 1) * pageSize);
  return `<div class="record-pagination">
    <span aria-live="polite">${count ? `Hiển thị ${first}–${last} trong ${count} ${noun}` : `0 ${noun}`}</span>
    ${pages > 1 ? `<div class="record-pages" aria-label="Phân trang">
      ${iconButton(context, "Trang trước", "chevron-left", `data-record-action="prev"${pageFilters.index === 0 ? " disabled" : ""}`)}
      <span>${pageFilters.index + 1} / ${pages}</span>
      ${iconButton(context, "Trang sau", "chevron-right", `data-record-action="next"${pageFilters.index + 1 >= pages ? " disabled" : ""}`)}
    </div>` : ""}
  </div>`;
}

function dataTable(context, headers, rows, emptyText, caption) {
  return `<div class="table-scroll record-table-scroll">
    <table class="table record-table" aria-label="${context.escape(caption)}">
      <thead><tr>${headers.map((text) => `<th scope="col">${text}</th>`).join("")}</tr></thead>
      <tbody>${rows || `<tr><td colspan="${headers.length}"><div class="record-empty">${context.icon("search")}<strong>${context.escape(emptyText)}</strong></div></td></tr>`}</tbody>
    </table>
  </div>`;
}

function clearFiltersButton(context, pageFilters) {
  if (!Object.entries(pageFilters).some(([key, value]) => key !== "index" && value)) return "";
  return button(context, "Xóa bộ lọc", "x", 'data-record-action="clear"', "outline");
}

function tableSection(context, title, description, tools, results) {
  return `<section class="panel record-panel">
    <div class="record-panel-heading"><h2>${context.escape(title)}</h2><p>${context.escape(description)}</p></div>
    <div class="record-tools">${tools}</div>
    <div data-record-results>${results}</div>
  </section>`;
}

function clipPage(items, pageFilters) {
  pageFilters.index = Math.min(Math.max(0, pageFilters.index), Math.max(0, Math.ceil(items.length / pageSize) - 1));
  const first = pageFilters.index * pageSize;
  return items.slice(first, first + pageSize);
}

function studentResults(context) {
  const { data, escape, user } = context;
  const state = filters.students;
  const lookup = related(data);
  const list = (data.students ?? []).filter((student) =>
    matches(state.query, student.id, student.name, student.email) &&
      (!state.faculty || lookup.class.get(student.classId)?.facultyId === state.faculty) &&
      (!state.classId || student.classId === state.classId) &&
      (!state.status || student.status === state.status));
  const rows = clipPage(list, state).map((student) => {
    const classItem = lookup.class.get(student.classId);
    const faculty = lookup.faculty.get(classItem?.facultyId);
    const link = `/students/${encodeURIComponent(student.id)}`;
    const itemId = escape(student.id);
    return `<tr>
      <td><div class="record-person">${avatar(student)}<div>
        <a href="${link}" data-record-link="${link}">${escape(student.name)}</a>
        <span>${escape(student.email || "—")}</span>
      </div></div></td>
      <td class="record-code">${itemId}</td>
      <td>${escape(classItem?.name ?? student.classId ?? "—")}</td>
      <td>${escape(faculty?.name ?? "—")}</td>
      <td>${statusBadge(student.status, escape)}</td>
      <td><div class="record-row-actions">
        ${iconButton(context, "Xem hồ sơ", "eye", `data-record-link="${link}"`)}
        ${canManage(user) ? iconButton(context, "Sửa hồ sơ", "pencil", `data-record-action="student-edit" data-record-id="${itemId}"`) : ""}
      </div></td>
    </tr>`;
  }).join("");
  return dataTable(context, ["Sinh viên", "Mã sinh viên", "Lớp", "Khoa", "Trạng thái", "Thao tác"],
    rows, "Không tìm thấy sinh viên phù hợp", "Danh sách sinh viên") + pagination(context, state, list.length, "sinh viên");
}

function classChoices(context, value, facultyId = "") {
  return blankOption("Tất cả lớp") + options((context.data.classes ?? []).filter((item) => !facultyId || item.facultyId === facultyId),
    value, context.escape, (item) => item.name === item.id ? item.name : `${item.name} (${item.id})`);
}

function studentsPage(context) {
  const { data, user, escape } = context;
  const state = filters.students;
  const toolGroup = searchField(context, state.query, "Nhập tên, mã sinh viên hoặc email…") +
    filterSelect("faculty", "Lọc theo khoa", blankOption("Tất cả khoa") + options(data.faculties ?? [], state.faculty, escape)) +
    filterSelect("classId", "Lọc theo lớp", classChoices(context, state.classId, state.faculty)) +
    filterSelect("status", "Lọc theo trạng thái", blankOption("Tất cả trạng thái") + statusOptions(state.status, escape)) +
    `<span data-record-clear>${clearFiltersButton(context, state)}</span>`;
  return pageHeader(context, "Sinh viên", "Tra cứu và quản lý hồ sơ sinh viên theo khoa, lớp và trạng thái.",
    canManage(user) ? button(context, "Thêm sinh viên", "plus", 'data-record-action="student-create"') : "") +
    tableSection(context, "Danh sách sinh viên", "Tìm kiếm theo họ tên, mã sinh viên hoặc email.", toolGroup, studentResults(context));
}

function studentDetail(context, student, ownProfile) {
  const { data, escape, user } = context;
  if (!student) {
    const prompt = ownProfile ? "Hồ sơ của bạn chưa có dữ liệu." : "Không tìm thấy hồ sơ sinh viên.";
    return pageHeader(context, ownProfile ? "Hồ sơ của tôi" : "Hồ sơ sinh viên", prompt,
      ownProfile ? "" : button(context, "Danh sách sinh viên", "chevron-left", 'data-record-link="/students"', "outline"));
  }
  const lookup = related(data);
  const classItem = lookup.class.get(student.classId);
  const faculty = lookup.faculty.get(classItem?.facultyId);
  const grades = (data.grades ?? []).filter((grade) => grade.studentId === student.id);
  const summary = grades.length
    ? scoreText(grades.reduce((sum, grade) => sum + Number(grade.score), 0) / grades.length)
    : "—";
  const attributes = [
    ["Mã sinh viên", student.id], ["Ngày sinh", formatDate(student.dob)], ["Giới tính", student.gender],
    ["Email", student.email], ["Khoa", faculty?.name], ["Lớp", classItem?.name ?? student.classId],
    ["Khóa học", classItem?.cohort], ["Địa chỉ", student.address],
  ];
  const rows = grades.map((grade) => `<tr>
    <td class="record-code">${escape(grade.subjectId)}</td><td>${escape(lookup.subject.get(grade.subjectId)?.name ?? grade.subjectId)}</td>
    <td>${escape(grade.semester)}</td><td>${scoreBadge(grade.score)}</td>
  </tr>`).join("");
  const itemId = escape(student.id);
  const actions = canManage(user) && !ownProfile ? `<div class="record-detail-actions">
    ${button(context, "Chỉnh sửa", "pencil", `data-record-action="student-edit" data-record-id="${itemId}"`, "outline")}
    ${button(context, "Xóa hồ sơ", "trash", `data-record-action="student-delete" data-record-id="${itemId}"`, "outline")}
  </div>` : "";
  return `${!ownProfile ? '<a class="record-return" href="/students" data-record-link="/students">' + context.icon("chevron-left") + 'Danh sách sinh viên</a>' : ""}
    ${pageHeader(context, ownProfile ? "Hồ sơ của tôi" : "Hồ sơ sinh viên",
      ownProfile ? "Xem thông tin cá nhân và kết quả học tập." : "Xem thông tin cá nhân, lớp học và kết quả học tập.", actions)}
    <section class="panel record-panel">
      <div class="record-profile-banner">${avatar(student, true)}<div><h2>${escape(student.name)}</h2><p>${itemId} · ${escape(classItem?.name ?? student.classId ?? "Chưa có lớp")}</p></div>${statusBadge(student.status, escape)}</div>
      <dl class="record-profile-fields">${attributes.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value || "—")}</dd></div>`).join("")}</dl>
    </section>
    <section class="panel record-panel record-profile-grades">
      <div class="record-panel-heading record-flex-heading"><div><h2>Kết quả học tập</h2><p>${grades.length} kết quả đã ghi nhận</p></div>
      <div class="record-average"><span>Điểm trung bình</span><strong>${summary}</strong></div></div>
      ${dataTable(context, ["Mã môn", "Môn học", "Học kỳ", "Điểm / 10"], rows, "Chưa có kết quả học tập", "Kết quả học tập")}
    </section>`;
}

function catalogResults(context) {
  const { page, data, escape, user } = context;
  const info = catalog[page];
  const state = filters[page];
  const lookup = related(data);
  const list = (data[page] ?? []).filter((item) =>
    matches(state.query, item.id, item.name) && (!state.faculty || item.facultyId === state.faculty));
  const columns = [info.code, info.name];
  if (page === "faculties") columns.push("Số lớp");
  if (page === "classes") columns.push("Khoa phụ trách", "Khóa học", "Số sinh viên");
  if (page === "subjects") columns.push("Số tín chỉ");
  const hasActions = canManage(user) && (page === "classes" || !isScopedStaff(user));
  if (hasActions) columns.push("Thao tác");
  const rows = clipPage(list, state).map((item) => {
    const itemId = escape(item.id);
    return `<tr>
      <td class="record-code">${itemId}</td>
      <td><div class="record-catalog-name"><span class="record-symbol">${context.icon(info.icon)}</span><strong>${escape(item.name)}</strong></div></td>
      ${page === "faculties" ? `<td>${(data.classes ?? []).filter((classItem) => classItem.facultyId === item.id).length}</td>` : ""}
      ${page === "classes" ? `<td>${escape(lookup.faculty.get(item.facultyId)?.name ?? "—")}</td><td>${escape(item.cohort ?? "—")}</td>
        <td>${(data.students ?? []).filter((student) => student.classId === item.id).length}</td>` : ""}
      ${page === "subjects" ? `<td>${escape(item.credits)}</td>` : ""}
      ${hasActions ? `<td><div class="record-row-actions">${canEditCatalog(context, item) ? iconButton(context, "Chỉnh sửa", "pencil", `data-record-action="catalog-edit" data-record-id="${itemId}"`) : ""}</div></td>` : ""}
    </tr>`;
  }).join("");
  return dataTable(context, columns, rows, `Không tìm thấy ${info.singular} phù hợp`, `Danh sách ${info.singular}`) +
    pagination(context, state, list.length, info.singular);
}

function catalogPage(context) {
  const { page, data, escape } = context;
  const info = catalog[page];
  const state = filters[page];
  const tools = searchField(context, state.query, info.placeholder) +
    (page === "classes" ? filterSelect("faculty", "Lọc theo khoa", blankOption("Tất cả khoa") + options(data.faculties ?? [], state.faculty, escape)) : "") +
    `<span data-record-clear>${clearFiltersButton(context, state)}</span>`;
  return pageHeader(context, info.title, info.description,
    canCreateCatalog(context) ? button(context, `Thêm ${info.singular}`, "plus", 'data-record-action="catalog-create"') : "") +
    tableSection(context, `Danh sách ${info.singular}`, `Tra cứu theo mã hoặc ${info.name.toLowerCase()}.`, tools, catalogResults(context));
}

function gradeResults(context) {
  const { data, escape, user } = context;
  const state = filters.grades;
  const lookup = related(data);
  const list = (data.grades ?? []).filter((grade) => {
    const student = lookup.student.get(grade.studentId);
    return matches(state.query, grade.studentId, student?.name) && (!state.classId || student?.classId === state.classId) &&
      (!state.subjectId || grade.subjectId === state.subjectId) && (!state.semester || grade.semester === state.semester);
  });
  const columns = ["Sinh viên", "Lớp", "Môn học", "Học kỳ", "Điểm / 10"];
  if (canGrade(user)) columns.push("Thao tác");
  const rows = clipPage(list, state).map((grade) => {
    const student = lookup.student.get(grade.studentId);
    const classItem = lookup.class.get(student?.classId);
    const itemId = escape(grade.id);
    return `<tr>
      <td><div class="record-person">${avatar(student ?? { id: grade.studentId })}<div>
        <strong>${escape(student?.name ?? grade.studentId)}</strong><span>${escape(grade.studentId)}</span>
      </div></div></td>
      <td>${escape(classItem?.name ?? student?.classId ?? "—")}</td>
      <td>${escape(lookup.subject.get(grade.subjectId)?.name ?? grade.subjectId)}</td>
      <td>${escape(grade.semester)}</td><td>${scoreBadge(grade.score)}</td>
      ${canGrade(user) ? `<td><div class="record-row-actions">${iconButton(context, "Cập nhật điểm", "pencil", `data-record-action="grade-edit" data-record-id="${itemId}"`)}</div></td>` : ""}
    </tr>`;
  }).join("");
  return dataTable(context, columns, rows, "Không tìm thấy kết quả phù hợp", "Danh sách kết quả học tập") +
    pagination(context, state, list.length, "kết quả");
}

function semesters(grades) {
  return [...new Set((grades ?? []).map((grade) => grade.semester).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
}

function gradesPage(context) {
  const { data, user, escape } = context;
  const state = filters.grades;
  const tools = searchField(context, state.query, "Nhập tên hoặc mã sinh viên…") +
    filterSelect("classId", "Lọc theo lớp", classChoices(context, state.classId)) +
    filterSelect("subjectId", "Lọc theo môn học", blankOption("Tất cả môn học") + options(data.subjects ?? [], state.subjectId, escape)) +
    filterSelect("semester", "Lọc theo học kỳ", blankOption("Tất cả học kỳ") +
      options(semesters(data.grades).map((id) => ({ id, name: id })), state.semester, escape)) +
    `<span data-record-clear>${clearFiltersButton(context, state)}</span>`;
  return pageHeader(context, "Kết quả học tập", "Tra cứu và cập nhật điểm theo lớp, môn học và học kỳ.",
    canGrade(user) ? button(context, "Nhập điểm", "plus", 'data-record-action="grade-create"') : "") +
    tableSection(context, "Bảng điểm", "Điểm học tập được ghi nhận theo thang điểm 10.", tools, gradeResults(context));
}

function textField(context, label, key, value, attributes = "", extraClass = "") {
  return `<label class="field record-field ${extraClass}"><span>${label}</span>
    <input name="${key}" value="${context.escape(value ?? "")}" ${attributes}>
  </label>`;
}

function selectField(label, key, choices, extraClass = "") {
  return `<label class="field record-field ${extraClass}"><span>${label}</span><select name="${key}" required>${choices}</select></label>`;
}

function codeField(context, label, item) {
  return textField(context, label, "id", item?.id,
    `required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]*" title="Chỉ dùng chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới"${item ? " readonly" : ""}`);
}

function assignedClassIds(user) {
  if (Array.isArray(user.scope)) return user.scope;
  return user.scope?.classIds ?? [];
}

function isScopedStaff(user) {
  return user.role === "staff" && assignedClassIds(user).length > 0;
}

function canCreateCatalog(context) {
  return canManage(context.user) && !isScopedStaff(context.user);
}

function canEditCatalog(context, item) {
  if (!canManage(context.user)) return false;
  if (!isScopedStaff(context.user)) return true;
  return context.page === "classes" && assignedClassIds(context.user).includes(item.id);
}

function studentFields(context, student) {
  const { data, escape } = context;
  const classItems = data.classes ?? [];
  const genders = ["Nam", "Nữ", "Khác"].map((id) => ({ id, name: id }));
  return `<div class="field-grid record-field-grid">
    ${codeField(context, "Mã sinh viên", student)}
    ${textField(context, "Họ và tên", "name", student?.name, 'required maxlength="100" autocomplete="off"')}
    ${textField(context, "Ngày sinh", "dob", student?.dob, 'type="date" required')}
    ${selectField("Giới tính", "gender", blankOption("Chọn giới tính") + options(genders, student?.gender, escape))}
    ${textField(context, "Email", "email", student?.email, 'type="email" required maxlength="180" autocomplete="off"', "record-field-wide")}
    ${selectField("Lớp", "classId", blankOption("Chọn lớp") + options(classItems, student?.classId, escape,
      (item) => item.name === item.id ? item.name : `${item.name} (${item.id})`))}
    ${selectField("Trạng thái", "status", statusOptions(student?.status ?? "active", escape))}
    <label class="field record-field record-field-wide"><span>Địa chỉ</span>
      <textarea name="address" rows="2" maxlength="220">${escape(student?.address ?? "")}</textarea>
    </label>
  </div>`;
}

function catalogFields(context, item) {
  const { page, data, escape } = context;
  const info = catalog[page];
  let moreFields = "";
  if (page === "classes") {
    moreFields = selectField("Khoa phụ trách", "facultyId", blankOption("Chọn khoa") + options(data.faculties ?? [], item?.facultyId, escape)) +
      textField(context, "Khóa học", "cohort", item?.cohort, 'required maxlength="30" placeholder="Ví dụ 2024–2028"');
  }
  if (page === "subjects") {
    moreFields = textField(context, "Số tín chỉ", "credits", item?.credits, 'type="number" required min="1" max="30" step="1"');
  }
  return `<div class="field-grid record-field-grid">
    ${codeField(context, info.code, item)}${textField(context, info.name, "name", item?.name, `required maxlength="${page === "subjects" ? 120 : 100}"`)}${moreFields}
  </div>`;
}

function gradeFields(context, grade) {
  const { data, escape } = context;
  const students = data.students ?? [];
  const subjects = data.subjects ?? [];
  return `<div class="field-grid record-field-grid">
    ${selectField("Sinh viên", "studentId", blankOption("Chọn sinh viên") +
      options(students, grade?.studentId, escape, (item) => `${item.name} (${item.id})`), "record-field-wide")}
    ${selectField("Môn học", "subjectId", blankOption("Chọn môn học") +
      options(subjects, grade?.subjectId, escape, (item) => `${item.name} (${item.id})`), "record-field-wide")}
    ${textField(context, "Học kỳ", "semester", grade?.semester ?? filters.grades.semester,
      'required maxlength="60" list="record-semesters" placeholder="Ví dụ HK1 · 2025–2026"')}
    <datalist id="record-semesters">${semesters(data.grades).map((value) => `<option value="${escape(value)}"></option>`).join("")}</datalist>
    ${textField(context, "Điểm (0–10)", "score", grade?.score, 'type="number" min="0" max="10" step="0.01" required inputmode="decimal"')}
  </div>`;
}

async function persist(context, resource, item, formData) {
  const body = Object.fromEntries(formData);
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === "string") body[key] = value.trim();
  }
  if (item) delete body.id;
  if (resource === "subjects") body.credits = Number(body.credits);
  if (resource === "grades") body.score = Number(body.score);
  const path = `/api/${resource}${item ? "/" + encodeURIComponent(item.id) : ""}`;
  return context.api(path, { method: item ? "PATCH" : "POST", body });
}

function studentDialog(context, student) {
  context.openDialog({
    title: student ? "Chỉnh sửa hồ sơ" : "Thêm sinh viên",
    description: student ? `Cập nhật thông tin của ${student.name}.` : "Nhập thông tin để tạo hồ sơ sinh viên.",
    body: studentFields(context, student),
    submitLabel: student ? "Lưu thay đổi" : "Thêm sinh viên",
    onSubmit: async (formData) => {
      await persist(context, "students", student, formData);
      await context.reload();
      context.notify(student ? "Đã cập nhật hồ sơ sinh viên." : "Đã thêm sinh viên.");
    },
  });
}

function catalogDialog(context, item) {
  const { page } = context;
  const info = catalog[page];
  context.openDialog({
    title: item ? `Chỉnh sửa ${info.singular}` : `Thêm ${info.singular}`,
    description: item ? `Cập nhật thông tin ${info.singular}.` : `Nhập thông tin để thêm ${info.singular} vào danh mục.`,
    body: catalogFields(context, item),
    submitLabel: item ? "Lưu thay đổi" : `Thêm ${info.singular}`,
    onSubmit: async (formData) => {
      await persist(context, page, item, formData);
      await context.reload();
      context.notify(item ? `Đã cập nhật ${info.singular}.` : `Đã thêm ${info.singular}.`);
    },
  });
}

function gradeDialog(context, grade) {
  context.openDialog({
    title: grade ? "Cập nhật điểm" : "Nhập điểm",
    description: "Chọn sinh viên và môn học, sau đó nhập học kỳ và điểm theo thang điểm 10.",
    body: gradeFields(context, grade),
    submitLabel: "Lưu điểm",
    onSubmit: async (formData) => {
      if (formData.get("score") === "") throw new Error("Vui lòng nhập điểm.");
      await persist(context, "grades", grade, formData);
      await context.reload();
      context.notify("Đã lưu kết quả học tập.");
    },
  });
}

function deleteDialog(context, student) {
  context.openDialog({
    title: "Xóa hồ sơ sinh viên",
    description: "Hồ sơ sẽ được lưu trữ và ẩn khỏi danh sách đang quản lý.",
    body: `<p class="record-confirm-copy">Bạn muốn xóa hồ sơ <strong>${context.escape(student.name)}</strong> (${context.escape(student.id)})?</p>`,
    submitLabel: "Xóa hồ sơ",
    onSubmit: async () => {
      await context.api(`/api/students/${encodeURIComponent(student.id)}`, { method: "DELETE" });
      await context.reload();
      await context.navigate("/students");
      context.notify("Đã xóa hồ sơ sinh viên.");
    },
  });
}

function findStudent(context, id) {
  return (context.data.students ?? []).find((item) => item.id === id);
}

function studentPath(path = "") {
  const pieces = path.split("/").filter(Boolean);
  if (pieces[0] !== "students") return {};
  try {
    return { id: pieces[1] ? decodeURIComponent(pieces[1]) : "", action: pieces[2] };
  } catch {
    return {};
  }
}

function studentEditor(context, student) {
  if (!canManage(context.user)) return studentDetail(context, student, false);
  return pageHeader(context, student ? "Chỉnh sửa hồ sơ" : "Thêm sinh viên",
    student ? `Cập nhật thông tin của ${student.name}.` : "Nhập thông tin để tạo hồ sơ sinh viên.",
    button(context, "Danh sách sinh viên", "chevron-left", 'data-record-link="/students"', "outline")) +
    `<section class="panel record-panel record-editor">
      <form data-record-student-form${student ? ` data-record-id="${context.escape(student.id)}"` : ""}>
        ${studentFields(context, student)}
        <p role="alert" data-record-form-error hidden></p>
        <div class="record-form-actions">
          ${button(context, "Hủy", "", `data-record-link="/students${student ? "/" + encodeURIComponent(student.id) : ""}"`, "outline")}
          <button type="submit" class="btn btn-primary">${student ? "Lưu thay đổi" : "Thêm sinh viên"}</button>
        </div>
      </form>
    </section>`;
}

export function recordsPage(context) {
  const { page, path, user } = context;
  if (filterOwner !== user.username) {
    filterOwner = user.username;
    Object.values(filters).forEach(clearFilterState);
  }
  if (page === "profile" || page === "my-profile") {
    return studentDetail(context, findStudent(context, user.studentId), true);
  }
  if (page === "students" || page === "student-detail") {
    const { id, action } = studentPath(path);
    if (id === "create") return studentEditor(context);
    if (id) {
      const student = findStudent(context, id);
      return action === "edit" && student ? studentEditor(context, student) : studentDetail(context, student, false);
    }
    return studentsPage(context);
  }
  if (catalog[page]) return catalogPage(context);
  if (page === "grades") return gradesPage(context);
  return "";
}

function resultsFor(context) {
  if (context.page === "students") return studentResults(context);
  if (context.page === "grades") return gradeResults(context);
  return catalogResults(context);
}

function refreshResults(context, root) {
  const results = root.querySelector("[data-record-results]");
  if (results) results.innerHTML = resultsFor(context);
  const clear = root.querySelector("[data-record-clear]");
  const state = filters[context.page];
  if (clear && state) clear.innerHTML = clearFiltersButton(context, state);
}

function resetFilters(context, root) {
  const state = filters[context.page];
  if (!state) return;
  clearFilterState(state);
  for (const input of root.querySelectorAll("[data-record-filter]")) input.value = "";
  if (context.page === "students") {
    const select = root.querySelector('[data-record-filter="classId"]');
    if (select) select.innerHTML = classChoices(context, "");
  }
  refreshResults(context, root);
  root.querySelector('[data-record-filter="query"]')?.focus();
}

function filterChange(context, root, input) {
  const state = filters[context.page];
  const key = input.dataset.recordFilter;
  if (!state || !Object.hasOwn(state, key)) return;
  state[key] = input.value;
  state.index = 0;
  if (context.page === "students" && key === "faculty") {
    const select = root.querySelector('[data-record-filter="classId"]');
    state.classId = "";
    if (select) select.innerHTML = classChoices(context, "", state.faculty);
  }
  refreshResults(context, root);
}

function changePage(context, root, direction) {
  const state = filters[context.page];
  if (!state) return;
  state.index = Math.max(0, state.index + direction);
  refreshResults(context, root);
  const first = root.querySelector(direction > 0 ? '[data-record-action="next"]:not(:disabled)' : '[data-record-action="prev"]:not(:disabled)');
  const second = root.querySelector('[data-record-action="next"]:not(:disabled), [data-record-action="prev"]:not(:disabled)');
  (first ?? second)?.focus({ preventScroll: true });
}

function onRecordAction(context, root, buttonItem) {
  const { recordAction: action, recordId: id } = buttonItem.dataset;
  const { page, data, user } = context;
  if (action === "clear") return resetFilters(context, root);
  if (action === "prev" || action === "next") return changePage(context, root, action === "next" ? 1 : -1);
  if (action === "student-create" && canManage(user)) return studentDialog(context);
  if (action === "student-edit" || action === "student-delete") {
    const student = findStudent(context, id);
    if (!student || !canManage(user)) return;
    if (action === "student-edit") return studentDialog(context, student);
    return deleteDialog(context, student);
  }
  if (action === "catalog-create" && catalog[page] && canCreateCatalog(context)) return catalogDialog(context);
  if (action === "catalog-edit" && catalog[page]) {
    const item = data[page]?.find((entry) => entry.id === id);
    if (item && canEditCatalog(context, item)) return catalogDialog(context, item);
  }
  if (action === "grade-create" && canGrade(user)) return gradeDialog(context);
  if (action === "grade-edit" && canGrade(user)) {
    const grade = data.grades?.find((entry) => entry.id === id);
    if (grade) return gradeDialog(context, grade);
  }
}

async function submitStudentEditor(context, form) {
  const student = findStudent(context, form.dataset.recordId);
  const errorField = form.querySelector("[data-record-form-error]");
  const submit = form.querySelector('[type="submit"]');
  errorField.hidden = true;
  submit.disabled = true;
  try {
    const formData = new FormData(form);
    const result = await persist(context, "students", student, formData);
    const savedId = result?.item?.id ?? result?.id ?? student?.id ?? String(formData.get("id")).trim().toUpperCase();
    await context.reload();
    await context.navigate(`/students/${encodeURIComponent(savedId)}`);
    context.notify(student ? "Đã cập nhật hồ sơ sinh viên." : "Đã thêm sinh viên.");
  } catch (error) {
    errorField.textContent = error.message || "Không thể lưu hồ sơ.";
    errorField.hidden = false;
  } finally {
    submit.disabled = false;
  }
}

export function bindRecords(context) {
  const root = document.querySelector("#page-content");
  if (!root || !(context.page in filters || ["profile", "my-profile", "student-detail"].includes(context.page))) return;
  bindings.get(root)?.abort();
  const controller = new AbortController();
  bindings.set(root, controller);
  const listenerOptions = { signal: controller.signal };
  root.addEventListener("click", (event) => {
    const link = event.target.closest("[data-record-link]");
    if (link && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
      event.preventDefault();
      context.navigate(link.dataset.recordLink, { focus: true });
      return;
    }
    const action = event.target.closest("[data-record-action]");
    if (action && !action.disabled) onRecordAction(context, root, action);
  }, listenerOptions);
  root.addEventListener("input", (event) => {
    const input = event.target;
    if (input.matches('input[data-record-filter="query"]')) filterChange(context, root, input);
  }, listenerOptions);
  root.addEventListener("change", (event) => {
    const input = event.target;
    if (input.matches("select[data-record-filter]")) filterChange(context, root, input);
  }, listenerOptions);
  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-record-student-form]");
    if (!form) return;
    event.preventDefault();
    void submitStudentEditor(context, form);
  }, listenerOptions);
}
