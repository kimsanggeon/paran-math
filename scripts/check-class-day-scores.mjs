// 한 날짜의 모든 수업체크 기록: 반·학생·갱신시각·scores 키·보고서의 같은 날 lc 시험 — node scripts/check-class-day-scores.mjs 2026-10-22
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const date = process.argv[2];
const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('date', '==', date)));
const rows = lc.docs.map((d) => d.data()).sort((a, b) => (a.className || '').localeCompare(b.className || '') || a.studentName.localeCompare(b.studentName));
for (const v of rows) {
  const rs = await getDoc(doc(db, 'storage', `paran__report__${v.studentName}`));
  let lcTests = '-';
  if (rs.exists()) { try { const rep = JSON.parse(rs.data().value); const s = (rep.sessions || []).find((x) => x.date === date); lcTests = s ? (s.tests || []).map((t) => `${t.testType}${t.fromLessonCheck ? '[lc]' : ''}${(t.testAnswers || []).some((a) => a === true || a === false) ? '(채점)' : ''}`).join(',') || '없음' : '회차없음'; } catch {} }
  console.log(`${v.className} | ${v.studentName} | att=${v.record?.attendance?.status || '-'} | up=${v.updatedAt?.toDate?.().toISOString()} | scores=${Object.keys(v.record?.scores || {}).join(',') || '없음'} | 보고서: ${lcTests}`);
}
process.exit(0);
