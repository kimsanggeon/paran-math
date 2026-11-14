// 📝 백지테스트 점수 추적: 수업체크 record.scores.blank / summary.scoreSummary.blank / blankTest 결과 ↔ 보고서 회차 시험
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const from = process.argv[2] || '2026-10-13';
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const rows = lc.docs.map((d) => d.data()).filter((v) => v.date >= from && (v.record?.scores?.blank || v.record?.blankTest || v.record?.blankNoteHeld)).sort((a, b) => a.studentName.localeCompare(b.studentName) || a.date.localeCompare(b.date));
const reps = {};
for (const v of rows) {
  if (!reps[v.studentName]) { const rs = await getDoc(doc(db, 'storage', `paran__report__${v.studentName}`)); reps[v.studentName] = rs.exists() ? JSON.parse(rs.data().value) : { sessions: [] }; }
  const sess = (reps[v.studentName].sessions || []).find((s) => s.date === v.date);
  const rt = (sess?.tests || []).filter((t) => t?.testType === '백지테스트').map((t) => `${t.testScore}/${t.testTotal}${t.fromLessonCheck ? '[lc]' : ''}`).join(',');
  const b = v.record?.scores?.blank; const ss = v.summary?.scoreSummary?.blank;
  console.log(`${v.studentName} ${v.date} | scores.blank=${b ? `${b.parts?.main?.correct}/${b.parts?.main?.total}${b.fromReport ? '(보고서)' : ''}` : '-'} | summary.blank=${ss ? `${ss.score}점 ${ss.correct}/${ss.total}` : '-'} | blankTest=${v.record?.blankTest || '-'} held=${v.record?.blankNoteHeld ?? '-'} | 보고서: ${sess ? (rt || '회차 있음·백지 없음') : '회차 없음'}`);
}
process.exit(0);
