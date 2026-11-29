// 이전(migrate) → 정리(strip) 스크립트 전 과정을 에뮬레이터에서 검증
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'paran-math';
const { admin } = await import('../api/_lib/admin.js');
const login = (await import('../api/auth/login.js')).default;
const { db } = admin();
const LOCKED = String.fromCharCode(0) + 'locked:x';
const run = (script, ...args) => {
  try { return { code: 0, out: execFileSync(process.execPath, [`scripts/${script}`, ...args], { env: process.env, encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) }; }
};
const post = (body) => new Promise((resolve) => login({ method: 'POST', body, headers: { 'x-forwarded-for': String(Math.random()) } }, {
  setHeader() {}, status(c) { this.c = c; return this; }, json(b) { resolve({ status: this.c || 200, body: b }); }, end() { resolve({ status: this.c }); },
}));
const put = (key, value) => db.collection('storage').doc(key.replace(/:/g, '__')).set({ key, value: JSON.stringify(value) });

test('migrate → strip → 모든 계정이 같은 비밀번호로 로그인', async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/paran-math/databases/(default)/documents`, { method: 'DELETE' });
  await put('paran:students', [
    { id: 1, name: '가', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 2, name: '나', studentPassword: LOCKED, parentPassword: LOCKED },
    { id: 3, name: '다', studentPassword: LOCKED, parentPassword: LOCKED },
  ]);
  await put('paran:pw:가', { studentPassword: '1111', parentPassword: '2222' });
  await put('paran:pw:나', { studentPassword: '', parentPassword: '' });
  await put('paran:pw:다', { studentPassword: '3333', parentPassword: '0000' });
  await put('paran:pw:옛학생', { studentPassword: '9', parentPassword: '9' });
  await db.doc('academies/default/data/teachers').set({ teachers: [{ id: 't1', name: '선생', password: 'tp' }] });
  await db.doc('academies/default/data/settings').set({ passwords: { director: 'dp' }, other: 1 });

  const dry = run('auth-strip-legacy.mjs');
  assert.equal(dry.code, 1, dry.out); // 해시 없이 정리하면 멈춰야 함
  const m1 = run('auth-migrate-secrets.mjs');
  assert.match(m1.out, /옮길 계정: 7개/); // 가(학생·학부모) 나(학부모 0000) 다(학생·학부모 0000) 선생 원장
  assert.match(m1.out, /superadmin, directorReadonly/);
  assert.ok(!/1111|2222|3333|tp\b|dp\b/.test(m1.out), '출력에 비밀번호가 보이면 안 됨');
  run('auth-migrate-secrets.mjs', '--apply');
  assert.match(run('auth-migrate-secrets.mjs').out, /옮길 계정: 0개/); // 다시 돌려도 안전
  const s = run('auth-strip-legacy.mjs', '--apply');
  assert.equal(s.code, 0, s.out);

  assert.equal((await db.collection('storage').doc('paran__pw__가').get()).exists, false);
  assert.equal((await db.collection('storage').doc('paran__pw__옛학생').get()).exists, false);
  assert.equal((await db.doc('academies/default/data/teachers').get()).data().teachers[0].password, undefined);
  const settings = (await db.doc('academies/default/data/settings').get()).data();
  assert.equal(settings.passwords, undefined); assert.equal(settings.other, 1);

  for (const [body, want] of [
    [{ kind: 'student', name: '가', password: '1111' }, 200],
    [{ kind: 'parent', name: '가', password: '2222' }, 200],
    [{ kind: 'student', name: '나', password: '0000' }, 200],
    [{ kind: 'parent', name: '나', password: '0000' }, 200],
    [{ kind: 'student', name: '다', password: '3333' }, 200],
    [{ kind: 'parent', name: '다', password: '0000' }, 200],
    [{ kind: 'student', name: '다', password: '0000' }, 401],
    [{ kind: 'teacher', teacherId: 't1', password: 'tp' }, 200],
    [{ kind: 'director', password: 'dp' }, 200],
  ]) assert.equal((await post(body)).status, want, JSON.stringify(body));
});

test('auth-set-password: 저장된 적 없는 관리자 계정을 스크립트로 설정', async () => {
  const withPw = (pw, ...a) => { process.env.ADMIN_PW = pw; try { return run('auth-set-password.mjs', ...a); } finally { delete process.env.ADMIN_PW; } };
  assert.equal((await post({ kind: 'superadmin', password: 'admin1234' })).status, 401); // 기본값 거부
  const short = withPw('short', '--account=superadmin');
  assert.equal(short.code, 2); // 관리자는 8자 이상
  const ok = withPw('Strong-Pass-1', '--account=superadmin');
  assert.equal(ok.code, 0, ok.out);
  assert.ok(!ok.out.includes('Strong-Pass-1'), '출력에 비밀번호가 보이면 안 됨');
  assert.equal((await post({ kind: 'superadmin', password: 'Strong-Pass-1' })).status, 200);
  assert.equal(withPw('9876', '--account=parent:1').code, 0);
  assert.equal((await post({ kind: 'parent', name: '가', password: '9876' })).status, 200);
  assert.equal(withPw('9876', '--account=teacher:nope').code, 2);
});
