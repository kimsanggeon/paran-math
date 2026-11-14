// 수업체크에서 온 시험(fromLessonCheck)의 채점판 배점이 1문항 1점으로 잘못 잡힌 것 → 100점 만점 균등 배점으로
//   실행: node scripts/fix-lc-test-points.mjs --apply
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
    const n = (t?.testAnswers || []).length; const pts = t?.problemPoints || [];
    if (!t?.fromLessonCheck || !n || pts.length !== n) return t;
    const sum = pts.reduce((a, p) => a + (Number(p) || 0), 0);
    if (sum !== n) return t; // 1점씩이 아니면 선생님이 손본 것
    notes.push(`${sess.sessionNumber}회차 ${sess.date} ${t.testType} ${n}문항: 1점씩 → ${equal(100, n)[0]}점씩`);
    return { ...t, problemPoints: equal(100, n) };
  }) }));
  if (!notes.length) continue;
  console.log(`== ${s.name}`); notes.forEach((x) => console.log('  ' + x));
  if (APPLY) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(ref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now }); }
}
console.log(APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
