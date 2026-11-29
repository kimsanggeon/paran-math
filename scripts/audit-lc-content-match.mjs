// 📖📋 보고서 회차 ↔ 수업체크 기록 — 수업 내용·과제가 항목 단위로 일치하는지 전수 대조 (2026-10-19)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
const rec = {}; lc.forEach((d) => { const v = d.data(); if (v.date >= '2026-10-01' && v.record?.attendance?.status) rec[`${v.studentId}|${v.date}`] = v; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const txtA = (a) => `${a.textbook === '기타' ? a.customTextbook : a.textbook} ${a.grade || ''} ${a.semester || ''} ${a.pages || ''}`.replace(/\s+/g, ' ').trim();
const txtH = (h) => `${h.textbook === '기타' ? h.custom : h.textbook} ${h.grade || ''} ${h.semester || ''} ${h.text || ''}`.replace(/\s+/g, ' ').trim();
const txtL = (c) => `${c.textbook === '기타' ? c.customTextbook : c.textbook} ${c.grade || ''} ${c.semester || ''} ${c.detailUnit || c.mainUnit || ''} ${c.pages || ''}`.replace(/\s+/g, ' ').trim();
const txtLr = (x) => `${x.textbook === '기타' ? x.custom : x.textbook} ${x.grade || ''} ${x.semester || ''} ${x.unit || ''} ${x.pages || ''}`.replace(/\s+/g, ' ').trim();
const stats = { sessions: 0, ok: 0, onlyReport: 0, onlyCheck: 0, noRecord: 0, noSession: 0 };
const lines = [];
for (const d of st.docs) {
  const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  let rep; try { rep = JSON.parse(rs.data().value); } catch { continue; }
  const sessDates = new Set();
  (rep.sessions || []).forEach((sess) => {
    if (!sess?.date || sess.date < '2026-10-01') return; sessDates.add(sess.date); stats.sessions++;
    const r = rec[`${d.id}|${sess.date}`];
    const asg = (sess.assignments || []).filter((a) => a && (a.textbook || a.customTextbook || a.pages));
    const les = (sess.lessonContents || []).filter((c) => c && (c.textbook || c.customTextbook || c.pages || c.detailUnit));
    if (!r) { if (asg.length || les.length) { stats.noRecord++; lines.push(`· ${s.name} ${sess.sessionNumber}회차 ${sess.date}: 수업체크 기록 없음 (보고서 과제 ${asg.length}·수업 ${les.length})`); } return; }
    const hw = r.record.homeworks || [], ls = r.record.lessons || [];
    const hwIds = new Set(hw.map((h) => h.id)), lsIds = new Set(ls.map((x) => x.id)), aIds = new Set(asg.map((a) => a.lcId)), lIds = new Set(les.map((c) => c.lcId));
    let bad = false;
    asg.forEach((a) => { if (!a.lcId || !hwIds.has(a.lcId)) { bad = true; stats.onlyReport++; lines.push(`✖ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 과제 보고서에만: ${txtA(a)} (${a.lcId || 'id없음'})`); } });
    hw.forEach((h) => { if (!aIds.has(h.id)) { bad = true; stats.onlyCheck++; lines.push(`✖ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 숙제 수업체크에만: ${txtH(h)} (${h.id})`); } });
    les.forEach((c) => { if (!c.lcId || !lsIds.has(c.lcId)) { bad = true; stats.onlyReport++; lines.push(`✖ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 수업내용 보고서에만: ${txtL(c)} (${c.lcId || 'id없음'})`); } });
    ls.forEach((x) => { if (!lIds.has(x.id)) { bad = true; stats.onlyCheck++; lines.push(`✖ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 수업내용 수업체크에만: ${txtLr(x)} (${x.id})`); } });
    // 내용 비교 (같은 id 인데 글이 다른 경우)
    asg.forEach((a) => { const h = hw.find((x) => x.id === a.lcId); if (h && txtA(a) !== txtH(h)) { lines.push(`≠ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 과제 내용 다름: 보고서 '${txtA(a)}' / 수업체크 '${txtH(h)}'`); } });
    les.forEach((c) => { const x = ls.find((y) => y.id === c.lcId); if (x && txtL(c) !== txtLr(x)) { lines.push(`≠ ${s.name} ${sess.sessionNumber}회차 ${sess.date} 수업내용 다름: 보고서 '${txtL(c)}' / 수업체크 '${txtLr(x)}'`); } });
    if (!bad) stats.ok++;
  });
  Object.keys(rec).filter((k) => k.startsWith(`${d.id}|`)).forEach((k) => { const dt = k.split('|')[1]; if (!sessDates.has(dt)) { const r = rec[k]; const n = (r.record.homeworks || []).length + (r.record.lessons || []).length; if (n) { stats.noSession++; lines.push(`· ${s.name} ${dt}: 보고서 회차 없음 (수업체크 숙제 ${(r.record.homeworks || []).length}·수업 ${(r.record.lessons || []).length})`); } } });
}
lines.sort().forEach((l) => console.log(l));
console.log(JSON.stringify(stats));
process.exit(0);
