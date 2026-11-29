// 🔧 마일스톤 보상 데이터 정리 (highestFloor 기준 재동기화)
//  1. 미도달 마일스톤 claimed 제거 (나중에 도달하면 정당하게 보상받도록)
//  2. 미도달 pendingMilestonePicks 제거 (잘못된 선택 모달 방지)
//  3. 도달 60층 이하 보상 누락 → 자동 부여
//  4. 도달 70+ 보상 누락 → pendingPicks 추가 (재선택 유도), claimed에서 제거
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
const ALL_MS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const main = async () => {
  console.log('========= 🔧 마일스톤 보상 재동기화 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));

  let fixed = 0;
  const details = [];

  for (const st of all) {
    const t = st.tower || {};
    const hf = Number(t.highestFloor) || 0;
    const claimed = [...(t.claimedMilestones || [])];
    const picks = [...(t.pendingMilestonePicks || [])];
    const rewards = [...(t.rewards || [])];
    const rewardMs = new Set(rewards.map(r => r.earnedFromMilestone));

    const newClaimed = [];
    const newPicks = [];
    const newRewards = [...rewards];
    const actions = [];

    ALL_MS.forEach(m => {
      const reached = hf >= m - 0.05;
      const hasReward = rewardMs.has(m);

      if (!reached) {
        // 미도달 → claimed·picks에서 제거 (아무것도 안 남김)
        if (claimed.includes(m)) actions.push(`${m}층 claimed 제거(미도달)`);
        if (picks.includes(m)) actions.push(`${m}층 pick 제거(미도달)`);
        return;
      }

      // 도달한 경우
      if (m <= 60) {
        if (hasReward) {
          if (!newClaimed.includes(m)) newClaimed.push(m);
        } else {
          // 보상 누락 → 자동 부여
          const cfg = MILESTONE_REWARDS[m];
          newRewards.push({
            id: `r-${m}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            earnedFromMilestone: m, type: cfg.type, typeName: cfg.name, icon: cfg.icon,
            floorCost: cfg.cost, earnedAt: new Date().toISOString(), status: 'available',
          });
          newClaimed.push(m);
          actions.push(`${m}층 보상 자동 부여(${cfg.name})`);
        }
      } else {
        // 70+ 도달
        if (hasReward) {
          // 이미 선택해서 rewards 있음 → claimed 유지
          if (!newClaimed.includes(m)) newClaimed.push(m);
        } else {
          // 보상 없음 → pendingPicks에 추가(재선택), claimed엔 안 넣음
          if (!newPicks.includes(m)) newPicks.push(m);
          actions.push(`${m}층 선택권 추가(pendingPicks)`);
        }
      }
    });

    // 변경 감지
    const claimedChanged = JSON.stringify([...claimed].sort()) !== JSON.stringify([...newClaimed].sort());
    const picksChanged = JSON.stringify([...picks].sort()) !== JSON.stringify([...newPicks].sort());
    const rewardsChanged = newRewards.length !== rewards.length;

    if (!claimedChanged && !picksChanged && !rewardsChanged) continue;

    const newTower = {
      ...t,
      claimedMilestones: newClaimed,
      pendingMilestonePicks: newPicks,
      rewards: newRewards,
    };
    await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
      ...st, tower: newTower, updatedAt: new Date().toISOString(),
    });
    fixed++;
    details.push({ name: st.name, hf, actions });
  }

  console.log('--- 정리된 학생 ---');
  details.forEach(d => {
    console.log(`\n[${d.name}] highestFloor=${d.hf}`);
    d.actions.forEach(a => console.log(`   • ${a}`));
  });

  console.log(`\n✨ 완료 — ${fixed}명 정리`);
  console.log(`   → 도달한 마일스톤만 보상 보유, 미도달은 정리됨`);
  console.log(`   → 나중에 다시 도달하면 정당하게 보상받음`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
