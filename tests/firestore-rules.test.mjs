// Firestore 보안 규칙 테스트 — 에뮬레이터에서 실행 (운영 데이터 무관)
//   npm run test:rules
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs, query, where, increment } from 'firebase/firestore';

const LOCKED = String.fromCharCode(0) + 'locked:password-moved-to-paran-pw-docs';
let env;

const claims = {
  student: { role: 'student', aid: 'default', sid: '101', nk: '홍길동', nm: '홍길동' },
  parent: { role: 'parent', aid: 'default', sid: '101', nk: '홍길동', nm: '홍길동' },
  teacher: { role: 'teacher', aid: 'default', tid: 't1' },
  director: { role: 'director', aid: 'default' },
  readonly: { role: 'director-readonly', aid: 'default' },
  superadmin: { role: 'superadmin', aid: 'default' },
  foreign: { role: 'director', aid: 'other' },
};
const as = (who) => (who === 'anon' ? env.unauthenticatedContext() : env.authenticatedContext(`${who}_uid`, claims[who])).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'paran-math',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 },
  });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const put = (p, v) => setDoc(doc(db, p), v);
    await put('storage/paran__students', { key: 'paran:students', value: '[]' });
    await put('storage/paran__pw__홍길동', { key: 'paran:pw:홍길동', value: '{"studentPassword":"1234"}' });
    await put('storage/paran__report__홍길동', { key: 'paran:report:홍길동', value: '{}' });
    await put('storage/paran__report__김철수', { key: 'paran:report:김철수', value: '{}' });
    await put('storage/paran__payments', { key: 'paran:payments', value: '[]' });
    await put('storage/paran__territories', { key: 'paran:territories', value: '{}' });
    await put('academies/default/students/101', { id: 101, name: '홍길동', studentPassword: LOCKED, parentPassword: LOCKED });
    await put('academies/default/students/102', { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED });
    await put('academies/default/data/teachers', { teachers: [{ id: 't1', name: '선생' }] });
    await put('academies/default/data/settings', { theme: 'x' });
    await put('academies/default/lessonChecks/2026-10-01_c1_101', { studentId: '101', date: '2026-10-01', classId: 'c1', academyId: 'default' });
    await put('academies/default/lessonChecks/2026-10-01_c1_102', { studentId: '102', date: '2026-10-01', classId: 'c1', academyId: 'default' });
    await put('academies/default/makeupCredits/101', { clearedMin: 10 });
    await put('academies/default/makeupCredits/102', { clearedMin: 20 });
    await put('academies/default/blog/post1', { title: 't', likeCount: 3 });
    await put('authSecrets/s_101', { hash: 'x' });
  });
});

test('로그인하지 않으면 학원 데이터 전부 차단', async () => {
  const db = as('anon');
  await assertFails(getDoc(doc(db, 'storage/paran__students')));
  await assertFails(getDocs(collection(db, 'academies/default/students')));
  await assertFails(getDoc(doc(db, 'academies/default/data/teachers')));
  await assertFails(getDoc(doc(db, 'academies/default/data/settings')));
  await assertFails(getDocs(query(collection(db, 'academies/default/lessonChecks'), where('studentId', '==', '101'))));
  await assertFails(setDoc(doc(db, 'storage/paran__tower-snapshot__2026-09-26'), { value: '[]' }));
  await assertFails(setDoc(doc(db, 'academies/default/students/101'), { name: 'x' }));
});

test('다른 학원 토큰(aid)은 차단', async () => {
  await assertFails(getDoc(doc(as('foreign'), 'academies/default/data/settings')));
});

test('비밀번호 문서와 authSecrets는 누구도 클라이언트로 못 읽는다', async () => {
  for (const who of ['anon', 'student', 'teacher', 'director', 'superadmin']) {
    await assertFails(getDoc(doc(as(who), 'storage/paran__pw__홍길동')));
    await assertFails(setDoc(doc(as(who), 'storage/paran__pw__홍길동'), { value: '{}' }));
    await assertFails(getDoc(doc(as(who), 'authSecrets/s_101')));
    await assertFails(getDoc(doc(as(who), 'authThrottle/x')));
  }
});

