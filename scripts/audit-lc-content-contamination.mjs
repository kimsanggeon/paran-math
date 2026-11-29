// 📖 수업 내용·숙제 연동 오염 전수 조사 — 보고서 회차의 lcId 항목이 '다른 학생'의 수업체크 기록에서 온 것인지 확인
//   실행: node scripts/audit-lc-content-contamination.mjs
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const owner = {}; // lcId → { studentId, name, date }
const own = {}; // studentId → Set(lcId)
lc.forEach((d) => { const v = d.data(); const r = v.record || {};
  [...(r.lessons || []), ...(r.homeworks || [])].forEach((x) => { if (!x?.id) return; owner[x.id] = { studentId: v.studentId, name: v.studentName, date: v.date }; (own[v.studentId] = own[v.studentId] || new Set()).add(x.id); });
});
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const out = [];
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  (rep.sessions || []).forEach((sess) => {
    if (!sess?.date || sess.date < '2026-10-01') return;
    const check = (kind, list) => (list || []).forEach((x) => {
      if (!x?.lcId) return;
      const o = owner[x.lcId];
      if (o && String(o.studentId) !== String(d.id)) out.push({ student: s.name, session: sess.sessionNumber, date: sess.date, kind, lcId: x.lcId, from: `${o.name} ${o.date}`, text: `${x.textbook === '기타' ? x.customTextbook : x.textbook} ${x.grade || ''} ${x.semester || ''} ${x.pages || ''}`.trim() });
    });
    check('과제', sess.assignments); check('학습내용', sess.lessonContents);
    (sess.tests || []).forEach((t) => { if (t?.fromLessonCheck && t.lcKey && !String(t.lcKey).startsWith(sess.date)) out.push({ student: s.name, session: sess.sessionNumber, date: sess.date, kind: '시험', lcId: t.lcKey, from: '날짜 불일치', text: t.testType }); });
  });
}
console.log(`오염 의심 ${out.length}건`);
out.forEach((o) => console.log(`${o.student} ${o.session}회차 ${o.date} · ${o.kind} · ${o.text} ← ${o.from} (${o.lcId})`));
process.exit(0);
