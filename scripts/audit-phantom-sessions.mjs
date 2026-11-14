// 🕵️ 수업체크 기록에서 자동 생성된 회차 중 '유령' 찾기 — 그 회차의 연동 항목이 전부 다른 회차에도 있고, 반 수업 요일도 아닌 날 (2026-10-19)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const DAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const cs = await getDocs(collection(db, 'academies', 'default', 'classes')); const classOf = {}; cs.forEach((d) => { const c = d.data(); (c.studentIds || []).forEach((id) => { classOf[String(id)] = c; }); });
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks')); const recs = {}; lc.forEach((d) => { const v = d.data(); recs[`${v.studentId}|${v.date}`] = { id: d.id, ...v }; });
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const out = [];
for (const d of st.docs) { const s = d.data(); if (s.status && s.status !== 'active') continue;
  const rs = await getDoc(doc(db, 'storage', `paran__report__${s.name}`)); if (!rs.exists()) continue;
  const rep = JSON.parse(rs.data().value); const ss = rep.sessions || [];
  ss.forEach((sess, i) => {
    if (!sess?.fromLessonCheck || !sess.date || sess.date < '2026-10-01') return;
    const ids = [...(sess.assignments || []), ...(sess.lessonContents || [])].map((x) => x?.lcId).filter(Boolean);
    const elsewhere = ids.filter((id) => ss.some((o, j) => j !== i && [...(o.assignments || []), ...(o.lessonContents || [])].some((x) => x?.lcId === id)));
    const cls = classOf[d.id]; const classDay = cls?.days?.length ? cls.days.includes(DAY[new Date(sess.date + 'T00:00:00').getDay()]) : null;
    const r = recs[`${d.id}|${sess.date}`];
    const phantom = ids.length > 0 && elsewhere.length === ids.length;
    if (phantom || classDay === false) out.push({ name: s.name, num: sess.sessionNumber, date: sess.date, ids: ids.length, elsewhere: elsewhere.length, classDay, rec: r ? `att=${r.record?.attendance?.status} hw=${(r.record?.homeworks || []).length} les=${(r.record?.lessons || []).length}` : '없음', phantom });
  });
}
out.forEach((o) => console.log(`${o.phantom ? '👻' : '📅'} ${o.name} ${o.num}회차 ${o.date} · 연동항목 ${o.ids} (다른 회차에도 ${o.elsewhere}) · 수업요일 ${o.classDay} · 기록 ${o.rec}`));
console.log('count', out.length);
process.exit(0);
