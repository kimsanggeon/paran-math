// 📋 보고서 회차의 과제·학습 내용 중복(같은 내용이 두 번) 전수 조사 — 2026-10-18
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const norm = (a) => [a.textbook === '기타' ? (a.customTextbook || '') : (a.textbook || ''), a.grade || '', a.semester || '', String(a.pages || '').replace(/^p\.?/i, '')].map(x => String(x).trim()).join('|');
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let total = 0; const byKind = {};
for (const d of st.docs) { const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  (rep.sessions || []).forEach(sess => {
    if (!sess?.date || sess.date < '2026-10-01') return;
    const seen = {}; (sess.assignments || []).forEach(a => { if (!a || !(a.textbook || a.customTextbook || a.pages)) return; (seen[norm(a)] = seen[norm(a)] || []).push(a); });
    Object.entries(seen).filter(([, v]) => v.length > 1).forEach(([k, v]) => { total++; const kind = v.map(a => (a.lcId || '-').slice(0, 1)).join('+'); byKind[kind] = (byKind[kind] || 0) + 1; console.log(`${s.name} ${sess.sessionNumber}회차 ${sess.date} · ${k} ×${v.length} ids=${v.map(a => `${a.lcId || '-'}@${a.lcAt || '-'}/${a.completed}`).join(', ')}`); });
    const seenL = {}; (sess.lessonContents || []).forEach(c => { if (!c || !(c.textbook || c.customTextbook || c.pages)) return; const k = norm(c) + '|' + (c.detailUnit || ''); (seenL[k] = seenL[k] || []).push(c); });
    Object.entries(seenL).filter(([, v]) => v.length > 1).forEach(([k, v]) => { total++; console.log(`${s.name} ${sess.sessionNumber}회차 ${sess.date} · [학습내용] ${k} ×${v.length} ids=${v.map(c => c.lcId || '-').join(', ')}`); });
  });
}
console.log('중복 묶음', total, JSON.stringify(byKind));
process.exit(0);
