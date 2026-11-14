// 🧹 후처리: 새 highestFloor보다 높은 pendingMilestonePicks 정리
// (revert-tower-floors.mjs 이후 실행)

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

const main = async () => {
  console.log('========= 🧹 도달 불가 pendingMilestonePicks 정리 =========\n');

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  let cleaned = 0;
  for (const st of allStudents) {
    const picks = st.tower?.pendingMilestonePicks || [];
    const high = Number(st.tower?.highestFloor) || 0;
    const reachable = picks.filter(m => m <= high);
    if (reachable.length !== picks.length) {
      const newTower = { ...(st.tower || {}), pendingMilestonePicks: reachable };
      await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
        ...st, tower: newTower, updatedAt: new Date().toISOString(),
      });
      cleaned++;
      console.log(`✅ ${st.name}: pendingPicks ${picks.join(',')} → ${reachable.join(',') || '(없음)'} (highestFloor=${high})`);
    }
  }
  console.log(`\n✨ 완료 — ${cleaned}명 정리됨 (전체 ${allStudents.length}명 중)`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
