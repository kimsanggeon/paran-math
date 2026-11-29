// 🧪 로컬 테스트 서버 — /api/auth/* 함수를 에뮬레이터에 연결해 띄우고, 테스트 데이터를 넣는다.
//   1) firebase emulators:start --only firestore,auth --project paran-math
//   2) node tests/dev-api-server.mjs --seed        (포트 3001)
//   3) API_PROXY=http://127.0.0.1:3001 VITE_USE_EMULATORS=true npx vite --port 5199
//   운영 데이터와 무관 (에뮬레이터 전용 — FIRESTORE_EMULATOR_HOST 강제)
import http from 'node:http';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8085';
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.GCLOUD_PROJECT = 'paran-math';

const routes = {
  '/api/auth/login': (await import('../api/auth/login.js')).default,
  '/api/auth/teachers': (await import('../api/auth/teachers.js')).default,
  '/api/auth/set-password': (await import('../api/auth/set-password.js')).default,
};

if (process.argv.includes('--seed')) {
  const { admin } = await import('../api/_lib/admin.js');
  const { db } = admin();
  const LOCKED = String.fromCharCode(0) + 'locked:password-moved-to-paran-pw-docs';
  const students = [
    { id: 9001, name: '테스트학생', grade: '중2', className: 'A반', teacherId: 'teacher_t1' },
    { id: 9002, name: '다른학생', grade: '중2', className: 'A반', teacherId: 'teacher_t1' },
  ].map((s) => ({ ...s, studentPassword: LOCKED, parentPassword: LOCKED, exp: 10, streak: 1, tower: {} }));
  const put = (key, value) => db.collection('storage').doc(key.replace(/\//g, '_').replace(/:/g, '__'))
    .set({ key, value: typeof value === 'string' ? value : JSON.stringify(value), updatedAt: new Date().toISOString() });
  await put('paran:students', students);
  for (const s of students) await db.doc(`academies/default/students/${s.id}`).set(s);
  await put('paran:pw:테스트학생', { studentPassword: '1357', parentPassword: '2468' });
  await put('paran:pw:다른학생', { studentPassword: '1111', parentPassword: '2222' });
  await put('paran:report:테스트학생', { sessions: [] });
  await put('paran:report:다른학생', { sessions: [] });
  await db.doc('academies/default/data/teachers').set({ teachers: [
    { id: 'teacher_t1', name: '테스트선생', password: 'tpass' },
    { id: 'teacher_t2', name: '김상건', password: 'dpass' },
  ] });
  await db.doc('academies/default/data/settings').set({ passwords: { director: 'director-test', superadmin: 'super-test' } });
  await db.doc('academies/default/classes/c1').set({ name: 'A반', studentIds: ['9001', '9002'], order: 0, teacherUid: 'teacher_t1' });
  for (const sid of ['9001', '9002']) {
    await db.doc(`academies/default/lessonChecks/2026-10-01_c1_${sid}`).set({
      schemaVersion: 2, academyId: 'default', date: '2026-10-01', classId: 'c1', className: 'A반', studentId: sid,
      studentName: sid === '9001' ? '테스트학생' : '다른학생', teacherUid: 'teacher_t1',
      record: {}, flags: [], summary: { attendance: 'present', homework: 'done', counts: { question: 1 } },
    });
  }
  console.log('🌱 에뮬레이터 테스트 데이터 준비 완료');
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const handler = routes[url.pathname];
  let raw = '';
  req.on('data', (c) => { raw += c; });
  await new Promise((r) => req.on('end', r));
  try { req.body = raw ? JSON.parse(raw) : {}; } catch { req.body = {}; }
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (b) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); };
  if (!handler) return res.status(404).json({ error: 'not_found' });
  await handler(req, res);
}).listen(3001, '127.0.0.1', () => console.log('🧪 API 테스트 서버 http://127.0.0.1:3001'));
