// 같은 회차 안에 내용이 같은 과제가 둘이고, 그중 하나의 연동 id 가 '다른 회차'에도 있으면 그 복사본만 뺀다 (원본 유지). 2026-10-19
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const norm = (a) => [a.textbook === '기타' ? (a.customTextbook || '') : (a.textbook || ''), a.grade || '', a.semester || '', String(a.pages || '').replace(/^p\.?/i, ''), a.detailUnit || ''].map((x) => String(x).trim()).join('|');
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let total = 0;
for (const d of st.docs) { const s = d.data(); if (s.status && s.status !== 'active') continue;
  const ref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(ref); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const ss = rep.sessions || []; const notes = []; let changed = false;
  const idsOf = (x) => [...(x?.assignments || []), ...(x?.lessonContents || [])].map((c) => c?.lcId).filter(Boolean);
  rep.sessions = ss.map((sess, i) => {
    if (!sess?.date || sess.date < '2026-10-01') return sess;
    const other = new Set(ss.flatMap((x, k) => (k === i ? [] : idsOf(x))));
    const del = { ...(sess.lcDeleted || {}) };
    const clean = (list, label) => {
      const groups = {}; (list || []).forEach((a, idx) => { if (a && (a.textbook || a.customTextbook || a.pages)) (groups[norm(a)] = groups[norm(a)] || []).push(idx); });
      const dropIdx = new Set();
      Object.entries(groups).forEach(([k, idxs]) => { if (idxs.length < 2) return; const copies = idxs.filter((idx) => list[idx].lcId && other.has(list[idx].lcId)); if (copies.length && copies.length < idxs.length) copies.forEach((idx) => { dropIdx.add(idx); del[list[idx].lcId] = Date.now(); notes.push(`${sess.sessionNumber}회차 ${sess.date} ${label} '${k}' 복사본(${list[idx].lcId}) 제거`); }); });
      return dropIdx.size ? list.filter((_, idx) => !dropIdx.has(idx)) : list;
    };
    const a2 = clean(sess.assignments, '과제'), l2 = clean(sess.lessonContents, '학습내용');
    if (a2 !== sess.assignments || l2 !== sess.lessonContents) { changed = true; return { ...sess, assignments: a2, lessonContents: l2, lcDeleted: del }; }
    return sess;
  });
  if (!notes.length) continue; total += notes.length; console.log(`== ${s.name}`); notes.forEach((n) => console.log('  ' + n));
  if (APPLY && changed) { const value = JSON.stringify(rep); const now = new Date().toISOString(); await setDoc(ref, { ...rs.data(), value, updatedAt: now }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: now }); }
}
console.log(`${total}건`, APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
