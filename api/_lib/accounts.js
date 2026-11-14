// 🔐 계정 확인 로직 (서버 전용) — 몰입관 웹앱·수업체크·타일섬이 공유한다.
//
// 비밀번호 저장소 (전환기에는 둘 다 존재):
//   · 새 저장소  authSecrets/{uid} = { hash(scrypt), legacyFp, updatedAt, updatedBy }  ← 클라이언트 접근 금지(보안 규칙)
//   · 옛 평문    storage/paran__pw__{이름}.value = {studentPassword, parentPassword}
//                academies/default/data/teachers.teachers[].password
//                academies/default/data/settings.passwords.{superadmin,director,directorReadonly}
//
// 어느 쪽을 믿는가 (마지막에 바뀐 쪽이 이긴다):
//   · 옛 평문이 없으면 → 해시
//   · 옛 평문이 있고, 해시를 만들 때 기록한 지문(legacyFp)과 같으면 → 해시 (새 화면에서 바꾼 비밀번호)
//   · 옛 평문이 있는데 지문이 다르면 → 옛 평문 (옛 버전 앱이 그 뒤에 바꾼 것) — 로그인 성공 시 해시로 옮긴다
//   전환이 끝나면 scripts/auth-strip-legacy.mjs 가 옛 평문을 지워 해시만 남는다.
import { hashPassword, verifyPassword, plainEquals, legacyFingerprint } from './passwords.js';

export const ACADEMY_ID = 'default';
const LOCKED_PREFIX = String.fromCharCode(0); // 몰입관 웹앱의 PW_LOCKED(명부에 남긴 잠금값)
const DEFAULT_PIN = '0000'; // 옛 앱과 같은 기본값 (비밀번호 문서는 있는데 값이 비어 있을 때만)
const allowDefaultPin = () => (process.env.AUTH_ALLOW_DEFAULT_PIN || 'on') !== 'off';

export const ADMIN_KINDS = { superadmin: 'superadmin', director: 'director', 'director-readonly': 'directorReadonly' };

