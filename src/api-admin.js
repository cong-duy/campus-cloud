import { ApiError, auditEntry, insert, record, rows, statement, update } from './api-db.js';
import { passwordDigest, publicUser } from './api-auth.js';
import { academicData, choiceField, idField, stringField } from './api-records.js';

const roles = ['admin', 'staff', 'teacher', 'student'];
const accountStatuses = ['active', 'disabled'];

function presentAccount(row) {
    return { id: row.id, ...publicUser(row), status: row.status, createdAt: row.createdAt };
}

export async function listAccounts(db) {
    const accounts = await rows(db, 'SELECT id, username, name, role, studentId, scope, status, createdAt FROM accounts ORDER BY createdAt, username');
    return { accounts: accounts.map(presentAccount) };
}

async function assignedIds(db, table, values, label) {
    if (values == null) return [];
    if (!Array.isArray(values) || values.length > 50) {
        throw new ApiError(400, `Danh sách ${label} không hợp lệ.`);
    }
    const ids = [...new Set(values.map(value => idField(value, `Mã ${label}`)))];
    if (!ids.length) return [];
    const existing = new Set((await rows(db, `SELECT id FROM ${table}`)).map(row => row.id));
    if (ids.some(id => !existing.has(id))) throw new ApiError(400, `Phân công chứa ${label} chưa tồn tại.`);
    return ids;
}

async function accountFields(db, input) {
    const username = stringField(input.username, 'Tên đăng nhập', 40).toLowerCase();
    if (!/^[a-z0-9_.-]+$/.test(username)) {
        throw new ApiError(400, 'Tên đăng nhập chỉ gồm chữ cái, chữ số, dấu chấm, dấu gạch ngang hoặc gạch dưới.');
    }
    const name = stringField(input.name, 'Tên hiển thị', 100);
    const role = choiceField(input.role, roles, 'Vai trò');
    const status = choiceField(input.status ?? 'active', accountStatuses, 'Trạng thái');
    let studentId = null;
    let scope = null;
    if (role === 'student') {
        studentId = idField(input.studentId, 'Mã sinh viên liên kết');
        const student = await record(db, 'SELECT id FROM students WHERE id = ? AND deletedAt IS NULL', [studentId]);
        if (!student) throw new ApiError(400, 'Hồ sơ sinh viên liên kết không tồn tại hoặc đã được lưu trữ.');
    }
    if (role === 'teacher' || role === 'staff') {
        if (input.scope != null && (typeof input.scope !== 'object' || Array.isArray(input.scope))) {
            throw new ApiError(400, 'Phạm vi phân công không hợp lệ.');
        }
        const [classIds, subjectIds] = await Promise.all([
            assignedIds(db, 'classes', input.scope?.classIds, 'lớp'),
            assignedIds(db, 'subjects', input.scope?.subjectIds, 'môn học'),
        ]);
        if (role === 'teacher' && !classIds.length) {
            throw new ApiError(400, 'Vui lòng phân công ít nhất một lớp cho giảng viên.');
        }
        if (classIds.length || subjectIds.length) scope = JSON.stringify({ classIds, subjectIds });
    }
    return { username, name, role, status, studentId, scope };
}

async function newPassword(value) {
    if (typeof value !== 'string' || value.length < 8 || value.length > 128 || value.trim().length < 8) {
        throw new ApiError(400, 'Mật khẩu phải có từ 8 đến 128 ký tự.');
    }
    return passwordDigest(value);
}

export async function changeAccount(db, session, id, method, body) {
    if (method === 'POST') {
        const fields = await accountFields(db, body);
        const account = {
            id: crypto.randomUUID(),
            ...fields,
            passwordHash: await newPassword(body.password),
            createdAt: new Date().toISOString(),
        };
        await db.batch([
            insert(db, 'accounts', account),
            auditEntry(db, session, 'Thêm mới', 'accounts', `Tạo tài khoản ${account.username}`),
        ]);
        return { account: presentAccount(account) };
    }

    const existing = await record(db, 'SELECT * FROM accounts WHERE id = ?', [id]);
    if (!existing) throw new ApiError(404, 'Không tìm thấy tài khoản.');
    const fields = await accountFields(db, { ...presentAccount(existing), ...body });
    if (existing.id === session.id && (fields.role !== 'admin' || fields.status !== 'active')) {
        throw new ApiError(409, 'Bạn cần giữ quyền quản trị cho tài khoản đang đăng nhập.');
    }

    const passwordChanged = body.password != null && body.password !== '';
    if (passwordChanged) fields.passwordHash = await newPassword(body.password);
    const changes = [update(db, 'accounts', id, fields)];
    if (passwordChanged || ['role', 'status', 'studentId', 'scope'].some(key => fields[key] !== existing[key])) {
        changes.push(statement(db, 'DELETE FROM sessions WHERE accountId = ? AND tokenHash <> ?', [id, session.tokenHash]));
    }
    changes.push(auditEntry(db, session, 'Cập nhật', 'accounts', `Cập nhật tài khoản ${fields.username}`));
    await db.batch(changes);
    return { account: presentAccount({ ...existing, ...fields }) };
}

