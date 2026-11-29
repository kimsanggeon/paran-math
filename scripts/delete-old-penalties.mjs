// 🗑️ 7/20 이전 옛 벌칙 완전 삭제 (원장 요청)
//   대상: tower.pendingPenalties 중 sessionDate < PENALTY_START_DATE 인 모든 항목
//   (status 무관 — pending/given/completed 전부. 화면에서 숨기던 것을 데이터에서 제거)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc } from 'firebase/firestore';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const DRY = process.argv.includes('--dry');
const PENALTY_START_DATE = '2026-07-20';

const main = async () => {
  console.log(`========= 🗑️ ${PENALTY_START_DATE} 이전 벌칙 완전 삭제 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));

  const targets = [];
  const byStatus = {};
  const byMonth = {};

  students.forEach(st => {
    const list = st.tower?.pendingPenalties || [];
    if (list.length === 0) return;
    const keep = list.filter(p => (p.sessionDate || '') >= PENALTY_START_DATE);
    const drop = list.filter(p => (p.sessionDate || '') < PENALTY_START_DATE);
    if (drop.length === 0) return;
    drop.forEach(p => {
      const s = p.status || '(없음)';
      byStatus[s] = (byStatus[s] || 0) + 1;
      const m = (p.sessionDate || '').slice(0, 7) || '날짜없음';
      byMonth[m] = (byMonth[m] || 0) + 1;
    });
    targets.push({ docId: st.docId, name: st.name, student: st, keep, dropCount: drop.length, dropDates: drop.map(p => `${p.type === 'remedial' ? '보충' : '30문제'}/${p.sessionDate}/${p.status || '-'}`) });
  });

  console.log(`삭제 대상 학생: ${targets.length}명 · 총 벌칙: ${Object.values(byStatus).reduce((a, b) => a + b, 0)}건`);
  console.log(`  상태별: ${JSON.stringify(byStatus)}`);
  console.log(`  월별:   ${JSON.stringify(byMonth)}\n`);
  targets.forEach(t => console.log(`  ${t.name.padEnd(7)} 삭제 ${String(t.dropCount).padStart(2)}건 · 유지 ${t.keep.length}건  [${t.dropDates.join(', ')}]`));

  if (DRY) { console.log('\n(DRY RUN — 저장 안 함)'); process.exit(0); }
  if (targets.length === 0) { console.log('\n변경 없음'); process.exit(0); }

  let saved = 0;
  for (const t of targets) {
    const { docId, ...data } = t.student;
    const newTower = { ...(t.student.tower || {}), pendingPenalties: t.keep };
    Object.keys(newTower).forEach(k => { if (newTower[k] === undefined) delete newTower[k]; });
    await setDoc(doc(db, 'academies', 'default', 'students', docId), { ...data, tower: newTower, updatedAt: new Date().toISOString() });
    saved++;
  }
  console.log(`\n✨ 삭제 완료 — ${saved}명 저장`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
