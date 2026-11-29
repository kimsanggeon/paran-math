// 수업체크 과제 연동 점검 (읽기 전용): 보고서 문서에서 최근 과제가 읽히는지 확인
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math' }));
for (const name of process.argv.slice(2)) {
  for (const id of [`paran__report__${name}`, `report__${name}`]) {
    const snap = await getDoc(doc(db, 'storage', id));
    if (!snap.exists()) { console.log(id, '없음'); continue; }
    const v = snap.data().value; const data = typeof v === 'string' ? JSON.parse(v) : v;
    const ss = (data.sessions || []).map((s, i) => ({ i, n: s.sessionNumber, d: s.date, a: (s.assignments || []).filter(a => a.textbook || a.pages).map(a => `${a.textbook}|${a.pages}|${a.completed}`) })).filter(x => x.a.length);
    console.log(id, `${Math.round(String(v).length / 1024)}KB`, snap.data().updatedAt, '회차', (data.sessions || []).length, '최근 과제:', JSON.stringify(ss.slice(-2)));
  }
}
process.exit(0);
