// 🧪 다른 날짜 기록에서 복사된 시험 점수(유령) 정리 (2026-10-19)
//   기준: 수업체크에서 직접 적은 점수(fromReport 아님)인데
//     ① 응시일(date)이 적혀 있고 기록 날짜와 다르면서 그 응시일 기록에 같은 시험이 있거나
//     ② 응시일이 비어 있어도 더 이른 날짜 기록에 범위·문항·정답·결과가 똑같은 같은 종류의 시험이 있으면 → 복사본
//   보고서: 그 복사본으로 생긴 수업체크 연동 시험([lc 날짜|k], 채점판 미채점)도 함께 제거
//   실행: node scripts/fix-score-ghosts.mjs          (미리보기)
//         node scripts/fix-score-ghosts.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const byStudent = {};
lc.forEach((d) => { const v = d.data(); if (v.date >= '2026-10-01') (byStudent[v.studentName] = byStudent[v.studentName] || []).push({ ref: d.ref, ...v }); });
const sig = (e) => JSON.stringify({ scope: e.scope || '', parts: e.parts, result: e.result || '', difficulty: e.difficulty || '' }, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
let total = 0;
for (const [name, rows] of Object.entries(byStudent)) {
  rows.sort((a, b) => a.date.localeCompare(b.date));
  const notes = []; const patches = []; const ghostKeys = []; // {date,k}
  rows.forEach((row) => {
    const sc = row.record?.scores || {}; const next = { ...sc }; let touched = false;
    Object.entries(sc).forEach(([k, e]) => {
      if (!e || e.fromReport || k === 'retest') return;
      const earlier = rows.filter((o) => o.date < row.date && o.record?.scores?.[k] && !o.record.scores[k].fromReport);
      const dateMatch = e.date && e.date !== row.date ? earlier.find((o) => o.date === e.date) : null;
      const same = earlier.find((o) => sig(o.record.scores[k]) === sig(e));
      const src = dateMatch && sig(dateMatch.record.scores[k]) === sig(e) ? dateMatch : (dateMatch || same);
      if (!src) return;
      notes.push(`${row.date} ${k} (${e.scope || '범위 없음'} ${e.parts?.main?.correct}/${e.parts?.main?.total} ${e.result || ''}) ← ${src.date} 기록의 복사본 → 제거`);
      delete next[k]; touched = true; ghostKeys.push({ date: row.date, k });
    });
    if (touched) patches.push({ ref: row.ref, scores: next, ss: Object.fromEntries(Object.entries(row.summary?.scoreSummary || {}).filter(([k]) => k in next)) });
  });
  // 보고서의 연동 시험 제거
  let rep = null, rs = null, rref = null, repChanged = false;
  if (ghostKeys.length) {
    rref = doc(db, 'storage', `paran__report__${name}`); rs = await getDoc(rref);
    if (rs.exists()) { try { rep = JSON.parse(rs.data().value); } catch { rep = null; } }
    if (rep) {
      ghostKeys.forEach(({ date, k }) => {
        (rep.sessions || []).forEach((s) => {
          if (!Array.isArray(s.tests)) return;
          const before = s.tests.length;
          s.tests = s.tests.filter((t) => !(t?.fromLessonCheck && t.lcKey === `${date}|${k}` && !(t.testAnswers || []).some((a) => a === true || a === false)));
          if (s.tests.length !== before) { notes.push(`보고서 ${s.sessionNumber}회차 ${s.date}: 연동 시험 ${date}|${k} 제거`); repChanged = true; }
        });
      });
    }
  }
  if (!notes.length) continue;
  total += notes.length; console.log(`== ${name}`); notes.forEach((n) => console.log('  ' + n));
  if (APPLY) {
    for (const p of patches) await updateDoc(p.ref, { 'record.scores': p.scores, 'summary.scoreSummary': p.ss });
    if (repChanged) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(rref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${name}`), { key: `report:${name}`, value, updatedAt: now }); }
  }
}
console.log(`정리 ${total}건`, APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
