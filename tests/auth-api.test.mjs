// /api/auth/* 통합 테스트 — Auth·Firestore 에뮬레이터에서 실행 (운영 데이터 무관)
//   npm run test:api
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'paran-math';

const { admin } = await import('../api/_lib/admin.js');
const login = (await import('../api/auth/login.js')).default;
const teachersApi = (await import('../api/auth/teachers.js')).default;
const setPassword = (await import('../api/auth/set-password.js')).default;
const { db } = admin();
const LOCKED = String.fromCharCode(0) + 'locked:password-moved-to-paran-pw-docs';

let ipSeq = 0;
function call(handler, { method = 'POST', body, token, ip } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      json(b) { resolve({ status: this.statusCode, body: b, headers: this.headers }); },
      end() { resolve({ status: this.statusCode, body: null, headers: this.headers }); },
    };
    handler({
      method, body,
      headers: { origin: 'https://paran-check.vercel.app', 'x-forwarded-for': ip || `10.0.0.${++ipSeq % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    }, res);
  });
}
const post = (body, opts) => call(login, { body, ...opts });

async function idTokenFor(body) {
  const r = await post(body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const x = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: r.body.token, returnSecureToken: true }),
  });
  return (await x.json()).idToken;
}
async function clearAll() {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/paran-math/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/paran-math/accounts`, { method: 'DELETE' });
}
const storagePut = (key, value) => db.collection('storage').doc(key.replace(/\//g, '_').replace(/:/g, '__'))
  .set({ key, value: JSON.stringify(value), updatedAt: 'x' });

beforeEach(async () => {
  await clearAll();
  await storagePut('paran:students', [
    { id: 101, name: '홍길동', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 102, name: '김 철수', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 103, name: '퇴원생', status: 'withdrawn', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 104, name: '빈비번', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 105, name: '문서없음', studentPassword: LOCKED, parentPassword: LOCKED },
  ]);
  await storagePut('paran:pw:홍길동', { studentPassword: '1357', parentPassword: '2468' });
  await storagePut('paran:pw:김 철수', { studentPassword: '', parentPassword: '5555' });
  await storagePut('paran:pw:퇴원생', { studentPassword: '1111', parentPassword: '1111' });
  await storagePut('paran:pw:빈비번', { studentPassword: '', parentPassword: '' });
  await db.doc('academies/default/data/teachers').set({ teachers: [
    { id: 'teacher_1', name: '이선생', password: 't-pass' },
    { id: 'teacher_2', name: '김상건', password: 'boss-pass' },
  ] });
  await db.doc('academies/default/data/settings').set({ passwords: { director: 'dir-pass', superadmin: 'super-pass' } });
});

test('학생·학부모: 옛 평문 비밀번호 규칙 그대로 (학생 비번 → 학부모 비번 → 0000)', async () => {
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '1357' })).status, 200);
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '2468' })).status, 401); // 학생 비번이 있으면 학부모 비번으로는 안 됨
  assert.equal((await post({ kind: 'parent', name: '홍길동', password: '2468' })).status, 200);
  assert.equal((await post({ kind: 'student', name: '김철수', password: '5555' })).status, 200); // 공백 무시 + 학부모 비번 대체
  assert.equal((await post({ kind: 'student', name: '빈비번', password: '0000' })).status, 200);
  assert.equal((await post({ kind: 'student', name: '문서없음', password: '0000' })).status, 401); // 비밀번호 문서가 없으면 기본값 불가
  assert.equal((await post({ kind: 'student', name: '없는학생', password: '0000' })).status, 401);
  const w = await post({ kind: 'student', name: '퇴원생', password: '1111' });
  assert.equal(w.status, 403); assert.equal(w.body.error, 'withdrawn');
});

test('토큰 클레임과 프로필', async () => {
  const r = await post({ kind: 'parent', name: '홍길동', password: '2468' });
  assert.deepEqual(r.body.profile, { uid: 'p_101', role: 'parent', studentId: '101', name: '홍길동' });
  assert.equal(r.headers['access-control-allow-origin'], 'https://paran-check.vercel.app');
  const payload = JSON.parse(Buffer.from(r.body.token.split('.')[1], 'base64url').toString());
  assert.deepEqual(payload.claims, { role: 'parent', aid: 'default', sid: '101', nk: '홍길동', nm: '홍길동' });
});

test('로그인 성공 시 해시로 옮기고, 옛 앱이 평문을 바꾸면 그 값이 이긴다', async () => {
  await post({ kind: 'student', name: '홍길동', password: '1357' });
  const sec = (await db.collection('authSecrets').doc('s_101').get()).data();
  assert.match(sec.hash, /^scrypt\$/); assert.ok(sec.legacyFp);
  assert.ok(!JSON.stringify(sec).includes('1357'));
  await storagePut('paran:pw:홍길동', { studentPassword: '9999', parentPassword: '2468' }); // 옛 버전 앱이 변경
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '1357' })).status, 401);
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '9999' })).status, 200);
});

test('선생님: id 또는 이름으로, 김상건은 director', async () => {
  const a = await post({ kind: 'teacher', teacherId: 'teacher_1', password: 't-pass' });
  assert.equal(a.status, 200); assert.equal(a.body.profile.role, 'teacher');
  const b = await post({ kind: 'teacher', name: '김상건', password: 'boss-pass' });
  assert.equal(b.body.profile.role, 'director');
  assert.equal((await post({ kind: 'teacher', name: '이선생', password: 'nope' })).status, 401);
  const list = await call(teachersApi, { method: 'GET' });
  assert.deepEqual(list.body.teachers, [{ id: 'teacher_1', name: '이선생' }, { id: 'teacher_2', name: '김상건' }]);
});

