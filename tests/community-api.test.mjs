// /api/community 통합 테스트 — Auth·Firestore 에뮬레이터에서 실행 (운영 데이터 무관)
//   npm run test:community
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'paran-math';
delete process.env.RESEND_API_KEY;

const { admin } = await import('../api/_lib/admin.js');
const community = (await import('../api/community.js')).default;
const { db, auth } = admin();

function call(body, token) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(c) { this.statusCode = c; return this; },
      json(b) { resolve({ status: this.statusCode, body: b }); },
      end() { resolve({ status: this.statusCode, body: null }); },
    };
    community({ method: 'POST', body, headers: { origin: 'https://paran-math.vercel.app', ...(token ? { authorization: `Bearer ${token}` } : {}) } }, res);
  });
}
async function tokenFor(uid, claims) {
  const custom = await auth.createCustomToken(uid, claims);
  const x = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return (await x.json()).idToken;
}
const T = {};
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/paran-math/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/paran-math/accounts`, { method: 'DELETE' });
  T.pA = await tokenFor('parent_101', { role: 'parent', aid: 'default', sid: '101', nm: '홍길동' });
  T.pB = await tokenFor('parent_102', { role: 'parent', aid: 'default', sid: '102', nm: '김철수' });
  T.sA = await tokenFor('student_101', { role: 'student', aid: 'default', sid: '101', nm: '홍길동' });
  T.teacher = await tokenFor('teacher_1', { role: 'teacher', aid: 'default', tid: 'teacher_1', nm: '이선생' });
  T.director = await tokenFor('admin_director', { role: 'director', aid: 'default' });
  T.readonly = await tokenFor('admin_ro', { role: 'director-readonly', aid: 'default' });
  T.other = await tokenFor('parent_x', { role: 'parent', aid: 'other', sid: '101', nm: '홍길동' });
});

test('로그인하지 않았거나 학생·다른 학원 토큰이면 거절', async () => {
  assert.equal((await call({ action: 'list' })).status, 401);
  assert.equal((await call({ action: 'list' }, 'garbage')).status, 401);
  assert.equal((await call({ action: 'list' }, T.sA)).status, 403);
  assert.equal((await call({ action: 'list' }, T.other)).status, 403);
});

test('비밀글은 쓴 가정과 학원만 본다 · 공개글은 다른 학부모에게 이름이 가려진다', async () => {
  const pub = await call({ action: 'create', title: '공개 건의', content: '주차 안내 부탁드립니다', secret: false }, T.pA);
  const sec = await call({ action: 'create', title: '비밀 상담', content: '아이 일로 상의드립니다', secret: true }, T.pA);
  assert.equal(pub.status, 200); assert.equal(sec.status, 200);
  assert.equal(pub.body.post.author, '홍길동 학부모');
  assert.equal(pub.body.post.sid, undefined);

  const a = (await call({ action: 'list' }, T.pA)).body.posts;
  assert.equal(a.length, 2);
  assert.ok(a.every((p) => p.mine && p.author === '홍길동 학부모'));

  const b = (await call({ action: 'list' }, T.pB)).body.posts;
  assert.equal(b.length, 1);
  assert.equal(b[0].title, '공개 건의');
  assert.equal(b[0].author, '홍○동 학부모');
  assert.equal(b[0].mine, false);
  assert.ok(!JSON.stringify(b).includes('홍길동'));
  assert.ok(!JSON.stringify(b).includes('101'));

  const s = (await call({ action: 'list' }, T.teacher)).body;
  assert.equal(s.posts.length, 2);
  assert.equal(s.mailReady, false);
  assert.ok(s.posts.every((p) => p.author === '홍길동 학부모' && p.sid === '101' && p.mail === 'skipped'));
});

test('글쓰기는 학부모만 · 빈 글 거절 · 길이 제한', async () => {
  assert.equal((await call({ action: 'create', title: 'x', content: 'y' }, T.teacher)).status, 403);
  assert.equal((await call({ action: 'create', title: ' ', content: 'y' }, T.pA)).status, 400);
  const r = await call({ action: 'create', title: 'ㄱ'.repeat(200), content: 'ㄴ'.repeat(5000), secret: 'yes' }, T.pA);
  assert.equal(r.body.post.title.length, 60);
  assert.equal(r.body.post.content.length, 2000);
  assert.equal(r.body.post.secret, false); // true 가 아닌 값은 공개
});

test('답글: 선생님·원장과 글쓴이만 · 다른 학부모와 열람 전용 원장은 불가', async () => {
  const sec = (await call({ action: 'create', title: '비밀', content: '내용', secret: true }, T.pA)).body.post;
  const pub = (await call({ action: 'create', title: '공개', content: '내용' }, T.pA)).body.post;

  assert.equal((await call({ action: 'reply', id: sec.id, content: '끼어들기' }, T.pB)).status, 403);
  assert.equal((await call({ action: 'reply', id: pub.id, content: '끼어들기' }, T.pB)).status, 403);
  assert.equal((await call({ action: 'reply', id: pub.id, content: '읽기 전용' }, T.readonly)).status, 403);
  assert.equal((await call({ action: 'reply', id: 'nope', content: 'x' }, T.teacher)).status, 404);

  const t = await call({ action: 'reply', id: sec.id, content: '확인했습니다', by: '가짜 이름' }, T.teacher);
  assert.equal(t.status, 200);
  assert.equal(t.body.post.replies[0].by, '이선생 선생님'); // 브라우저가 보낸 이름은 무시
  const d = await call({ action: 'reply', id: sec.id, content: '원장입니다' }, T.director);
  assert.equal(d.body.post.replies[1].by, '원장');
  const p = await call({ action: 'reply', id: sec.id, content: '감사합니다' }, T.pA);
  assert.equal(p.status, 200);
  assert.deepEqual(p.body.post.replies.map((r) => r.role), ['staff', 'staff', 'parent']);
  assert.ok(!JSON.stringify(p.body).includes('uid'));
});

test('삭제: 글쓴이와 원장만', async () => {
  const one = (await call({ action: 'create', title: '하나', content: '내용' }, T.pA)).body.post;
  const two = (await call({ action: 'create', title: '둘', content: '내용' }, T.pA)).body.post;
  assert.equal((await call({ action: 'delete', id: one.id }, T.pB)).status, 403);
  assert.equal((await call({ action: 'delete', id: one.id }, T.teacher)).status, 403);
  assert.equal((await call({ action: 'delete', id: one.id }, T.pA)).status, 200);
  assert.equal((await call({ action: 'delete', id: two.id }, T.director)).status, 200);
  assert.equal((await call({ action: 'list' }, T.teacher)).body.posts.length, 0);
});

test('하루 10건까지만 쓸 수 있다', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await call({ action: 'create', title: `글 ${i}`, content: '내용' }, T.pA)).status, 200);
  assert.equal((await call({ action: 'create', title: '열한 번째', content: '내용' }, T.pA)).status, 429);
  assert.equal((await call({ action: 'create', title: '다른 가정', content: '내용' }, T.pB)).status, 200);
});
