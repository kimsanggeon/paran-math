// 📋 과제·학습 내용 복제 정리 (2026-10-18)
//   ① 같은 연동 id(lcId)가 여러 회차에 들어간 경우 → 처음 만들어진 회차(과제 id 가 가장 작은 곳)에만 남기고 나머지에서 뺀다.
//      수업체크 기록에서도 그 날짜가 아닌 기록에서 뺀다.
//   ② 같은 회차 안에 내용이 같은 항목이 둘(웹앱 'm…' + 수업체크 'c…') → 'c…' 쪽을 빼고 양쪽에 지움 표시(되살아나지 않게)
//   실행: node scripts/fix-dup-assignments.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc, query, where } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const now = Date.now();
const norm = (a) => [a.textbook === '기타' ? (a.customTextbook || '') : (a.textbook || ''), a.grade || '', a.semester || '', String(a.pages || '').replace(/^p\.?/i, ''), a.detailUnit || ''].map((x) => String(x).trim()).join('|');
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(rref); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const notes = []; let changed = false;
  const homeOf = {}; // lcId → { date, idx } 처음 만들어진 회차
  (rep.sessions || []).forEach((sess, si) => { if (!sess?.date || sess.date < '2026-10-01') return;
    [...(sess.assignments || []), ...(sess.lessonContents || [])].forEach((a) => { if (!a?.lcId) return; const key = Number(a.id) || Number(a.lcAt) || 9e15; const cur = homeOf[a.lcId]; if (!cur || key < cur.key) homeOf[a.lcId] = { date: sess.date, key }; });
  });
  const tombs = {}; // date → { lcId: ts } 수업체크 기록에 넣을 지움 표시
  rep.sessions = (rep.sessions || []).map((sess) => {
    if (!sess?.date || sess.date < '2026-10-01') return sess;
    let out = sess; const del = { ...(sess.lcDeleted || {}) };
    const strip = (list, label) => {
      let arr = (list || []).filter((a) => { if (!a?.lcId) return true; const h = homeOf[a.lcId]; if (h && h.date !== sess.date) { notes.push(`${sess.sessionNumber}회차 ${sess.date} ${label} '${norm(a)}' ← ${h.date} 회차 것 제거`); del[a.lcId] = now; (tombs[sess.date] = tombs[sess.date] || {})[a.lcId] = now; return false; } return true; });
      const seen = {}; arr = arr.filter((a) => { if (!a || !(a.textbook || a.customTextbook || a.pages)) return true; const k = norm(a); if (!seen[k]) { seen[k] = a; return true; }
        const keep = seen[k]; const drop = String(a.lcId || '').startsWith('c') || !String(keep.lcId || '').startsWith('c') ? a : keep; // 'c…' 를 버린다
        if (drop === keep) { seen[k] = a; }
        notes.push(`${sess.sessionNumber}회차 ${sess.date} ${label} '${k}' 내용 중복 → ${drop.lcId || '-'} 제거`); if (drop.lcId) { del[drop.lcId] = now; (tombs[sess.date] = tombs[sess.date] || {})[drop.lcId] = now; }
        return drop !== a; });
      return arr;
    };
    const a2 = strip(sess.assignments, '과제'); const l2 = strip(sess.lessonContents, '학습내용');
    if (a2.length !== (sess.assignments || []).length || l2.length !== (sess.lessonContents || []).length) { out = { ...sess, assignments: a2, lessonContents: l2, lcDeleted: del }; changed = true; }
    return out;
  });
  if (!notes.length) continue;
  console.log(`== ${s.name}`); notes.forEach((n) => console.log('  ' + n));
  if (APPLY) {
    const value = JSON.stringify(rep); const nowIso = new Date().toISOString();
    await setDoc(rref, { ...rs.data(), value, updatedAt: nowIso }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: nowIso });
    const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('studentId', '==', d.id)));
    for (const c of lc.docs) { const v = c.data(); const t = tombs[v.date]; if (!t) continue; const r = v.record || {};
      const H = (r.homeworks || []).filter((x) => !t[x?.id]); const L = (r.lessons || []).filter((x) => !t[x?.id]);
      await updateDoc(c.ref, { 'record.homeworks': H, 'record.lessons': L, 'record.contentDeleted': { ...(r.contentDeleted || {}), ...t } }); console.log(`   수업체크 ${v.date}: 숙제 ${(r.homeworks || []).length}→${H.length} · 수업 ${(r.lessons || []).length}→${L.length}`); }
  }
}
console.log(APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
