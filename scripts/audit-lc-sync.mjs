// 📖🧪 수업체크 ↔ 보고서 연동 점검 — 과제(숙제) 항목 불일치 · 시험 중복
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const rec = {}; lc.forEach((d) => { const v = d.data(); if (v.date >= '2026-10-01' && v.record?.attendance?.status) rec[`${v.studentId}|${v.date}`] = v; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const txt = (a) => `${a.textbook === '기타' ? a.customTextbook : a.textbook} ${a.grade || ''} ${a.semester || ''} ${a.pages || a.text || ''}`.replace(/\s+/g, ' ').trim();
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const lines = [];
  (rep.sessions || []).forEach((sess) => {
    if (!sess?.date || sess.date < '2026-10-01') return;
    // 시험 중복 — 같은 종류(testType+customTestName)가 두 번 이상
    const seen = {};
    (sess.tests || []).forEach((t) => { const k = `${t.testType}|${t.customTestName || ''}`; (seen[k] = seen[k] || []).push(t); });
    Object.entries(seen).filter(([, v]) => v.length > 1).forEach(([k, v]) => lines.push(`  ⚠ 시험 중복 ${sess.sessionNumber}회차 ${sess.date}: ${k.split('|')[0]} ×${v.length} (${v.map((t) => `${t.testScore}/${t.testTotal}${t.fromLessonCheck ? ' 수업체크' : ' 직접'}${(t.testAnswers || []).some((a) => a === true || a === false) ? ' 채점판' : ''}`).join(', ')})`));
    // 과제 ↔ 수업체크 숙제 목록
    const r = rec[`${d.id}|${sess.date}`];
    if (!r) return;
    const hw = r.record.homeworks || [];
    const asg = (sess.assignments || []).filter((a) => a && (a.textbook || a.customTextbook || a.pages));
    const asgIds = new Set(asg.map((a) => a.lcId).filter(Boolean));
    const hwIds = new Set(hw.map((h) => h.id));
    const del = r.record.contentDeleted || {}, sdel = sess.lcDeleted || {};
    hw.forEach((h) => { if (!asgIds.has(h.id) && !sdel[h.id]) lines.push(`  ✖ 수업체크에만 있는 숙제 ${sess.sessionNumber}회차 ${sess.date}: ${txt(h)} (${h.id})`); });
    asg.forEach((a) => { if (!a.lcId) lines.push(`  · 연동 id 없는 과제 ${sess.sessionNumber}회차 ${sess.date}: ${txt(a)}`); else if (!hwIds.has(a.lcId) && !del[a.lcId]) lines.push(`  ✖ 보고서에만 있는 과제 ${sess.sessionNumber}회차 ${sess.date}: ${txt(a)} (${a.lcId})`); });
  });
  if (lines.length) { console.log(`== ${s.name}`); lines.forEach((l) => console.log(l)); }
}
process.exit(0);
