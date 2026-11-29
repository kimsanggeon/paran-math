// 10/15 수업체크 기록의 일일테스트(daily) 점수와 보고서 회차의 테스트를 비교
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const date = process.argv[2] || '2026-10-15';
const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('date', '==', date)));
const st = await getDocs(collection(db, 'academies', 'default', 'students')); const name = {}; st.forEach((d) => { name[d.id] = d.data().name; });
for (const c of lc.docs) {
  const v = c.data(); const sc = v.record?.scores || {}; if (!sc.daily && !sc.weekly) continue;
  const n = name[v.studentId];
  console.log(`== ${n} ${date} 기록 scores:`); Object.entries(sc).forEach(([k, s]) => console.log('   ', k, JSON.stringify({ ...s, parts: s.parts }).slice(0, 260)));
  const rs = await getDoc(doc(db, 'storage', `paran__report__${n}`)); if (!rs.exists()) continue;
  const rep = JSON.parse(rs.data().value); const sess = (rep.sessions || []).filter((s) => s.date === date);
  sess.forEach((s) => { console.log(`   회차 ${s.sessionNumber} testType=${s.testType} tests:`); (s.tests || []).forEach((t) => console.log('     ', JSON.stringify({ testType: t.testType, fromLessonCheck: t.fromLessonCheck, lcKey: t.lcKey, score: t.testScore, total: t.testTotal, q: t.testQuestionCount, ans: (t.testAnswers || []).length, scope: t.testScope, diff: t.difficulty }))); });
}
process.exit(0);