test('블로그: 누구나 읽기, 좋아요 ±1만, 댓글은 역할 사칭 불가', async () => {
  const db = as('anon');
  await assertSucceeds(getDocs(collection(db, 'academies/default/blog')));
  await assertSucceeds(setDoc(doc(db, 'academies/default/blog/post1'), { likeCount: increment(1), updatedAt: 'now' }, { merge: true }));
  await assertFails(setDoc(doc(db, 'academies/default/blog/post1'), { likeCount: increment(5) }, { merge: true }));
  await assertFails(setDoc(doc(db, 'academies/default/blog/post1'), { title: 'hacked' }, { merge: true }));
  await assertFails(setDoc(doc(db, 'academies/default/blog/new'), { title: 'x' }));
  await assertSucceeds(setDoc(doc(db, 'academies/default/blog/post1/comments/c1'), { id: 'c1', author: '손님', content: '좋아요', role: 'guest', createdAt: 'now' }));
  await assertFails(setDoc(doc(db, 'academies/default/blog/post1/comments/c2'), { id: 'c2', author: '원장', content: '공지', role: 'staff', createdAt: 'now' }));
  await assertSucceeds(setDoc(doc(as('teacher'), 'academies/default/blog/post1/comments/c3'), { id: 'c3', author: '선생', content: '답변', role: 'staff', createdAt: 'now' }));
  await assertFails(deleteDoc(doc(db, 'academies/default/blog/post1/comments/c1')));
  await assertSucceeds(deleteDoc(doc(as('director'), 'academies/default/blog/post1/comments/c1')));
});

test('학생: 명부·순위용 학생 문서는 읽고 쓰되 평문 비밀번호는 거부', async () => {
  const db = as('student');
  await assertSucceeds(getDocs(collection(db, 'academies/default/students')));
  await assertSucceeds(setDoc(doc(db, 'academies/default/students/101'), { id: 101, name: '홍길동', studentPassword: LOCKED, parentPassword: LOCKED, exp: 5, clientVer: 20261116 }));
  await assertFails(setDoc(doc(db, 'academies/default/students/101'), { id: 101, name: '홍길동', studentPassword: '1234', parentPassword: LOCKED, clientVer: 20261116 }));
  await assertSucceeds(getDoc(doc(db, 'storage/paran__students')));
  await assertSucceeds(setDoc(doc(db, 'storage/paran__tower-snapshot__2026-09-26'), { value: '[]' }));
  await assertSucceeds(getDoc(doc(db, 'storage/paran__report__홍길동')));
  await assertSucceeds(setDoc(doc(db, 'storage/paran__report__홍길동'), { value: '{}' }));
});

test('학생: 원장 전용 문서·설정 쓰기·전체 목록은 차단', async () => {
  const db = as('student');
  await assertFails(getDoc(doc(db, 'storage/paran__payments')));
  await assertFails(getDocs(collection(db, 'storage')));
  await assertSucceeds(getDoc(doc(db, 'storage/paran__territories')));
  await assertFails(setDoc(doc(db, 'storage/paran__territories'), { value: '{}' }));
  await assertSucceeds(getDoc(doc(db, 'academies/default/data/teachers')));
  await assertFails(setDoc(doc(db, 'academies/default/data/teachers'), { teachers: [] }));
  await assertFails(setDoc(doc(db, 'academies/default/data/settings'), { theme: 'y' }));
  await assertFails(deleteDoc(doc(db, 'storage/paran__report__홍길동')));
});

