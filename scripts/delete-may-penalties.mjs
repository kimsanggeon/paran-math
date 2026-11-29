// 5월까지의 벌칙 30문제 페널티 전체 삭제
// 대상: student.tower.pendingPenalties 중 type='30problems' AND sessionDate <= '2026-05-31'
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

const CUTOFF = '2026-05-31'; // 이 날짜 이전(포함) 삭제

const main = async () => {
  console.log(`========= 🗑️ 벌칙 30문제 페널티 삭제 (${CUTOFF} 이전) =========\n`);

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  let processed = 0, deletedTotal = 0, affectedStudents = 0;
  const details = [];

  for (const st of allStudents) {
    const penalties = st.tower?.pendingPenalties || [];
    if (penalties.length === 0) continue;

    const toDelete = penalties.filter(p =>
      p.type === '30problems' && p.sessionDate && p.sessionDate <= CUTOFF
    );
    if (toDelete.length === 0) continue;

    const kept = penalties.filter(p =>
      !(p.type === '30problems' && p.sessionDate && p.sessionDate <= CUTOFF)
    );

    const newTower = { ...(st.tower || {}), pendingPenalties: kept };
    await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
      ...st, tower: newTower, updatedAt: new Date().toISOString(),
    });

    processed++;
    affectedStudents++;
    deletedTotal += toDelete.length;
    details.push({
      name: st.name,
      deleted: toDelete.length,
      dates: toDelete.map(p => p.sessionDate),
      kept: kept.filter(p => p.type === '30problems').length,
    });
  }

  console.log('--- 삭제 학생 목록 ---');
  if (details.length === 0) {
    console.log('   (해당 없음)');
  } else {
    details.forEach(d => {
      console.log(`  ✅ ${d.name}: ${d.deleted}건 삭제 [${d.dates.join(', ')}] (남은 30문제 페널티: ${d.kept}건)`);
    });
  }

  console.log(`\n✨ 완료`);
  console.log(`   영향 학생: ${affectedStudents}명`);
  console.log(`   총 삭제된 벌칙 30문제: ${deletedTotal}건`);
  console.log(`   → 해당 학생·학부모 페이지에서 즉시 사라집니다`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
