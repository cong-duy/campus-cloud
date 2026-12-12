import { demoData } from './api-seed.js';

export const academicCollections = {
    faculties: ['id', 'name'],
    classes: ['id', 'name', 'facultyId', 'cohort'],
    students: ['id', 'name', 'dob', 'gender', 'email', 'address', 'classId', 'status', 'createdAt'],
    subjects: ['id', 'name', 'credits'],
    grades: ['id', 'studentId', 'subjectId', 'semester', 'score'],
};

const demoAccounts = [
    {
        id: 'demo-admin', username: 'admin', name: 'Quản trị viên', role: 'admin',
        passwordHash: 'c2eb1e0a2b7ff00827c7de20860bea0b:aa17a737d06f0a5e3f6b539738de0453c9bf48270b336d7d7262d7676d37d7d8',
    },
    {
        id: 'demo-staff', username: 'canbo', name: 'Cán bộ quản lý', role: 'staff',
        passwordHash: 'dbf8471673a6e0f649b0b63a70c7c1c2:0f6dc850fa48086f08ae8803c1fbb2d1467da113541d206331a01c86f70f673f',
    },
    {
        id: 'demo-teacher', username: 'giangvien', name: 'Giảng viên', role: 'teacher',
        scope: { classIds: ['CNTT-01', 'CNTT-02'], subjectIds: [] },
        passwordHash: 'd13289586fb232b1a2ed67cc53af84b7:0836a1ca69bc2308ea0b38c0f7e88805f3fba6ef3d1666587f43d239bf7927d6',
    },
    {
        id: 'demo-student', username: 'sinhvien', name: 'Nguyễn Văn An', role: 'student', studentId: 'SV001',
        passwordHash: '44c26bfc4f2ebb417106264d6701983f:05c49da3e08fd87121b9f2e0e62149bddb6b61e03ec01e5848ca2e1fc4ae6d17',
    },
];

export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export function statement(db, sql, params = []) {
    const query = db.prepare(sql);
    return params.length ? query.bind(...params) : query;
}

export async function rows(db, sql, params) {
    const { results } = await statement(db, sql, params).all();
    return results;
}

export async function record(db, sql, params) {
    return statement(db, sql, params).first();
}

export function placeholders(length) {
    return Array(length).fill('?').join(', ');
}

export function insert(db, table, row) {
    const columns = Object.keys(row);
    return statement(db,
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders(columns.length)})`,
        Object.values(row));
}

export function update(db, table, id, row, filter = '') {
    const fields = Object.keys(row).map(column => `${column} = ?`).join(', ');
    return statement(db, `UPDATE ${table} SET ${fields} WHERE id = ? ${filter}`, [...Object.values(row), id]);
}

export function auditEntry(db, account, action, entity, detail) {
    return insert(db, 'audit', {
        id: crypto.randomUUID(),
        accountId: account.id,
        username: account.username,
        action,
        entity,
        detail,
        createdAt: new Date().toISOString(),
    });
}

function appendSeed(statements, db, table, columns, records) {
    const chunkSize = Math.floor(90 / columns.length);
    for (let i = 0; i < records.length; i += chunkSize) {
        const chunk = records.slice(i, i + chunkSize);
        const group = `(${placeholders(columns.length)})`;
        const groups = chunk.map(() => group).join(', ');
        const values = chunk.flatMap(row => columns.map(column => row[column] ?? null));
        statements.push(statement(db,
            `INSERT OR IGNORE INTO ${table} (${columns.join(', ')}) VALUES ${groups}`, values));
    }
}

export async function ensureDemoData(db) {
    const seeded = await record(db, "SELECT key FROM app_meta WHERE key = 'demo_seed_v1'");
    if (seeded) return;
    const statements = [];
    for (const [table, columns] of Object.entries(academicCollections)) {
        appendSeed(statements, db, table, columns, demoData[table]);
    }
    const accounts = demoAccounts.map(row => ({
        ...row, status: 'active', createdAt: '2026-01-05T03:00:00.000Z',
        scope: row.scope ? JSON.stringify(row.scope) : null,
    }));
    appendSeed(statements, db, 'accounts',
        ['id', 'username', 'name', 'passwordHash', 'role', 'status', 'studentId', 'scope', 'createdAt'], accounts);
    const accountIds = new Map(demoAccounts.map(row => [row.username, row.id]));
    const activity = demoData.activity.map(row => ({ ...row, accountId: accountIds.get(row.username) }));
    appendSeed(statements, db, 'audit', ['id', 'accountId', 'username', 'action', 'entity', 'detail', 'createdAt'], activity);
    statements.push(statement(db, "INSERT OR IGNORE INTO app_meta (key) VALUES ('demo_seed_v1')"));
    await db.batch(statements);
}
