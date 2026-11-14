// POST /api/auth/set-password — 로그인한 선생님·원장이 비밀번호를 바꾼다 (해시로만 저장).
//   Authorization: Bearer <Firebase ID 토큰>
//   body 형식 (하나):
//     { target:'students', updates:[{ studentId, studentPassword?, parentPassword? }] }   ← 선생님·원장·관리자
//     { target:'teacher', teacherId, password }                                          ← 원장·관리자
//     { target:'admin', key:'superadmin'|'director'|'directorReadonly', password, currentPassword? }
//        · 최고 관리자: 모든 키, 현재 비밀번호 없이도 가능
//        · 원장: director·directorReadonly만, 현재 비밀번호 필수
//   200 { ok:true, updated:n } · 401 unauthenticated · 403 forbidden|wrong_current · 400 bad_request
import { admin } from '../_lib/admin.js';
import { cors, jsonBody, bearer } from '../_lib/http.js';
import {
  uidFor, findStudentById, loadLegacyStudentPw, legacyTeacherPassword, loadTeachers,
  currentAdminCredential, credentialMatches, writeSecret,
} from '../_lib/accounts.js';

const STAFF = ['teacher', 'director', 'superadmin'];
const MANAGERS = ['director', 'superadmin'];
const validPw = (v) => typeof v === 'string' && v.length >= 4 && v.length <= 64 && !/[\u0000-\u001f]/.test(v);

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  let db, auth;
  try { ({ db, auth } = admin()); } catch (e) { return res.status(503).json({ error: 'unavailable' }); }

  let caller;
  try {
    const idToken = bearer(req);
    if (!idToken) return res.status(401).json({ error: 'unauthenticated' });
    caller = await auth.verifyIdToken(idToken, true); // true = 취소된 세션 거절
  } catch { return res.status(401).json({ error: 'unauthenticated' }); }
  const role = caller.role;
  const by = caller.uid;
  const body = jsonBody(req);

  try {
    if (body.target === 'students') {
      if (!STAFF.includes(role)) return res.status(403).json({ error: 'forbidden' });
      const updates = Array.isArray(body.updates) ? body.updates.slice(0, 300) : [];
      let updated = 0;
      const missing = [];
      for (const u of updates) {
        const st = await findStudentById(db, u?.studentId);
        if (!st) { missing.push(String(u?.studentId)); continue; }
        const legacy = await loadLegacyStudentPw(db, st.name).catch(() => null);
        const sid = String(st.id);
        for (const [field, uid] of [['studentPassword', uidFor.student(sid)], ['parentPassword', uidFor.parent(sid)]]) {
          if (u[field] === undefined) continue;
          if (!validPw(u[field])) return res.status(400).json({ error: 'bad_request', detail: `${st.name} ${field}` });
          await writeSecret(db, uid, u[field], { legacyPlain: legacy?.[field], by, meta: { studentId: sid } });
          await auth.revokeRefreshTokens(uid).catch(() => {}); // 사용자 기록이 아직 없으면 무시
          updated++;
        }
      }
      return res.status(200).json({ ok: true, updated, missing });
    }

    if (body.target === 'teacher') {
      if (!MANAGERS.includes(role)) return res.status(403).json({ error: 'forbidden' });
      if (!validPw(body.password)) return res.status(400).json({ error: 'bad_request' });
      const exists = (await loadTeachers(db)).some((t) => String(t.id) === String(body.teacherId));
      if (!exists) return res.status(400).json({ error: 'unknown_teacher' });
      const uid = uidFor.teacher(body.teacherId);
      await writeSecret(db, uid, body.password, { legacyPlain: await legacyTeacherPassword(db, body.teacherId), by });
      await auth.revokeRefreshTokens(uid).catch(() => {});
      return res.status(200).json({ ok: true, updated: 1 });
    }

    if (body.target === 'admin') {
      const key = body.key;
      if (!['superadmin', 'director', 'directorReadonly'].includes(key)) return res.status(400).json({ error: 'bad_request' });
      if (!validPw(body.password)) return res.status(400).json({ error: 'bad_request' });
      const isSuper = role === 'superadmin';
      if (!isSuper && !(role === 'director' && key !== 'superadmin')) return res.status(403).json({ error: 'forbidden' });
      const { cred, legacyPlain } = await currentAdminCredential(db, key);
      if (!isSuper || body.currentPassword !== undefined) {
        if (!cred || !credentialMatches(cred, String(body.currentPassword ?? ''))) return res.status(403).json({ error: 'wrong_current' });
      }
      const uid = uidFor.admin(key);
      await writeSecret(db, uid, body.password, { legacyPlain, by });
      // 자기 비밀번호를 바꾼 경우엔 지금 기기의 로그인을 유지한다
      if (uid !== caller.uid) await auth.revokeRefreshTokens(uid).catch(() => {});
      return res.status(200).json({ ok: true, updated: 1 });
    }

    return res.status(400).json({ error: 'bad_request' });
  } catch (e) {
    console.error('auth/set-password:', e);
    return res.status(503).json({ error: 'unavailable' });
  }
}