// main.jsx window.storage 와 같은 키 → 문서 ID 변환
export const keyToDocId = (key) => String(key).replace(/\//g, '_').replace(/:/g, '__');
export const normName = (s) => String(s || '').trim().replace(/[\s 　]/g, '').toLowerCase();
const isRealLegacy = (v) => typeof v === 'string' && v !== '' && !v.startsWith(LOCKED_PREFIX);

export const uidFor = {
  student: (id) => `s_${id}`,
  parent: (id) => `p_${id}`,
  teacher: (id) => `t_${id}`,
  admin: (key) => `a_${key}`,
};

// ── 데이터 읽기 ─────────────────────────────
async function readStorageJson(db, key) {
  const snap = await db.collection('storage').doc(keyToDocId(key)).get();
  if (!snap.exists) return null;
  const v = snap.data().value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
}
export async function loadRoster(db) {
  const v = await readStorageJson(db, 'paran:students');
  const list = Array.isArray(v) ? v : (v && v.students) || [];
  return list.filter((s) => s && s.name);
}
export async function findStudentByName(db, name) {
  const n = normName(name);
  if (!n) return null;
  const hits = (await loadRoster(db)).filter((s) => normName(s.name) === n);
  // 같은 이름이 여럿이면 재원생 우선
  return hits.find((s) => s.status !== 'withdrawn' && s.status !== 'transferred') || hits[0] || null;
}
export async function findStudentById(db, id) {
  return (await loadRoster(db)).find((s) => String(s.id) === String(id)) || null;
}
export const loadLegacyStudentPw = (db, name) => readStorageJson(db, `paran:pw:${name}`);
export async function loadTeachers(db) {
  const snap = await db.doc(`academies/${ACADEMY_ID}/data/teachers`).get();
  return snap.exists ? (snap.data().teachers || []).filter((t) => t && t.id != null) : [];
}
async function loadLegacyAdminPasswords(db) {
  const snap = await db.doc(`academies/${ACADEMY_ID}/data/settings`).get();
  return (snap.exists && snap.data().passwords) || {};
}
export async function loadSecret(db, uid) {
  const snap = await db.collection('authSecrets').doc(uid).get();
  return snap.exists ? snap.data() : null;
}

// ── 어느 쪽 비밀번호를 믿을지 결정 ───────────────
export function resolveCredential(secret, legacyPlain) {
  if (isRealLegacy(legacyPlain)) {
    if (secret?.hash && secret.legacyFp && secret.legacyFp === legacyFingerprint(legacyPlain, secret.hash)) {
      return { type: 'hash', hash: secret.hash };
    }
    return { type: 'legacy', plain: legacyPlain };
  }
  if (secret?.hash) return { type: 'hash', hash: secret.hash };
  return null;
}
export const credentialMatches = (cred, input) =>
  !!cred && (cred.type === 'hash' ? verifyPassword(input, cred.hash) : plainEquals(input, cred.plain));

export async function writeSecret(db, uid, plain, { legacyPlain, by, meta } = {}) {
  const hash = hashPassword(plain);
  await db.collection('authSecrets').doc(uid).set({
    hash,
    // 옛 평문이 아직 있으면 그 지문을 남긴다 → 그 평문이 그대로인 동안은 이 해시가 우선
    legacyFp: isRealLegacy(legacyPlain) ? legacyFingerprint(legacyPlain, hash) : null,
    updatedAt: new Date().toISOString(),
    updatedBy: by || 'system',
    ...(meta || {}),
  });
}

// ── 로그인 확인 ─────────────────────────────
// 반환: { ok:true, uid, claims, profile, migrate?:{uid, plain, legacyPlain, meta} } | { ok:false, code, accountKey? }
export async function checkLogin(db, { kind, name, teacherId, password }) {
  const input = String(password ?? '');
  if (!input || input.length > 64) return { ok: false, code: 'invalid' };

  if (kind === 'student' || kind === 'parent') {
    const st = await findStudentByName(db, name);
    if (!st) return { ok: false, code: 'invalid', accountKey: `name:${normName(name)}` };
    const sid = String(st.id);
    const accountKey = `${kind}:${sid}`;
    const [pw, sSecret, pSecret] = await Promise.all([
      loadLegacyStudentPw(db, st.name).catch(() => null),
      loadSecret(db, uidFor.student(sid)),
      loadSecret(db, uidFor.parent(sid)),
    ]);
    const legacyS = pw ? pw.studentPassword : st.studentPassword;
    const legacyP = pw ? pw.parentPassword : st.parentPassword;
    const sCred = resolveCredential(sSecret, legacyS);
    const pCred = resolveCredential(pSecret, legacyP);
    const hasSource = !!(pw || sSecret || pSecret);
    // 옛 앱과 같은 우선순위: 학부모 = 학부모 비번 / 학생 = 학생 비번 → 없으면 학부모 비번 → 없으면 0000
    const chain = kind === 'parent'
      ? [[pCred, uidFor.parent(sid), legacyP]]
      : [[sCred || pCred, sCred ? uidFor.student(sid) : uidFor.parent(sid), sCred ? legacyS : legacyP]];
    const [cred, credUid, legacyPlain] = chain[0];
    let matched = false;
    if (cred) matched = credentialMatches(cred, input);
    else if (hasSource && allowDefaultPin()) matched = plainEquals(input, DEFAULT_PIN);
    if (!matched) return { ok: false, code: 'invalid', accountKey };
    if (st.status === 'withdrawn' || st.status === 'transferred') return { ok: false, code: st.status, accountKey };
    const uid = kind === 'parent' ? uidFor.parent(sid) : uidFor.student(sid);
    return {
      ok: true, uid, accountKey,
      claims: { role: kind, aid: ACADEMY_ID, sid, nk: keyToDocId(st.name), nm: st.name },
      profile: { role: kind, studentId: sid, name: st.name },
      migrate: cred?.type === 'legacy' ? { uid: credUid, plain: input, legacyPlain } : null,
    };
  }

  if (kind === 'teacher') {
    const teachers = await loadTeachers(db);
    const t = teachers.find((x) => (teacherId != null && String(x.id) === String(teacherId)))
      || (name ? teachers.find((x) => String(x.name).trim() === String(name).trim()) : null);
    if (!t) return { ok: false, code: 'invalid', accountKey: `teacher:${teacherId || normName(name)}` };
    const uid = uidFor.teacher(t.id);
    const accountKey = `teacher:${t.id}`;
    const cred = resolveCredential(await loadSecret(db, uid), t.password);
    if (!credentialMatches(cred, input)) return { ok: false, code: 'invalid', accountKey };
    // 원장(김상건)은 수업체크에서 전체 반을 관리 — 옛 수업체크 앱과 같은 판정
    const role = t.role === 'director' || t.name === '김상건' ? 'director' : 'teacher';
    return {
      ok: true, uid, accountKey,
      claims: { role, aid: ACADEMY_ID, tid: String(t.id), nm: String(t.name || '') },
      profile: { role, teacherId: String(t.id), name: t.name },
      migrate: cred.type === 'legacy' ? { uid, plain: input, legacyPlain: t.password } : null,
    };
  }

  const adminKey = ADMIN_KINDS[kind];
  if (adminKey) {
    const uid = uidFor.admin(adminKey);
    const accountKey = `admin:${adminKey}`;
    const legacy = await loadLegacyAdminPasswords(db);
    // ⚠️ 옛 앱의 하드코딩 기본값(admin1234 등)은 받아 주지 않는다 — 설정되지 않은 계정은 로그인 불가
    const cred = resolveCredential(await loadSecret(db, uid), legacy[adminKey]);
    if (!credentialMatches(cred, input)) return { ok: false, code: 'invalid', accountKey };
    return {
      ok: true, uid, accountKey,
      claims: { role: kind, aid: ACADEMY_ID },
      profile: { role: kind, name: kind },
      migrate: cred.type === 'legacy' ? { uid, plain: input, legacyPlain: legacy[adminKey] } : null,
    };
  }
  return { ok: false, code: 'bad_request' };
}

// 현재 비밀번호 확인 (관리자 비밀번호 변경 화면용)
export async function currentAdminCredential(db, adminKey) {
  const legacy = await loadLegacyAdminPasswords(db);
  return { cred: resolveCredential(await loadSecret(db, uidFor.admin(adminKey)), legacy[adminKey]), legacyPlain: legacy[adminKey] };
}
export async function legacyTeacherPassword(db, teacherId) {
  return (await loadTeachers(db)).find((t) => String(t.id) === String(teacherId))?.password;
}
export { loadLegacyAdminPasswords };

// ── 로그인 실패 제한 ─────────────────────────
//   계정별: 15분 안에 8번 틀리면 15분 잠금 · IP별: 15분 안에 40번 틀리면 15분 잠금
const WINDOW_MS = 15 * 60 * 1000;
const LIMITS = { account: 8, ip: 40 };
import { createHash } from 'node:crypto';
const throttleId = (scope, key) => `${scope}_${createHash('sha256').update(String(key)).digest('hex').slice(0, 32)}`;

export async function throttleStatus(db, scope, key, now = Date.now()) {
  const snap = await db.collection('authThrottle').doc(throttleId(scope, key)).get();
  const d = snap.exists ? snap.data() : null;
  if (d?.lockedUntil && d.lockedUntil > now) return { locked: true, retryAfterSec: Math.ceil((d.lockedUntil - now) / 1000) };
  return { locked: false };
}
export async function recordFailure(db, scope, key, now = Date.now()) {
  const ref = db.collection('authThrottle').doc(throttleId(scope, key));
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : {};
    const fresh = !d.first || now - d.first > WINDOW_MS;
    const fails = (fresh ? 0 : d.fails || 0) + 1;
    const lockedUntil = fails >= LIMITS[scope] ? now + WINDOW_MS : (d.lockedUntil || 0);
    tx.set(ref, { scope, fails, first: fresh ? now : d.first, lockedUntil, updatedAt: new Date(now).toISOString() });
  });
}
export async function clearFailures(db, scope, key) {
  await db.collection('authThrottle').doc(throttleId(scope, key)).delete().catch(() => {});
}