test('학생·학부모: 수업체크·보충 기록은 본인 것만', async () => {
  for (const who of ['student', 'parent']) {
    const db = as(who);
    await assertSucceeds(getDocs(query(collection(db, 'academies/default/lessonChecks'), where('studentId', '==', '101'))));
    await assertFails(getDocs(query(collection(db, 'academies/default/lessonChecks'), where('studentId', '==', '102'))));
    await assertFails(getDocs(collection(db, 'academies/default/lessonChecks')));
    await assertFails(getDoc(doc(db, 'academies/default/lessonChecks/2026-10-01_c1_102')));
    await assertSucceeds(getDoc(doc(db, 'academies/default/makeupCredits/101')));
    await assertFails(getDoc(doc(db, 'academies/default/makeupCredits/102')));
    await assertFails(setDoc(doc(db, 'academies/default/lessonChecks/2026-10-02_c1_101'), { studentId: '101', date: '2026-10-02', classId: 'c1', academyId: 'default' }));
  }
});

test('선생님: 수업체크 기록(문서 ID 규칙 준수)·반 편성·학생 보너스 반영', async () => {
  const db = as('teacher');
  await assertSucceeds(getDocs(query(collection(db, 'academies/default/lessonChecks'), where('classId', '==', 'c1'))));
  await assertSucceeds(setDoc(doc(db, 'academies/default/lessonChecks/2026-10-02_c1_101'), { studentId: '101', date: '2026-10-02', classId: 'c1', academyId: 'default', record: {} }, { merge: true }));
  await assertFails(setDoc(doc(db, 'academies/default/lessonChecks/wrong-id'), { studentId: '101', date: '2026-10-02', classId: 'c1', academyId: 'default' }));
  await assertFails(deleteDoc(doc(db, 'academies/default/lessonChecks/2026-10-01_c1_101')));
  await assertSucceeds(setDoc(doc(db, 'academies/default/makeupCredits/101'), { clearedMin: increment(30) }, { merge: true }));
  await assertSucceeds(setDoc(doc(db, 'academies/default/classes/c1'), { name: '1반', studentIds: ['101'] }));
  await assertSucceeds(updateDoc(doc(db, 'academies/default/students/101'), { 'tower.lessonCheckBonus': 0.6 }));
  await assertSucceeds(getDocs(collection(db, 'storage')));
  await assertSucceeds(setDoc(doc(db, 'storage/paran__territories'), { value: '{}' }));
  await assertFails(setDoc(doc(db, 'academies/default/data/teachers'), { teachers: [] }));
});

test('옛 앱 덮어쓰기 차단: 학생 문서 통째 저장은 새 앱 표시(clientVer)가 있어야 한다 (2026-11-15)', async () => {
  for (const who of ['director', 'teacher', 'student']) {
    const db = as(who);
    // 옛 앱: 표시 없이 통째 저장 → 거부 (오늘 31명이 되돌려진 경로)
    await assertFails(setDoc(doc(db, 'academies/default/students/102'), { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED, exp: 1, updatedAt: '2026-11-15T02:57:00Z' }));
    await assertFails(setDoc(doc(db, 'academies/default/students/102'), { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED, clientVer: 20261001 }));
    // 2026-11-15 판(옛 저장본 구멍이 있던 판)도 거부
    await assertFails(setDoc(doc(db, 'academies/default/students/102'), { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED, clientVer: 20261115 }));
    // 옛 앱의 새 학생 등록도 거부
    await assertFails(setDoc(doc(db, 'academies/default/students/999'), { id: 999, name: '새학생', studentPassword: LOCKED, parentPassword: LOCKED }));
    // 수업체크 앱·면제권처럼 tower 칸만 고치는 작은 수정은 표시 없이도 허용 (표시 없는 옛 문서에도)
    await assertSucceeds(updateDoc(doc(db, 'academies/default/students/102'), { 'tower.lessonCheckBonus': 1.2, 'tower.lessonCheckBonusMeta': { lessons: 2 } }));
    // tower 밖 칸을 표시 없이 고치면 거부
    await assertFails(updateDoc(doc(db, 'academies/default/students/102'), { exp: 99 }));
  }
  // 새 앱: 표시를 달고 통째 저장 → 허용, 이후 표시가 남은 문서의 작은 수정도 허용
  const d = as('director');
  await assertSucceeds(setDoc(doc(d, 'academies/default/students/102'), { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED, exp: 3, clientVer: 20261116, updatedAt: '2026-11-15T03:00:00Z' }));
  await assertSucceeds(updateDoc(doc(as('teacher'), 'academies/default/students/102'), { exp: 4 }));
  // 표시를 지우는 옛 앱 저장은 다시 거부
  await assertFails(setDoc(doc(d, 'academies/default/students/102'), { id: 102, name: '김철수', studentPassword: LOCKED, parentPassword: LOCKED, exp: 0 }));
});

