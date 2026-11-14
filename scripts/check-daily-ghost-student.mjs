// 학생의 모든 수업체크 기록에서 scores 와 updatedAt, 보고서 회차의 수업체크 연동 시험을 나열
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, query, where } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
for (const name of process.argv.slice(2)) {
  const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('studentName', '==', name)));
  const rows = lc.docs.map((d) => d.data()).filter((v) => v.date >= '2026-10-01').sort((a, b) => a.date.localeCompare(b.date));
  console.log(`== ${name}: 기록 ${rows.length}건`);
  rows.forEach((v) => {
    const sc = v.record?.scores || {}; const up = v.updatedAt?.toDate ? v.updatedAt.toDate().toISOString() : v.updatedAt;
    const s = Object.entries(sc).map(([k, x]) => `${k}${x.fromReport ? '(보고서)' : ''}@${x.date || '-'} ${x.parts?.main?.correct ?? '?'}/${x.parts?.main?.total ?? '?'} ${x.result || ''}`).join(' | ');
    console.log(`  ${v.date} att=${v.record?.attendance?.status || '-'} up=${up} scores: ${s || '-'}`);
  });
  const rs = await getDoc(doc(db, 'storage', `paran__report__${name}`)); if (!rs.exists()) continue;
  const rep = JSON.parse(rs.data().value);
  (rep.sessions || []).filter((s) => s.date >= '2026-10-01').forEach((s) => {
    const ts = (s.tests || []).map((t) => `${t.testType}${t.fromLessonCheck ? `[lc ${t.lcKey}]` : ''} ${t.testScore}/${t.testTotal} ans=${(t.testAnswers || []).filter((a) => a === true || a === false).length}`).join(' | ');
    if (ts || s.testType) console.log(`  회차${s.sessionNumber} ${s.date}${s.fromLessonCheck ? '(auto)' : ''} testType=${s.testType || ''} tests: ${ts}`);
  });
}
process.exit(0);