export async function listAudit(db) {
    const activity = await rows(db, 'SELECT id, username, action, entity, detail, createdAt FROM audit ORDER BY createdAt DESC LIMIT 500');
    return { activity };
}

function backupDetails(row) {
    const { id, createdAt, size, restoredAt } = row;
    return { id, createdAt, size, counts: JSON.parse(row.counts), restoredAt };
}

export async function listBackups(db) {
    const backups = await rows(db, 'SELECT id, createdAt, size, counts, restoredAt FROM backups ORDER BY createdAt DESC');
    return { backups: backups.map(backupDetails) };
}

function countRecords(data) {
    return Object.fromEntries(Object.entries(data).map(([key, records]) => [key, records.length]));
}

export async function createBackup(db, session) {
    const createdAt = new Date().toISOString();
    const records = await academicData(db, true);
    const snapshot = JSON.stringify({ version: 1, createdAt, records });
    const size = new TextEncoder().encode(snapshot).length;
    if (size > 1_500_000) {
        throw new ApiError(409, 'Dữ liệu đã vượt dung lượng bản sao lưu của môi trường thử nghiệm.');
    }
    const backup = { id: crypto.randomUUID(), createdAt, size, counts: JSON.stringify(countRecords(records)), snapshot };
    await db.batch([
        insert(db, 'backups', backup),
        auditEntry(db, session, 'Sao lưu', 'backups', `Tạo bản sao lưu ${backup.id.slice(0, 8).toUpperCase()}`),
    ]);
    return { backup: backupDetails(backup) };
}

export async function downloadBackup(db, id) {
    const backup = await record(db, 'SELECT snapshot FROM backups WHERE id = ?', [id]);
    if (!backup) throw new ApiError(404, 'Không tìm thấy bản sao lưu.');
    return { snapshot: JSON.parse(backup.snapshot) };
}

function validateSnapshot(snapshot) {
    const data = snapshot.records;
    const groups = ['faculties', 'classes', 'students', 'subjects', 'grades'];
    if (snapshot.version !== 1 || !data || groups.some(group => !Array.isArray(data[group]))) {
        throw new ApiError(409, 'Bản sao lưu có cấu trúc không hợp lệ.');
    }
    const ids = Object.fromEntries(groups.map(group => [group, new Set(data[group].map(row => row.id))]));
    if (groups.some(group => ids[group].size !== data[group].length || ids[group].has(undefined))
        || data.classes.some(row => !ids.faculties.has(row.facultyId))
        || data.students.some(row => !ids.classes.has(row.classId))
        || data.grades.some(row => !ids.students.has(row.studentId) || !ids.subjects.has(row.subjectId)
            || !Number.isFinite(row.score) || row.score < 0 || row.score > 10)) {
        throw new ApiError(409, 'Bản sao lưu chứa mã trùng hoặc liên kết dữ liệu không hợp lệ.');
    }
    return countRecords(data);
}

export async function verifyBackup(db, session, id) {
    const { snapshot } = await downloadBackup(db, id);
    const counts = validateSnapshot(snapshot);
    const restoredAt = new Date().toISOString();
    const staged = JSON.stringify(snapshot);
    await db.batch([
        statement(db, `INSERT INTO restore_tests (backupId, restoredAt, snapshot) VALUES (?, ?, ?)
            ON CONFLICT(backupId) DO UPDATE SET restoredAt = excluded.restoredAt, snapshot = excluded.snapshot`,
        [id, restoredAt, staged]),
        update(db, 'backups', id, { restoredAt }),
        auditEntry(db, session, 'Khôi phục thử', 'backups', `Kiểm tra phục hồi bản sao ${id.slice(0, 8).toUpperCase()}`),
    ]);
    const restored = await record(db, 'SELECT snapshot FROM restore_tests WHERE backupId = ?', [id]);
    if (restored?.snapshot !== staged) {
        throw new ApiError(409, 'Dữ liệu phục hồi không khớp với bản sao lưu.');
    }
    return { verified: true, counts, restoredAt };
}
