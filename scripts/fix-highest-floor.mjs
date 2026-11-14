// 과대평가된 highestFloor를 currentFloor로 정리 (랭킹 = 표시 층수 일치)
// NEW 로직 버그로 폭증했던 최고기록을 현재 층수로 재설정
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
  console.log('========= 🔧 highestFloor 정리 (= currentFloor) =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));

  let fixed = 0;
  const details = [];
  for (const st of all) {
    const cf = Number(st.tower?.currentFloor) || 0;
    const hf = Number(st.tower?.highestFloor) || 0;
    // highestFloor가 currentFloor보다 크면 정리 (과대평가 제거)
    if (hf - cf > 0.05) {
      const newTower = { ...(st.tower || {}), highestFloor: cf };
      await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
        ...st, tower: newTower, updatedAt: new Date().toISOString(),
      });
      fixed++;
      details.push({ name: st.name, before: hf, after: cf });
    }
  }

  console.log('--- 정리된 학생 ---');
  details.sort((a, b) => b.before - a.before).forEach(d => {
    console.log(`   ${d.name}: highestFloor ${d.before} → ${d.after}`);
  });

  console.log(`\n✨ 완료 — ${fixed}명 정리`);
  console.log(`   → 이제 랭킹(highestFloor)과 학생 표시 층수(currentFloor)가 일치합니다`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
