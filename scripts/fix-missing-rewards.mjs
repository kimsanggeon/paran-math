// 🛠️ 전체 학생 마일스톤 보상 복구
// claimedMilestones에는 등록되었지만 rewards 배열이 비어있는 경우 복구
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

const MILESTONE_REWARDS = {
  10: { type: 'rest5min',         name: '휴식 5분 추가권',      icon: '☕', cost: 10 },
  20: { type: 'wrongnote-exempt', name: '오답노트 작성 면제권', icon: '📝', cost: 20 },
  30: { type: 'homework-exempt',  name: '숙제 면제권',          icon: '📚', cost: 30 },
  40: { type: 'retest-exempt',    name: '재시험 면제권',        icon: '🛡️', cost: 40 },
  50: { type: 'remedial-exempt',  name: '보충 면제권',          icon: '🎯', cost: 50 },
  60: { type: 'ct-exempt',        name: 'CT 면제권',            icon: '✅', cost: 60 },
};

const main = async () => {
  console.log('========= 🛠️ 전체 학생 마일스톤 보상 복구 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  let fixed = 0, ok = 0;
  for (const st of allStudents) {
    const tower = st.tower || {};
    const claimed = tower.claimedMilestones || [];
    const rewards = tower.rewards || [];
    const picks = tower.pendingMilestonePicks || [];

    // 1) 10~60층: claimed에 있지만 rewards/used 어디에도 없으면 복구
    const newRewards = [...rewards];
    const restoredAuto = [];
    for (const m of [10, 20, 30, 40, 50, 60]) {
      if (!claimed.includes(m)) continue;
      const hasReward = rewards.some(r => r.earnedFromMilestone === m);
      if (!hasReward) {
        const cfg = MILESTONE_REWARDS[m];
        newRewards.push({
          id: `r-${m}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          earnedFromMilestone: m,
          type: cfg.type, typeName: cfg.name, icon: cfg.icon,
          floorCost: cfg.cost,
          earnedAt: new Date().toISOString(),
          status: 'available',
        });
        restoredAuto.push(m);
      }
    }

    // 2) 70/80/90/100층: claimed에 있지만 rewards/used에 그 마일스톤의 보상이 없으면
    //    → 학생이 보상을 선택할 수 있도록 claimed에서 빼고 pendingPicks에 추가
    const newClaimed = [...claimed];
    const newPicks = [...picks];
    const restoredPicks = [];
    for (const m of [70, 80, 90, 100]) {
      if (!claimed.includes(m)) continue;
      const hasReward = rewards.some(r => r.earnedFromMilestone === m);
      if (!hasReward) {
        // claimed에서 제거
        const idx = newClaimed.indexOf(m);
        if (idx >= 0) newClaimed.splice(idx, 1);
        // pendingPicks에 추가
        if (!newPicks.includes(m)) newPicks.push(m);
        restoredPicks.push(m);
      }
    }

    if (restoredAuto.length === 0 && restoredPicks.length === 0) {
      ok++;
      continue;
    }

    const newTower = {
      ...tower,
      rewards: newRewards,
      claimedMilestones: newClaimed,
      pendingMilestonePicks: newPicks,
      lastUpdated: new Date().toISOString(),
    };
    await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
      ...st, tower: newTower, updatedAt: new Date().toISOString(),
    });
    fixed++;
    console.log(`✅ ${st.name} (currentFloor=${tower.currentFloor}, highestFloor=${tower.highestFloor})`);
    if (restoredAuto.length > 0) console.log(`     자동 보상 복구: ${restoredAuto.join(', ')}층`);
    if (restoredPicks.length > 0) console.log(`     선택권 복구 (pendingPicks): ${restoredPicks.join(', ')}층`);
  }

  console.log(`\n✨ 완료`);
  console.log(`   정상: ${ok}명`);
  console.log(`   복구: ${fixed}명`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
