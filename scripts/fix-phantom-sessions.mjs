// 👻 유령 회차·기록 정리 (2026-10-19)
//   ① 자동 생성된 회차 중 연동 항목이 전부 다른 회차에 있는 것 → 회차 삭제, 10월 회차 번호를 날짜순으로 다시 매김
//   ② 그 날짜가 반 수업 요일이 아니면 수업체크 기록도 '체크 없음'으로 비움 (날짜를 잘못 고른 채 열린 기록)
//   실행: node scripts/fix-phantom-sessions.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { emptyRecord } from '../paran-check/src/config/checkItems.js';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const cs = await getDocs(collection(db, 'academies', 'default', 'classes')); const classOf = {}; cs.forEach((d) => { const c = d.data(); (c.studentIds || []).forEach((id) => { classOf[String(id)] = c; }); });
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks')); const recs = {}; lc.forEach((d) => { const v = d.data(); recs[`${v.studentId}|${v.date}`] = { ref: d.ref, ...v }; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
for (const d of st.docs) { const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(rref); if (!rs.exists()) continue;
  const rep = JSON.parse(rs.data().value); const ss = rep.sessions || [];
  const drop = new Set(); const notes = [];
  ss.forEach((sess, i) => {
    if (!sess?.fromLessonCheck || !sess.date || sess.date < '2026-10-01') return;
    const ids = [...(sess.assignments || []), ...(sess.lessonContents || [])].map((x) => x?.lcId).filter(Boolean);
    if (!ids.length) return;
    const all = ids.every((id) => ss.some((o, j) => j !== i && [...(o.assignments || []), ...(o.lessonContents || [])].some((x) => x?.lcId === id)));
    if (!all) return;
    const hasTests = (sess.tests || []).some((t) => t && !t.fromLessonCheck && (t.testScore || (t.testAnswers || []).length));
    if (hasTests) { notes.push(`  (보류) ${sess.sessionNumber}회차 ${sess.date}: 직접 넣은 시험 있음`); return; }
    drop.add(i);
    const cls = classOf[d.id]; const classDay = cls?.days?.length ? cls.days.includes(DAY[new Date(sess.date + 'T00:00:00').getDay()]) : null;
    notes.push(`  회차 삭제 ${sess.sessionNumber}회차 ${sess.date}${classDay === false ? ' + 수업체크 기록 비움(수업 요일 아님)' : ''}`);
    if (classDay === false) { const r = recs[`${d.id}|${sess.date}`]; if (r) notes.push({ emptyRef: r.ref, date: sess.date }); }
  });
  if (!drop.size) continue;
  let next = ss.filter((_, i) => !drop.has(i));
  let n = next.filter((x) => !(x?.date >= '2026-10-01')).reduce((m, x) => Math.max(m, Number(x?.sessionNumber) || 0), 0);
  next = next.map((x) => (x && x.date >= '2026-10-01' ? { ...x, sessionNumber: ++n } : x));
  const ci = Math.min(rep.currentSessionIndex ?? 0, next.length - 1);
  console.log(`== ${s.name}: 회차 ${ss.length} → ${next.length}`); notes.forEach((x) => { if (typeof x === 'string') console.log(x); });
  if (APPLY) {
    const value = JSON.stringify({ ...rep, sessions: next, currentSessionIndex: ci }); const now = new Date().toISOString();
    await setDoc(rref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now });
    for (const x of notes) { if (typeof x === 'object' && x.emptyRef) { const r = emptyRecord(); await updateDoc(x.emptyRef, { record: r, flags: [], summary: {}, emptiedAt: now, phantomNote: '반 수업 요일 아닌 날 기록(복사본) — 2026-10-19 정리' }); } }
  }
}
console.log(APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