test('관리자: 저장된 비밀번호만 — 옛 하드코딩 기본값(viewer1234 등)은 거부', async () => {
  assert.equal((await post({ kind: 'director', password: 'dir-pass' })).status, 200);
  assert.equal((await post({ kind: 'director-readonly', password: 'viewer1234' })).status, 401);
  assert.equal((await post({ kind: 'superadmin', password: 'admin1234' })).status, 401);
});

test('8번 틀리면 잠금 (맞는 비밀번호도 거절)', async () => {
  for (let i = 0; i < 8; i++) assert.equal((await post({ kind: 'student', name: '홍길동', password: 'x' + i })).status, 401);
  const r = await post({ kind: 'student', name: '홍길동', password: '1357' });
  assert.equal(r.status, 429); assert.ok(r.body.retryAfterSec > 0);
  assert.equal((await post({ kind: 'parent', name: '홍길동', password: '2468' })).status, 200); // 학부모 계정은 별도
});

test('IP 단위 잠금', async () => {
  for (let i = 0; i < 40; i++) await post({ kind: 'student', name: `없는${i}`, password: 'x' }, { ip: '9.9.9.9' });
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '1357' }, { ip: '9.9.9.9' })).status, 429);
});

test('비밀번호 변경: 선생님이 학생 비번 변경 → 새 비번만 통과, 평문은 저장 안 함', async () => {
  const tok = await idTokenFor({ kind: 'teacher', teacherId: 'teacher_1', password: 't-pass' });
  const r = await call(setPassword, { token: tok, body: { target: 'students', updates: [{ studentId: '101', studentPassword: '8642', parentPassword: '7531' }] } });
  assert.equal(r.status, 200); assert.equal(r.body.updated, 2);
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '8642' })).status, 200);
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '1357' })).status, 401);
  assert.equal((await post({ kind: 'parent', name: '홍길동', password: '7531' })).status, 200);
  const legacy = JSON.parse((await db.collection('storage').doc('paran__pw__홍길동').get()).data().value);
  assert.equal(legacy.studentPassword, '1357'); // 옛 문서는 건드리지 않음 (정리 스크립트가 나중에 삭제)
});

test('비밀번호 변경 권한', async () => {
  const stu = await idTokenFor({ kind: 'student', name: '홍길동', password: '1357' });
  assert.equal((await call(setPassword, { token: stu, body: { target: 'students', updates: [{ studentId: '102', parentPassword: '1234' }] } })).status, 403);
  assert.equal((await call(setPassword, { body: { target: 'students', updates: [] } })).status, 401);
  const tch = await idTokenFor({ kind: 'teacher', teacherId: 'teacher_1', password: 't-pass' });
  assert.equal((await call(setPassword, { token: tch, body: { target: 'teacher', teacherId: 'teacher_1', password: 'abcd' } })).status, 403);
  const dir = await idTokenFor({ kind: 'director', password: 'dir-pass' });
  assert.equal((await call(setPassword, { token: dir, body: { target: 'admin', key: 'superadmin', password: 'zzzz' } })).status, 403);
  assert.equal((await call(setPassword, { token: dir, body: { target: 'admin', key: 'director', password: 'new-dir', currentPassword: 'wrong' } })).status, 403);
  assert.equal((await call(setPassword, { token: dir, body: { target: 'admin', key: 'director', password: 'new-dir', currentPassword: 'dir-pass' } })).status, 200);
  assert.equal((await post({ kind: 'director', password: 'new-dir' })).status, 200);
  assert.equal((await post({ kind: 'director', password: 'dir-pass' })).status, 401);
  assert.equal((await call(setPassword, { token: dir, body: { target: 'teacher', teacherId: 'teacher_1', password: 'tt-new' } })).status, 200);
  assert.equal((await post({ kind: 'teacher', teacherId: 'teacher_1', password: 'tt-new' })).status, 200);
  assert.equal((await call(setPassword, { token: dir, body: { target: 'students', updates: [{ studentId: '101', studentPassword: '12' }] } })).status, 400); // 4자 미만
  const sup = await idTokenFor({ kind: 'superadmin', password: 'super-pass' });
  assert.equal((await call(setPassword, { token: sup, body: { target: 'admin', key: 'directorReadonly', password: 'view-new' } })).status, 200);
  assert.equal((await post({ kind: 'director-readonly', password: 'view-new' })).status, 200);
});

test('옛 평문이 지워진 뒤(정리 후)에도 해시로 로그인', async () => {
  await post({ kind: 'teacher', teacherId: 'teacher_1', password: 't-pass' }); // 해시 생성
  await db.doc('academies/default/data/teachers').set({ teachers: [{ id: 'teacher_1', name: '이선생' }, { id: 'teacher_2', name: '김상건' }] });
  assert.equal((await post({ kind: 'teacher', teacherId: 'teacher_1', password: 't-pass' })).status, 200);
  await db.collection('storage').doc('paran__pw__홍길동').delete();
  assert.equal((await post({ kind: 'student', name: '홍길동', password: '1357' })).status, 401); // 해시가 아직 없던 계정은 로그인 불가 → 정리 전에 이전 스크립트 필수
});
