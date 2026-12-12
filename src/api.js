import { ApiError } from './api-db.js';
import { checkCsrf, checkOrigin, cookiesFor, findSession, publicUser, signIn, signOut } from './api-auth.js';
import { changeAcademic, entities, idField, listAcademic } from './api-records.js';
import { changeAccount, createBackup, downloadBackup, listAccounts, listAudit, listBackups, verifyBackup } from './api-admin.js';

function json(data, status = 200, headers = {}) {
    return Response.json(data, {
        status,
        headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
    });
}

async function bodyOf(request) {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
        throw new ApiError(415, 'Yêu cầu phải sử dụng định dạng JSON.');
    }
    const source = await request.text();
    if (source.length > 16_384) throw new ApiError(413, 'Dữ liệu gửi lên quá lớn.');
    try {
        const body = JSON.parse(source);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid body');
        return body;
    } catch {
        throw new ApiError(400, 'Dữ liệu JSON không hợp lệ.');
    }
}

function roleAdmin(session) {
    if (session.role !== 'admin') {
        throw new ApiError(403, 'Chỉ quản trị viên có quyền truy cập chức năng này.');
    }
}

export async function handleApi(request, env) {
    const pathname = new URL(request.url).pathname;
    const method = request.method;
    try {
        const [resource, encodedId, extra, ...rest] = pathname.replace(/^\/api\//, '').split('/');
        if (rest.length) throw new ApiError(404, 'Không tìm thấy chức năng.');
        let id;
        try {
            id = encodedId == null ? undefined : decodeURIComponent(encodedId);
        } catch {
            throw new ApiError(400, 'Đường dẫn không hợp lệ.');
        }
        const db = env.DB;
        if (!db) throw new ApiError(503, 'Cơ sở dữ liệu chưa được kết nối.');
        if (resource === 'login' && !id && !extra && method === 'POST') {
            checkOrigin(request);
            const { session, value } = await signIn(db, await bodyOf(request));
            return json(session, 200, cookiesFor(request, value));
        }

        const session = await findSession(request, db);
        if (resource === 'session' && !id && !extra && method === 'GET') {
            return json(session ? { user: publicUser(session), csrf: session.csrf } : { user: null });
        }
        if (!session) throw new ApiError(401, 'Vui lòng đăng nhập để tiếp tục.');
        if (method !== 'GET') checkCsrf(request, session);

        if (resource === 'logout' && !id && !extra && method === 'POST') {
            await signOut(db, session);
            return json({ ok: true }, 200, cookiesFor(request));
        }
        if (resource === 'data' && !id && !extra && method === 'GET') {
            return json(await listAcademic(db, session));
        }
        if (Object.hasOwn(entities, resource) && !extra) {
            if (!id && method === 'POST') {
                return json(await changeAcademic(db, session, resource, null, method, await bodyOf(request)), 201);
            }
            if (id && (method === 'PATCH' || method === 'DELETE')) {
                const key = idField(id, `Mã ${entities[resource]}`, resource === 'grades' ? 40 : 32);
                return json(await changeAcademic(db, session, resource, key, method, method === 'PATCH' ? await bodyOf(request) : {}));
            }
        }
        if (resource === 'accounts' && !extra) {
            roleAdmin(session);
            if (!id && method === 'GET') return json(await listAccounts(db));
            if (!id && method === 'POST') return json(await changeAccount(db, session, null, method, await bodyOf(request)), 201);
            if (id && method === 'PATCH') return json(await changeAccount(db, session, id, method, await bodyOf(request)));
        }
        if (resource === 'audit' && !id && !extra && method === 'GET') {
            roleAdmin(session);
            return json(await listAudit(db));
        }
        if (resource === 'backups') {
            roleAdmin(session);
            if (!id && !extra && method === 'GET') return json(await listBackups(db));
            if (!id && !extra && method === 'POST') return json(await createBackup(db, session), 201);
            if (id && !extra && method === 'GET') return json(await downloadBackup(db, id));
            if (id && extra === 'verify' && method === 'POST') return json(await verifyBackup(db, session, id));
        }

        throw new ApiError(404, 'Không tìm thấy chức năng.');
    } catch (error) {
        if (error instanceof ApiError) return json({ error: error.message }, error.status);
        const databaseError = `${error.message} ${error.cause?.message || ''}`;
        if (databaseError.includes('UNIQUE constraint failed')) {
            const message = databaseError.includes('grades.studentId')
                ? 'Sinh viên đã có kết quả cho môn học trong học kỳ này.'
                : databaseError.includes('accounts.studentId')
                    ? 'Hồ sơ sinh viên đã được liên kết với một tài khoản.'
                    : databaseError.includes('accounts.username')
                        ? 'Tên đăng nhập đã tồn tại.'
                        : 'Mã đã tồn tại trong hệ thống.';
            return json({ error: message }, 409);
        }
        if (/FOREIGN KEY constraint failed|student_deleted/.test(databaseError)) {
            return json({ error: 'Dữ liệu liên kết đã thay đổi. Hãy tải lại trang và thử lại.' }, 409);
        }
        console.error('API failed:', method, pathname, error);
        return json({ error: 'Máy chủ gặp lỗi. Vui lòng thử lại sau.' }, 500);
    }
}
