// 🔀 날짜가 섞인 연동 항목 정리 (2026-10-19)
//   각 연동 id(lcId)의 '원래 날짜' = 그 항목이 가장 먼저 만들어진 회차(과제 id/lcAt 가 가장 작은 곳).
//   · 보고서: 원래 날짜가 아닌 회차에 들어간 항목 제거 (+ lcDeleted 표시)
//   · 수업체크 기록: 원래 날짜가 아닌 기록에 들어간 항목 제거 (+ contentDeleted 표시)
//   · 같은 회차 안 내용 중복은 먼저 생긴 것만 남긴다
//   실행: node scripts/fix-cross-date-items.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc, query, where } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const now = Date.now();
const normA = (a) => [a.textbook === '기타' ? (a.customTextbook || '') : (a.textbook || ''), a.grade || '', a.semester || '', String(a.pages || '').replace(/^p\.?/i, ''), a.detailUnit || ''].map((x) => String(x).trim()).join('|');
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let total = 0;
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rref = doc(db, 'storage', `paran__report__${s.name}`); const rs = await getDoc(rref); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const notes = [];
  // 원래 날짜
  // 원래 날짜: 한 회차에만 있는 항목은 그 회차. 여러 회차에 있는 항목은 ① 완료 체크(checkedAt/completed)가 있는 회차가 하나면 그곳, ② 아니면 과제 id(끼워 넣은 시각)가 가장 작은 회차
  const cand = {}; // lcId → [{ date, key, touched }]
  (rep.sessions || []).forEach((sess) => { if (!sess?.date || sess.date < '2026-10-01') return;
    [...(sess.assignments || []), ...(sess.lessonContents || [])].forEach((a) => { if (!a?.lcId) return; (cand[a.lcId] = cand[a.lcId] || []).push({ date: sess.date, at: Number(a.lcAt) || 0, touched: !!(a.checkedAt || (a.completed && a.completed !== false)) }); }); });
  const home = {};
  Object.entries(cand).forEach(([id, list]) => {
    const dates = [...new Set(list.map((x) => x.date))];
    if (dates.length === 1) { home[id] = { date: dates[0] }; return; }
    const touched = [...new Set(list.filter((x) => x.touched).map((x) => x.date))];
    if (touched.length === 1) { home[id] = { date: touched[0] }; return; }
    // ② 항목이 만들어진 시각(lcAt, KST) 이전의 회차 중 가장 늦은 날짜 — 자동 생성 회차의 과제 id 는 생성 시각이 아니라 믿을 수 없다
    const at = Math.max(...list.map((x) => x.at || 0)); const atDate = at ? new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : '';
    const le = dates.filter((d0) => !atDate || d0 <= atDate).sort();
    home[id] = { date: le.length ? le[le.length - 1] : dates.sort()[0] };
  });
  // 보고서 회차는 손대지 않는다 (완료 체크 등 선생님 기록이 있는 원본). 2026-10-19
  const idsByDate = {}; (rep.sessions || []).forEach((sess) => { if (!sess?.date) return; const set = idsByDate[sess.date] || (idsByDate[sess.date] = new Set()); [...(sess.assignments || []), ...(sess.lessonContents || [])].forEach((a) => { if (a?.lcId) set.add(a.lcId); }); });
  const inOtherDate = (id, date) => Object.entries(idsByDate).some(([d0, set]) => d0 !== date && set.has(id));
  let changed = false;
  // 수업체크 기록 정리
  const lc = await getDocs(query(collection(db, 'academies', 'default', 'lessonChecks'), where('studentId', '==', d.id)));
  const recPatches = [];
  lc.forEach((c) => { const v = c.data(); if (!v.date || v.date < '2026-10-01') return; const r = v.record || {};
    const tomb = { ...(r.contentDeleted || {}) }; let touched = false;
    const strip = (list, label) => (list || []).filter((x) => { if (!x?.id) return true; const own = idsByDate[v.date]?.has(x.id); if (!own && inOtherDate(x.id, v.date)) { notes.push(`수업체크 ${v.date} ${label} '${x.custom || x.textbook} ${x.text || x.pages || ''}' (다른 날짜 회차 것) 제거`); tomb[x.id] = now; touched = true; return false; } return true; });
    const H = strip(r.homeworks, '숙제'), L = strip(r.lessons, '수업');
    if (touched) recPatches.push({ ref: c.ref, patch: { 'record.homeworks': H, 'record.lessons': L, 'record.contentDeleted': tomb } });
  });
  if (!notes.length) continue;
  total += notes.length;
  console.log(`== ${s.name}`); notes.forEach((n) => console.log('  ' + n));
  if (APPLY) {
    if (changed) { const value = JSON.stringify(rep); const nowIso = new Date().toISOString(); await setDoc(rref, { ...rs.data(), value, updatedAt: nowIso }); await setDoc(doc(db, 'storage', `report__${s.name}`), { key: `report:${s.name}`, value, updatedAt: nowIso }); }
    for (const p of recPatches) await updateDoc(p.ref, p.patch);
  }
}
console.log(`정리 ${total}건`, APPLY ? '✅ 저장했습니다' : '(미리보기 — --apply)');
process.exit(0);
