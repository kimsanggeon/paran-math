// 수업체크 앱이 '앱을 열기만 해서' 만든 유령 기록 정리 — 출결 없음 + 숙제만 자동 채움 + 다른 체크 없음
//   node scripts/cleanup-phantom-lessonchecks.mjs          (목록만)
//   node scripts/cleanup-phantom-lessonchecks.mjs --apply  (삭제)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, deleteDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const apply = process.argv.includes('--apply');
// --dates=2026-09-19,2026-09-25 : 이 날짜만
const dateArg = (process.argv.find(a => a.startsWith('--dates=')) || '').slice(8);
const onlyDates = dateArg ? new Set(dateArg.split(',')) : null;
const s = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const out = [];
s.forEach(d => {
  const r = d.data().record || {};
  const stampKeys = Object.keys(r.stamps || {});
  const onlyHw = stampKeys.length <= 1 && stampKeys.every(k => k === 'homework.status');
  const empty = !r.attendance?.status && !r.focus && !Object.values(r.counts || {}).some(Boolean)
    && !r.wrongNote && !(r.wrongNoteWrite?.total) && !(r.wrongNoteSolve?.total) && !Object.keys(r.scores || {}).length
    && !r.homework?.process && !(r.homework?.fix?.total) && !r.conceptNote && !r.blankNote && !r.understanding && !r.comment;
  if (onlyHw && empty && (!onlyDates || onlyDates.has(d.data().date))) out.push(d);
});
out.forEach(d => console.log(apply ? '삭제' : '대상', d.id, d.data().studentName, 'hw=', d.data().record?.homework?.status));
if (apply) for (const d of out) await deleteDoc(d.ref);
console.log(`${apply ? '삭제' : '대상'} ${out.length}건`);
process.exit(0);
