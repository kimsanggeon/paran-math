// 6월 마지막 주(2026-06-24~) 이전 모든 페널티 삭제
// - 대상: 5월 잔여 + 6월 초~중순 페널티 (30problems + remedial 모두)
// - 유지: 6월 마지막 주(6/24~) + 7월 이후 페널티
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

const CUTOFF = '2026-06-24'; // 이 날짜 이전은 삭제, 이 날짜 이후(포함)만 유지

const main = async () => {
  console.log(`========= 🗑️ 페널티 정리 (${CUTOFF} 이전 전체 삭제) =========\n`);

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  let affected = 0, deletedTotal = 0;
  const details = [];

  for (const st of allStudents) {
    const penalties = st.tower?.pendingPenalties || [];
    if (penalties.length === 0) continue;

    const toDelete = penalties.filter(p => p.sessionDate && p.sessionDate < CUTOFF);
    if (toDelete.length === 0) continue;

    const kept = penalties.filter(p => !(p.sessionDate && p.sessionDate < CUTOFF));

    const newTower = { ...(st.tower || {}), pendingPenalties: kept };
    await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
      ...st, tower: newTower, updatedAt: new Date().toISOString(),
    });

    affected++;
    deletedTotal += toDelete.length;
    details.push({
      name: st.name,
      deleted: toDelete.length,
      deletedItems: toDelete.map(p => `${p.sessionDate}(${p.type === 'remedial' ? '보충' : '30문제'})`),
      keptCount: kept.length,
      keptItems: kept.map(p => `${p.sessionDate}(${p.type === 'remedial' ? '보충' : '30문제'})`),
    });
  }

  console.log('--- 학생별 처리 결과 ---');
  if (details.length === 0) {
    console.log('   (해당 없음)');
  } else {
    details.forEach(d => {
      console.log(`\n  ✅ ${d.name}`);
      console.log(`     삭제(${d.deleted}건): [${d.deletedItems.join(', ')}]`);
      console.log(`     유지(${d.keptCount}건): [${d.keptItems.join(', ') || '(없음)'}]`);
    });
  }

  console.log(`\n✨ 완료`);
  console.log(`   영향 학생: ${affected}명`);
  console.log(`   총 삭제된 페널티: ${deletedTotal}건`);
  console.log(`   → 해당 학생·학부모 페이지에서 즉시 사라집니다`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
