import { ApiError, auditEntry, ensureDemoData, insert, record, statement } from './api-db.js';

const sessionMaxAge = 8 * 60 * 60;
const cookieName = 'student_portal_session';
const encoder = new TextEncoder();
const passwordRounds = 100_000;

function bytesToHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value) {
    return Uint8Array.from(value.match(/[0-9a-f]{2}/g), hex => parseInt(hex, 16));
}

function randomHex(size) {
    return bytesToHex(crypto.getRandomValues(new Uint8Array(size)));
}

async function tokenDigest(token) {
    return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(token))));
}

async function derivePassword(password, salt) {
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: hexToBytes(salt), iterations: passwordRounds }, key, 256,
    );
    return bytesToHex(new Uint8Array(bits));
}

function equalHex(left, right) {
    if (left.length !== right.length) return false;
    let difference = 0;
    for (let i = 0; i < left.length; i++) {
        difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
    }
    return difference === 0;
}

export async function passwordDigest(password) {
    const salt = randomHex(16);
    return `${salt}:${await derivePassword(password, salt)}`;
}

export function publicUser(account) {
    const { username, name, role, studentId } = account;
    const scope = typeof account.scope === 'string' ? JSON.parse(account.scope) : account.scope;
    return { username, name, role, studentId, scope };
}

export function cookiesFor(request, value = '') {
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return {
        'Set-Cookie': `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? sessionMaxAge : 0}${secure}`,
    };
}

export function checkOrigin(request) {
    const origin = request.headers.get('origin');
    const crossSite = request.headers.get('sec-fetch-site') === 'cross-site';
    if (crossSite || (origin && origin !== new URL(request.url).origin)) {
        throw new ApiError(403, 'Yêu cầu đến từ địa chỉ chưa được phép.');
    }
}

export function checkCsrf(request, session) {
    const token = request.headers.get('x-csrf-token') || '';
    checkOrigin(request);
    if (!equalHex(session.csrf, token)) {
        throw new ApiError(403, 'Phiên làm việc không hợp lệ. Hãy tải lại trang và thử lại.');
    }
}

export async function findSession(request, db) {
    const value = request.headers.get('cookie')?.split(';').map(part => part.trim())
        .find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    if (!value || !/^[0-9a-f]{64}$/.test(value)) return null;
    const hash = await tokenDigest(value);
    return record(db, `SELECT a.id, a.username, a.name, a.role, a.studentId, a.scope, s.csrf, s.tokenHash
        FROM sessions s JOIN accounts a ON a.id = s.accountId
        LEFT JOIN students st ON st.id = a.studentId
        WHERE s.tokenHash = ? AND s.expiresAt > ? AND a.status = 'active'
        AND (a.role <> 'student' OR st.deletedAt IS NULL)`, [hash, Date.now()]);
}

export async function signIn(db, body) {
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || username.length > 40 || !password || password.length > 128) {
        throw new ApiError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu hợp lệ.');
    }
    await ensureDemoData(db);
    const account = await record(db, `SELECT a.*, st.deletedAt AS studentDeletedAt
        FROM accounts a LEFT JOIN students st ON st.id = a.studentId WHERE a.username = ?`, [username]);
    const [salt, hash] = (account?.passwordHash
        ?? 'c2eb1e0a2b7ff00827c7de20860bea0b:aa17a737d06f0a5e3f6b539738de0453c9bf48270b336d7d7262d7676d37d7d8').split(':');
    const candidate = await derivePassword(password, salt);
    if (!equalHex(candidate, hash) || !account || account.status !== 'active' || account.studentDeletedAt) {
        throw new ApiError(401, 'Tên đăng nhập hoặc mật khẩu không đúng.');
    }

    const value = randomHex(32);
    const csrf = randomHex(32);
    const tokenHash = await tokenDigest(value);
    await db.batch([
        statement(db, 'DELETE FROM sessions WHERE expiresAt <= ?', [Date.now()]),
        insert(db, 'sessions', { tokenHash, accountId: account.id, csrf, expiresAt: Date.now() + sessionMaxAge * 1000 }),
        auditEntry(db, account, 'Đăng nhập', 'session', 'Đăng nhập vào hệ thống'),
    ]);
    return { session: { user: publicUser(account), csrf }, value };
}

export async function signOut(db, session) {
    await db.batch([
        statement(db, 'DELETE FROM sessions WHERE tokenHash = ?', [session.tokenHash]),
        auditEntry(db, session, 'Đăng xuất', 'session', 'Kết thúc phiên làm việc'),
    ]);
}
