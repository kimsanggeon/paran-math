// 🏰 highestFloor 과대 잔재 정리 (baselineAdjustment 분리 전 계산 요동으로 부푼 값)
//  정당 highestFloor 상한 = currentFloor + 사용한 보상 floorCost 합 + 방어하락 여유(25)
//  초과하면 상한으로 정리 (currentFloor 밑으로는 절대 안 내림)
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
const DEFENSE_HEADROOM = 25; // 방어 실패로 하락 가능한 여유

const main = async () => {
  console.log(`========= 🏰 highestFloor 과대 잔재 정리 ${DRY?'(DRY RUN)':'(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));

  let fixed = 0;
  const details = [];
  for (const st of all) {
    const t = st.tower || {};
    const cf = Number(t.currentFloor) || 0;
    const hf = Number(t.highestFloor) || 0;
    const usedCost = (t.rewards || []).filter(r => r.status === 'used').reduce((s, r) => s + (Number(r.floorCost) || 0), 0);
    // 정당한 최고 기록 상한 = 현재층 + 사용한 보상만큼(보상 쓰기 전 높았음) + 방어하락 여유
    const legitHigh = cf + usedCost + DEFENSE_HEADROOM;
    if (hf <= legitHigh + 0.5) continue; // 정상

    // 정리값 = max(currentFloor + usedCost, currentFloor). 보상 쓴 만큼은 정당하게 인정
    const newHigh = Math.max(cf, Math.round((cf + usedCost) * 2) / 2);
    details.push({ name: st.name, docId: st.docId, before: hf, after: newHigh, cf, usedCost, legitHigh });
    if (!DRY) {
      await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
        ...st, tower: { ...t, highestFloor: newHigh }, updatedAt: new Date().toISOString(),
      });
      fixed++;
    }
  }

  console.log('--- 과대 highestFloor ---');
  if (details.length === 0) console.log('   ✅ 없음');
  else details.sort((a,b)=>b.before-a.before).forEach(d => {
    console.log(`   ${d.name}: highestFloor ${d.before} → ${d.after} (현재층 ${d.cf}, 사용보상 ${d.usedCost}, 정당상한 ${d.legitHigh})`);
  });
  console.log(`\n✨ ${DRY?'점검':'정리'} 완료 — ${details.length}건${DRY?'':`, ${fixed}건 수정`}`);
  process.exit(0);
};
main().catch(e=>{console.error(e);process.exit(1);});
