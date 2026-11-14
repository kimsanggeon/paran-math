// 2026-10-08 수업체크 ↔ 보고서 연동 보정 (audit-lc-sync.mjs 결과)
//   ① 시험 중복: 보고서 채점판(문항별 O/X)으로 직접 넣은 시험과 같은 종류의 '수업체크' 시험을 뺀다
//   ② 보고서에만 있는 과제·학습 내용(시행일 이후): 연동 id 를 붙여 그 날짜 수업체크 기록에 넣는다 (기록이 없는 날짜는 건너뜀)
//   실행: node scripts/fix-lc-sync-backfill.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { lcLists, sessionToLc, mergeLcItems, genLcId } from '../src/lessonContentSync.js';

const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const LAUNCH = '2026-10-01';
const graded = (t) => (t?.testAnswers || []).some((a) => a === true || a === false);

const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const recRef = {}; lc.forEach((d) => { const v = d.data(); if (v.record?.attendance?.status) recRef[`${v.studentId}|${v.date}`] = { ref: d.ref, record: v.record }; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const notes = []; let repChanged = false; const pushes = [];
  rep.sessions = (rep.sessions || []).map((sess) => {
    if (!sess?.date || sess.date < LAUNCH) return sess;
    let out = sess;
    // ① 시험 중복
    const manual = new Set((sess.tests || []).filter((t) => t && !t.fromLessonCheck && t.testType).map((t) => t.testType));
    const tests = (sess.tests || []).filter((t) => !(t?.fromLessonCheck && manual.has(t.testType) && !graded(t)));
    if (tests.length !== (sess.tests || []).length) { notes.push(`${sess.sessionNumber}회차 ${sess.date} 시험 중복 ${(sess.tests || []).length - tests.length}건 제거`); out = { ...out, tests }; repChanged = true; }
    // ② 연동 id 없는 과제·학습 내용에 id 부여
    const stamp = (list, isBlank) => (list || []).map((c) => (c && !c.lcId && !isBlank(c) && !c.isAssignment ? { ...c, lcId: genLcId(), lcAt: 1 } : c));
    const a2 = stamp(out.assignments, (a) => !a.textbook && !a.customTextbook && !a.pages);
    const l2 = stamp(out.lessonContents, (c) => !c.textbook && !c.customTextbook && !c.mainUnit && !c.detailUnit && !c.pages);
    if (JSON.stringify(a2) !== JSON.stringify(out.assignments || []) || JSON.stringify(l2) !== JSON.stringify(out.lessonContents || [])) { out = { ...out, assignments: a2, lessonContents: l2 }; repChanged = true; notes.push(`${sess.sessionNumber}회차 ${sess.date} 연동 id 부여`); }
    // 수업체크 기록으로
    const r = recRef[`${d.id}|${sess.date}`];
    if (r) {
      const lists = sessionToLc(out);
      const base = lcLists(r.record);
      const A = mergeLcItems(base.lessons, lists.lessons, base.deleted, lists.deleted);
      const B = mergeLcItems(base.homeworks, lists.homeworks, base.deleted, lists.deleted);
      const same = JSON.stringify(A.items) === JSON.stringify(r.record.lessons || []) && JSON.stringify(B.items) === JSON.stringify(r.record.homeworks || []);
      if (!same) { pushes.push({ ref: r.ref, patch: { 'record.lessons': A.items, ...(base.exempt ? {} : { 'record.homeworks': B.items }), 'record.contentDeleted': A.del } }); notes.push(`${sess.sessionNumber}회차 ${sess.date} → 수업체크 숙제 ${B.items.length}건 · 수업 ${A.items.length}건`); }
    }
    return out;
  });
  if (!notes.length) continue;
  console.log(`== ${s.name}`); notes.forEach((n) => console.log('  ' + n));
  if (APPLY) {
    if (repChanged) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(doc(db, 'storage', `paran__report__${s.name}`), { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now }); }
    for (const p of pushes) await updateDoc(p.ref, p.patch);
  }
}
console.log(APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
