// 📤 수업체크 기록 → 보고서 회차 일괄 반영 (2026-10-19) — 앱이 저장할 때 하는 것과 같은 규칙(paran-check/src/lib/content.js mergeRecordIntoReport)
//   실행: node scripts/backfill-check-to-report.mjs          (미리보기)
//         node scripts/backfill-check-to-report.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import { mergeRecordIntoReport } from '../paran-check/src/lib/content.js';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const byStudent = {}; lc.forEach((d) => { const v = d.data(); if (v.date >= '2026-10-01' && v.record?.attendance?.status) (byStudent[v.studentId] = byStudent[v.studentId] || []).push(v); });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let n = 0;
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const recs = (byStudent[d.id] || []).sort((a, b) => String(a.date).localeCompare(String(b.date))); if (!recs.length) continue;
  const ref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(ref); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const before = rep.sessions.length; const notes = [];
  for (const v of recs) { const next = mergeRecordIntoReport(rep, v.date, v.record); if (next) { rep = next; notes.push(v.date); } }
  if (!notes.length) continue;
  n++;
  console.log(`${s.name}: ${notes.join(', ')} 반영${rep.sessions.length !== before ? ` · 회차 ${before}→${rep.sessions.length}` : ''}`);
  if (APPLY) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(ref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now }); }
}
console.log(`${n}명`, APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
