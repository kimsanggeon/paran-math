// 2단계(strict) 규칙 미리 검증 — firestore.rules 의 strict() 를 true 로 바꾼 사본으로 테스트
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let env;
const me = { role: 'student', aid: 'default', sid: '101', nk: '홍길동', nm: '홍길동' };
before(async () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
    .replace('function strict() { return false; }', 'function strict() { return true; }');
  env = await initializeTestEnvironment({ projectId: 'paran-math-strict', firestore: { rules, host: '127.0.0.1', port: 8085 } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const d of ['paran__report__홍길동', 'paran__report__김철수', 'report__김철수', 'paran__studytime__김철수', 'paran__ticket-requests'])
      await setDoc(doc(db, 'storage', d), { value: '{}' });
    await setDoc(doc(db, 'academies/default/reports/김철수'), { x: 1 });
    await setDoc(doc(db, 'academies/default/reports/홍길동'), { x: 1 });
  });
});

test('strict: 학생별 문서는 본인 것만', async () => {
  const db = env.authenticatedContext('s_101', me).firestore();
  await assertSucceeds(getDoc(doc(db, 'storage/paran__report__홍길동')));
  await assertSucceeds(setDoc(doc(db, 'storage/paran__mindset__홍길동'), { value: '{}' }));
  await assertFails(getDoc(doc(db, 'storage/paran__report__김철수')));
  await assertFails(getDoc(doc(db, 'storage/report__김철수')));
  await assertFails(getDoc(doc(db, 'storage/paran__studytime__김철수')));
  await assertFails(setDoc(doc(db, 'storage/paran__report__김철수'), { value: '{}' }));
  await assertSucceeds(getDoc(doc(db, 'storage/paran__ticket-requests'))); // 공용 목록은 그대로
  await assertSucceeds(getDoc(doc(db, 'academies/default/reports/홍길동')));
  await assertFails(getDoc(doc(db, 'academies/default/reports/김철수')));
});

test('strict: 선생님은 모든 학생 문서', async () => {
  const db = env.authenticatedContext('t_1', { role: 'teacher', aid: 'default', tid: '1' }).firestore();
  await assertSucceeds(getDoc(doc(db, 'storage/paran__report__김철수')));
});
