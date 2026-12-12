import { ApiError, academicCollections, auditEntry, insert, record, rows, statement, update } from './api-db.js';

export const entities = {
    students: 'sinh viên',
    faculties: 'khoa',
    classes: 'lớp',
    subjects: 'môn học',
    grades: 'kết quả học tập',
};

const ordered = ['students', 'faculties', 'classes', 'subjects', 'grades'];
const genders = ['Nam', 'Nữ', 'Khác'];
const studentStatuses = ['active', 'paused', 'graduated'];

export function stringField(value, label, maxLength, required = true) {
    if (typeof value !== 'string') throw new ApiError(400, `${label} không hợp lệ.`);
    const text = value.trim();
    if (!text && required) throw new ApiError(400, `Vui lòng nhập ${label.toLowerCase()}.`);
    if (text.length > maxLength) throw new ApiError(400, `${label} tối đa ${maxLength} ký tự.`);
    return text;
}

export function idField(value, label, maxLength = 32) {
    const id = stringField(value, label, maxLength).toUpperCase();
    if (!/^[A-Z0-9_-]+$/.test(id)) {
        throw new ApiError(400, `${label} chỉ gồm chữ cái, chữ số, dấu gạch ngang hoặc gạch dưới.`);
    }
    return id;
}

function dateField(value) {
    const date = stringField(value, 'Ngày sinh', 10);
    const parsed = new Date(date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime())
        || parsed.toISOString().slice(0, 10) !== date || parsed.getTime() > Date.now()) {
        throw new ApiError(400, 'Ngày sinh không hợp lệ.');
    }
    return date;
}

export function choiceField(value, allowed, label) {
    if (!allowed.includes(value)) throw new ApiError(400, `${label} không hợp lệ.`);
    return value;
}

function numberField(value, label, minimum, maximum, integer = false) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum
        || (integer && !Number.isInteger(value))) {
        throw new ApiError(400, `${label} phải ${integer ? 'là số nguyên ' : ''}từ ${minimum} đến ${maximum}.`);
    }
    return value;
}

const validateResource = {
    students(body) {
        const email = stringField(body.email, 'Email', 180);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new ApiError(400, 'Email không đúng định dạng.');
        }
        return {
            name: stringField(body.name, 'Họ và tên', 100),
            dob: dateField(body.dob),
            gender: choiceField(body.gender, genders, 'Giới tính'),
            email,
            address: stringField(body.address ?? '', 'Địa chỉ', 220, false),
            classId: idField(body.classId, 'Mã lớp'),
            status: choiceField(body.status ?? 'active', studentStatuses, 'Trạng thái'),
        };
    },
    faculties(body) {
        return { name: stringField(body.name, 'Tên khoa', 100) };
    },
    classes(body) {
        return {
            name: stringField(body.name, 'Tên lớp', 100),
            facultyId: idField(body.facultyId, 'Mã khoa'),
            cohort: stringField(body.cohort, 'Khóa học', 30),
        };
    },
    subjects(body) {
        return {
            name: stringField(body.name, 'Tên môn học', 120),
            credits: numberField(body.credits, 'Số tín chỉ', 1, 30, true),
        };
    },
    grades(body) {
        return {
            studentId: idField(body.studentId, 'Mã sinh viên'),
            subjectId: idField(body.subjectId, 'Mã môn học'),
            semester: stringField(body.semester, 'Học kỳ', 60),
            score: numberField(body.score, 'Điểm', 0, 10),
        };
    },
};

async function requireReference(db, entity, id) {
    const filter = entity === 'students' ? 'AND deletedAt IS NULL' : '';
    const found = await record(db, `SELECT * FROM ${entity} WHERE id = ? ${filter}`, [id]);
    if (!found) throw new ApiError(400, `Không tìm thấy ${entities[entity]} với mã ${id}.`);
    return found;
}

function scopeOf(user) {
    return typeof user.scope === 'string' ? JSON.parse(user.scope) : user.scope;
}

function permitted(ids, id) {
    return !ids?.length || ids.includes(id);
}

function noPermission() {
    throw new ApiError(403, 'Bạn không có quyền thực hiện thao tác này.');
}

function requireClass(user, classId) {
    if (!permitted(scopeOf(user)?.classIds, classId)) noPermission();
}

function requireSubject(user, subjectId) {
    if (!permitted(scopeOf(user)?.subjectIds, subjectId)) noPermission();
}

async function verifyAccess(db, user, table, item) {
    if (table === 'students') {
        requireClass(user, item.classId);
        await requireReference(db, 'classes', item.classId);
    } else if (table === 'classes') {
        requireClass(user, item.id);
        await requireReference(db, 'faculties', item.facultyId);
        const classIds = scopeOf(user)?.classIds;
        if (classIds?.length) {
            const linked = await rows(db, 'SELECT id FROM classes WHERE facultyId = ?', [item.facultyId]);
            if (!linked.some(row => classIds.includes(row.id))) noPermission();
        }
    } else if (table === 'faculties') {
        const classIds = scopeOf(user)?.classIds;
        if (classIds?.length) {
            const linked = await rows(db, 'SELECT id FROM classes WHERE facultyId = ?', [item.id]);
            if (!linked.length || linked.some(row => !classIds.includes(row.id))) noPermission();
        }
    } else if (table === 'subjects') {
        requireSubject(user, item.id);
    } else if (table === 'grades') {
        const student = await requireReference(db, 'students', item.studentId);
        requireClass(user, student.classId);
        requireSubject(user, item.subjectId);
        await requireReference(db, 'subjects', item.subjectId);
    }
}

