// 🧪 몰입관 보고서에서 직접 넣은 시험(일일·주간·월말…) → 수업체크 record.scores 연동 점검 (날짜 ≥ from)
//   node scripts/audit-report-tests-to-check.mjs 2026-10-20
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const from = process.argv[2] || '2026-10-20';
const TYPE_TO_K = { '일일테스트': 'daily', '주간테스트': 'weekly', '월말테스트': 'monthly', '정기고사': 'exam', '성취도평가': 'achievement', '백지테스트': 'blank', '기타': 'etc' };
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const byKey = {}; lc.forEach((d) => { const v = d.data(); if (v.date >= from) byKey[`${v.studentName}|${v.date}`] = v; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let ok = 0, miss = 0, noRec = 0;
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  (rep.sessions || []).filter((x) => x.date >= from).forEach((sess) => {
    const tests = [...(sess.tests || [])];
    if (sess.testType && !tests.some((t) => t && t.testType === sess.testType)) tests.push({ testType: sess.testType, testAnswers: sess.testAnswers, testScore: sess.testScore, testTotal: sess.testTotal });
    const rec = byKey[`${s.name}|${sess.date}`];
    tests.forEach((t) => {
      if (!t || t.fromLessonCheck) return; const k = TYPE_TO_K[t.testType]; if (!k) return;
      const answers = (t.testAnswers || []).filter((a) => a === true || a === false);
      const total = answers.length || Number(t.testTotal) || 0; const correct = answers.length ? answers.filter((a) => a === true).length : Number(t.testScore) || 0;
      if (!rec) { noRec++; console.log(`· ${s.name} ${sess.date} ${t.testType} ${correct}/${total}: 수업체크 기록 없음 (출석 체크 전이면 정상)`); return; }
      const sc = rec.record?.scores?.[k];
      if (sc && sc.fromReport && Number(sc.parts?.main?.total) === total && Number(sc.parts?.main?.correct) === correct) { ok++; return; }
      miss++; console.log(`✖ ${s.name} ${sess.date} ${t.testType} 보고서 ${correct}/${total} ↔ 수업체크 ${sc ? `${sc.fromReport ? '(보고서)' : '(직접)'} ${sc.parts?.main?.correct}/${sc.parts?.main?.total}` : '없음'}`);
    });
    // 과제
    const want = (sess.assignments || []).filter((a) => a && a.lcId && (a.textbook || a.customTextbook || a.pages));
    if (rec && want.length) {
      const have = new Set((rec.record?.homeworks || []).map((h) => h.id)); const del = rec.record?.contentDeleted || {};
      want.forEach((a) => { if (!have.has(a.lcId) && !del[a.lcId]) { miss++; console.log(`✖ ${s.name} ${sess.date} 과제 '${a.textbook === '기타' ? a.customTextbook : a.textbook} ${a.pages || ''}' 수업체크에 없음`); } });
    }
  });
}
console.log(JSON.stringify({ from, ok, miss, noRec }));
process.exit(0);