test('원장: 설정에 비밀번호를 다시 싣는 쓰기는 거부', async () => {
  const db = as('director');
  await assertSucceeds(setDoc(doc(db, 'academies/default/data/settings'), { theme: 'y' }));
  await assertFails(setDoc(doc(db, 'academies/default/data/settings'), { passwords: { director: 'x' } }));
  await assertSucceeds(setDoc(doc(db, 'academies/default/data/teachers'), { teachers: [{ id: 't1', name: '선생' }] }));
  await assertSucceeds(deleteDoc(doc(db, 'academies/default/lessonChecks/2026-10-01_c1_101')));
});

test('읽기 전용 원장: 읽기만', async () => {
  const db = as('readonly');
  await assertSucceeds(getDocs(collection(db, 'academies/default/students')));
  await assertSucceeds(getDoc(doc(db, 'storage/paran__payments')));
  await assertFails(setDoc(doc(db, 'academies/default/students/101'), { name: 'x', studentPassword: LOCKED, parentPassword: LOCKED }));
  await assertFails(setDoc(doc(db, 'storage/paran__students'), { value: '[]' }));
  await assertFails(setDoc(doc(db, 'academies/default/lessonChecks/2026-10-02_c1_101'), { studentId: '101', date: '2026-10-02', classId: 'c1', academyId: 'default' }));
});

test('생존 섬 저장: 학생 본인만 쓰고, 학부모는 자녀 것 읽기만, 선생님·원장은 열람', async () => {
  const { serverTimestamp } = await import('firebase/firestore');
  const save = (extra = {}) => ({ studentId: '101', name: '홍길동', updatedAt: serverTimestamp(), lessons: 3, applied: 3, beta: false,
    summary: { nw: 1200, cities: 2, jobs: 3, hp: 90 }, state: JSON.stringify({ x: 1 }), ...extra });
  await assertSucceeds(setDoc(doc(as('student'), 'academies/default/islandSaves/101'), save()));
  await assertFails(setDoc(doc(as('parent'), 'academies/default/islandSaves/101'), save()));
  for (const who of ['student', 'parent']) {
    const db = as(who);
    await assertSucceeds(getDoc(doc(db, 'academies/default/islandSaves/101')));
    await assertFails(setDoc(doc(db, 'academies/default/islandSaves/102'), save({ studentId: '102' })));
    await assertFails(getDoc(doc(db, 'academies/default/islandSaves/102')));
    await assertFails(setDoc(doc(db, 'academies/default/islandSaves/101'), save({ studentId: '102' })));
    await assertFails(setDoc(doc(db, 'academies/default/islandSaves/101'), save({ hack: true })));
    await assertFails(setDoc(doc(db, 'academies/default/islandSaves/101'), save({ updatedAt: 'x' })));
    await assertFails(setDoc(doc(db, 'academies/default/islandSaves/101'), save({ state: 'x'.repeat(200001) })));
    await assertFails(deleteDoc(doc(db, 'academies/default/islandSaves/101')));
  }
  await assertSucceeds(getDoc(doc(as('teacher'), 'academies/default/islandSaves/101')));
  await assertSucceeds(getDocs(collection(as('readonly'), 'academies/default/islandSaves')));
  await assertFails(setDoc(doc(as('teacher'), 'academies/default/islandSaves/101'), save()));
  await assertFails(getDoc(doc(as('anon'), 'academies/default/islandSaves/101')));
  await assertFails(getDocs(collection(as('student'), 'academies/default/islandSaves')));
  await assertSucceeds(deleteDoc(doc(as('director'), 'academies/default/islandSaves/101')));
});