export async function academicData(db, includeDeleted = false) {
    const queries = ordered.map(table => {
        const fields = academicCollections[table].join(', ');
        if (table !== 'students') return statement(db, `SELECT ${fields} FROM ${table} ORDER BY id`);
        if (includeDeleted) return statement(db, `SELECT ${fields}, deletedAt FROM students ORDER BY id`);
        return statement(db, `SELECT ${fields} FROM students WHERE deletedAt IS NULL ORDER BY id`);
    });
    const results = await db.batch(queries);
    return Object.fromEntries(ordered.map((table, index) => [table, results[index].results]));
}

export async function listAcademic(db, user) {
    const [data, activity] = await Promise.all([
        academicData(db),
        user.role === 'student'
            ? []
            : user.role === 'admin'
                ? rows(db, 'SELECT id, username, action, entity, detail, createdAt FROM audit ORDER BY createdAt DESC LIMIT 8')
                : rows(db, 'SELECT id, username, action, entity, detail, createdAt FROM audit WHERE accountId = ? ORDER BY createdAt DESC LIMIT 8', [user.id]),
    ]);
    const scope = scopeOf(user);
    if (user.role === 'student') {
        data.students = data.students.filter(item => item.id === user.studentId);
        const classIds = new Set(data.students.map(item => item.classId));
        data.classes = data.classes.filter(item => classIds.has(item.id));
    } else if (scope?.classIds?.length) {
        data.classes = data.classes.filter(item => scope.classIds.includes(item.id));
        const classIds = new Set(data.classes.map(item => item.id));
        data.students = data.students.filter(item => classIds.has(item.classId));
    }
    if (user.role === 'student' || scope?.classIds?.length) {
        const facultyIds = new Set(data.classes.map(item => item.facultyId));
        data.faculties = data.faculties.filter(item => facultyIds.has(item.id));
    }
    if (scope?.subjectIds?.length) {
        data.subjects = data.subjects.filter(item => scope.subjectIds.includes(item.id));
    }

    const studentIds = new Set(data.students.map(item => item.id));
    const subjectIds = new Set(data.subjects.map(item => item.id));
    data.grades = data.grades.filter(item => studentIds.has(item.studentId) && subjectIds.has(item.subjectId));
    if (user.role === 'student') {
        const gradedSubjects = new Set(data.grades.map(item => item.subjectId));
        data.subjects = data.subjects.filter(item => gradedSubjects.has(item.id));
    }
    return { ...data, activity };
}

export async function changeAcademic(db, user, table, id, method, body) {
    if (user.role === 'student' || (user.role === 'teacher' && table !== 'grades')) noPermission();
    if (method === 'DELETE' && table !== 'students') {
        throw new ApiError(405, 'Chức năng này không hỗ trợ xóa dữ liệu.');
    }

    if (method !== 'POST') {
        const filter = table === 'students' ? 'AND deletedAt IS NULL' : '';
        const found = await record(db, `SELECT * FROM ${table} WHERE id = ? ${filter}`, [id]);
        if (!found) throw new ApiError(404, `Không tìm thấy ${entities[table]} với mã ${id}.`);
        await verifyAccess(db, user, table, found);
        if (method === 'DELETE') {
            const deletedAt = new Date().toISOString();
            const results = await db.batch([
                update(db, table, id, { deletedAt }, 'AND deletedAt IS NULL'),
                statement(db, 'DELETE FROM sessions WHERE accountId IN (SELECT id FROM accounts WHERE studentId = ?)', [id]),
                auditEntry(db, user, 'Lưu trữ', table, `Lưu trữ hồ sơ ${found.name} (${id})`),
            ]);
            if (!results[0].meta.changes) throw new ApiError(404, 'Hồ sơ đã được lưu trữ.');
            return { ok: true };
        }
        const values = validateResource[table]({ ...found, ...body });
        await verifyAccess(db, user, table, { id, ...values });
        const label = values.name ? `${values.name} (${id})` : `${values.studentId} · ${values.subjectId}`;
        const results = await db.batch([
            update(db, table, id, values, filter),
            auditEntry(db, user, 'Cập nhật', table, `Cập nhật ${entities[table]} ${label}`),
        ]);
        if (!results[0].meta.changes) throw new ApiError(404, `Không tìm thấy ${entities[table]}.`);
        return { id, ...values, ...(table === 'students' ? { createdAt: found.createdAt } : {}) };
    }

    const nextId = table === 'grades' && !body.id
        ? crypto.randomUUID().toUpperCase()
        : idField(body.id, `Mã ${entities[table]}`, table === 'grades' ? 40 : 32);
    const values = { id: nextId, ...validateResource[table](body) };
    if (table === 'students') values.createdAt = new Date().toISOString();
    await verifyAccess(db, user, table, values);
    const label = values.name ? `${values.name} (${nextId})` : `${values.studentId} · ${values.subjectId}`;
    await db.batch([
        insert(db, table, values),
        auditEntry(db, user, 'Thêm mới', table, `Thêm ${entities[table]} ${label}`),
    ]);
    return values;
}
