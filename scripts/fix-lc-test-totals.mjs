// 수업체크에서 온 시험(fromLessonCheck)의 testScore/testTotal 이 '정답 수/문항 수'로 들어간 것 → '환산 점수/100' 으로 (보고서 기준)
//   실행: node scripts/fix-lc-test-totals.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const equal = (full, n) => { const per = Math.round((full / n) * 100) / 100; const pts = Array(n).fill(String(per)); pts[n - 1] = String(Math.round((full - per * (n - 1)) * 100) / 100); return pts; };
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const ref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(ref); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const notes = [];
  rep.sessions = (rep.sessions || []).map((sess) => ({ ...sess, tests: (sess.tests || []).map((t) => {
    if (!t?.fromLessonCheck || t.testTotal === '100') return t;
    const total = Number(t.testTotal) || 0, correct = Number(t.testScore) || 0; if (!total) return t;
    const score = Math.round((correct / total) * 1000) / 10;
    const out = { ...t, testScore: String(score), testTotal: '100', testQuestionCount: total, lcCorrect: correct };
    const n = (t.testAnswers || []).length;
    if (n && (t.problemPoints || []).reduce((a, p) => a + (Number(p) || 0), 0) === n) out.problemPoints = equal(100, n);
    notes.push(`${sess.sessionNumber}회차 ${sess.date} ${t.testType}: ${correct}/${total} → ${score}점/100${n ? ' · 배점 균등' : ''}`);
    return out;
  }) }));
  if (!notes.length) continue;
  console.log(`== ${s.name}`); notes.forEach((x) => console.log('  ' + x));
  if (APPLY) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(ref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now }); }
}
console.log(APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
