// 🧪 보고서에 '수업체크 연동 시험([lc])'은 남아 있는데 수업체크 기록에서 사라진 점수를 되살린다
//   node scripts/restore-lc-daily-from-report.mjs 2026-10-22 [--apply]
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, query, where, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const date = process.argv[2]; const APPLY = process.argv.includes('--apply');
const K = { '일일테스트': ['daily', '일일테스트'], '주간테스트': ['weekly', '주간테스트'], '월말테스트': ['monthly', '월말테스트'], '정기고사': ['exam', '정기고사'], '성취도평가': ['achievement', '성취도평가'], '백지테스트': ['blank', '백지테스트'], '기타': ['etc', '기타'] };
const DIFF = { highest: '최상', high: '상', medium: '중', 'medium-low': '중하' };
const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('date', '==', date)));
let n = 0;
for (const d of lc.docs) {
  const v = d.data(); const rs = await getDoc(doc(db, 'storage', `paran__report__${v.studentName}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const sess = (rep.sessions || []).find((x) => x.date === date); if (!sess) continue;
  const patch = {}; const notes = [];
  (sess.tests || []).forEach((t) => {
    if (!t?.fromLessonCheck || t.lcKey !== `${date}|${K[t.testType]?.[0]}`) return;
    const [k, label] = K[t.testType] || []; if (!k || v.record?.scores?.[k]) return;
    const total = Number(t.testQuestionCount) || 0; const correct = Number(t.lcCorrect) || 0; if (!total) return;
    const entry = { date: String(t.lcTestDate || date), scope: String(t.testScope || ''), difficulty: DIFF[t.difficulty] || '', result: t.lcResult || '', nextScope: String(t.lcNextScope || ''), parts: { main: { total, correct, date: '' } } };
    if (k === 'blank') { delete entry.result; delete entry.nextScope; delete entry.difficulty; }
    const score = Math.round((correct / total) * 1000) / 10;
    patch[`record.scores.${k}`] = entry;
    patch[`summary.scoreSummary.${k}`] = { label, total, correct, score, date: entry.date, scope: entry.scope, ...(entry.difficulty !== undefined ? { difficulty: entry.difficulty || null } : {}), ...(entry.result !== undefined ? { result: entry.result || null, nextScope: entry.nextScope } : {}), parts: { main: { label: '전체', total, correct, date: entry.date } } };
    notes.push(`${label} ${correct}/${total} (${entry.result || ''} ${entry.scope})`);
  });
  if (!notes.length) continue; n++;
  console.log(`${v.studentName} ${date}: 되살림 → ${notes.join(' · ')}`);
  if (APPLY) await updateDoc(d.ref, patch);
}
console.log(`${n}명`, APPLY ? '✅ 저장' : '(미리보기 — --apply)');
process.exit(0);