test('생존 섬 선생님 한마디: 선생님·원장 쓰기, 가족은 본인 것 읽기만', async () => {
  const { serverTimestamp } = await import('firebase/firestore');
  const note = (extra = {}) => ({ studentId: '101', note: '잘하고 있어요!', by: '이선생', day: '2026-10-01', updatedAt: serverTimestamp(), ...extra });
  const p = 'academies/default/islandNotes/101';
  await assertSucceeds(setDoc(doc(as('teacher'), p), note()));
  await assertSucceeds(setDoc(doc(as('director'), p), note({ by: '원장' })));
  await assertFails(setDoc(doc(as('readonly'), p), note()));
  await assertFails(setDoc(doc(as('student'), p), note()));
  await assertFails(setDoc(doc(as('parent'), p), note()));
  await assertFails(setDoc(doc(as('teacher'), p), note({ note: 'x'.repeat(301) })));
  await assertFails(setDoc(doc(as('teacher'), p), note({ studentId: '102' })));
  await assertFails(setDoc(doc(as('teacher'), p), note({ day: '10/01/2026' })));
  await assertFails(setDoc(doc(as('teacher'), p), note({ extra: 1 })));
  await assertFails(setDoc(doc(as('teacher'), p), note({ updatedAt: 'now' })));
  await assertSucceeds(getDoc(doc(as('student'), p)));
  await assertSucceeds(getDoc(doc(as('parent'), p)));
  await assertSucceeds(getDoc(doc(as('readonly'), p)));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'academies/default/islandNotes/102'), { note: 'x' }));
  await assertFails(getDoc(doc(as('student'), 'academies/default/islandNotes/102')));
  await assertFails(getDoc(doc(as('anon'), p)));
  await assertFails(deleteDoc(doc(as('teacher'), p)));
  await assertSucceeds(deleteDoc(doc(as('director'), p)));
});

test('생존 섬 나와 비교(islandStats): 선생님·원장만 bands 문서 쓰기, 로그인한 계정은 읽기', async () => {
  const { serverTimestamp } = await import('firebase/firestore');
  const bands = (extra = {}) => ({ phase: 'live', day: '2026-10-05', updatedAt: serverTimestamp(),
    groups: { 전체: { n: 12, p25: [1, 2], p50: [2, 3], p75: [3, 4] }, 중2: { n: 6, p25: [1], p50: [2], p75: [3] } }, ...extra });
  const p = 'academies/default/islandStats/bands';
  await assertSucceeds(setDoc(doc(as('teacher'), p), bands()));
  await assertSucceeds(setDoc(doc(as('director'), p), bands()));
  for (const who of ['readonly', 'student', 'parent', 'anon']) await assertFails(setDoc(doc(as(who), p), bands()));
  await assertFails(setDoc(doc(as('teacher'), 'academies/default/islandStats/other'), bands()));
  await assertFails(setDoc(doc(as('teacher'), p), bands({ phase: 'x' })));
  await assertFails(setDoc(doc(as('teacher'), p), bands({ extra: 1 })));
  await assertFails(setDoc(doc(as('teacher'), p), bands({ updatedAt: 'now' })));
  const many = Object.fromEntries(['전체', '중1', '중2', '중3', '고1', '고2', '고3', '초6'].map((g) => [g, { n: 5 }]));
  await assertFails(setDoc(doc(as('teacher'), p), bands({ groups: many })));
  for (const who of ['student', 'parent', 'readonly']) await assertSucceeds(getDoc(doc(as(who), p)));
  await assertFails(getDoc(doc(as('anon'), p)));
  await assertFails(deleteDoc(doc(as('teacher'), p)));
  await assertSucceeds(deleteDoc(doc(as('director'), p)));
});

test('2단계 전: 다른 학생의 학생별 문서는 아직 읽힌다 (strict() 켜면 막힘)', async () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /function strict\(\) \{ return false; \}/);
  await assertSucceeds(getDoc(doc(as('student'), 'storage/paran__report__김철수')));
});
