// 보고서에서 직접 넣은 시험(시행일 이후)을 수업체크 기록 scores 로 한 번 넘긴다 — 저장 때 자동으로 하는 것과 같은 규칙
//   실행: node scripts/backfill-report-tests-to-check.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { sessionToLcScores, mergeLcScores } from '../src/lessonContentSync.js';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const ONLY = (process.argv.find((a) => a.startsWith('--date=')) || '').slice(7); // 그 날짜만 (예: --date=2026-11-05)
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const rec = {}; lc.forEach((d) => { const v = d.data(); if (v.record?.attendance?.status) rec[`${v.studentId}|${v.date}`] = { ref: d.ref, record: v.record }; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let n = 0;
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  for (const sess of rep.sessions || []) {
    if (!sess?.date || sess.date < '2026-10-01') continue;
    if (ONLY && sess.date !== ONLY) continue;
    const r = rec[`${d.id}|${sess.date}`]; if (!r) continue;
    const pushed = sessionToLcScores(sess); if (!Object.keys(pushed).length) continue;
    const next = mergeLcScores(r.record.scores || {}, pushed);
    if (JSON.stringify(next) === JSON.stringify(r.record.scores || {})) continue;
    console.log(`${s.name} ${sess.date}: ${Object.entries(pushed).map(([k, v]) => `${k} ${v.parts.main.correct}/${v.parts.main.total}${v.graded ? '(채점판)' : ''}${next[k]?.fromReport ? '' : ' → 수업체크 값 유지'}`).join(', ')}`);
    n += 1;
    if (APPLY) await updateDoc(r.ref, { 'record.scores': next });
  }
}
console.log(`${n}건`, APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
