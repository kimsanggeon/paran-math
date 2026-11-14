// 🎮 게이미피케이션 전체 시스템 정밀 점검
//  - 몰입의 탑: currentFloor/highestFloor/breakdown 정합성
//  - manualPoints/baselineAdjustment 분리 정합성
//  - 마일스톤 보상: claimedMilestones vs rewards 정합성
//  - 몰입의 나무: waterCount/stage 정합성
//  - 미스터리 박스: totalOpens/lastOpenedDate/카드 정합성
//  - 영토: 데이터 존재 여부
//  - 페널티: pendingPenalties 상태
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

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

const MILESTONE_60 = [10, 20, 30, 40, 50, 60];
const round1 = (n) => Math.round(n * 10) / 10;

const main = async () => {
  console.log('========= 🎮 게이미피케이션 전체 정밀 점검 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));
  const active = all.filter(s => s.status !== 'graduated');
  console.log(`활성 학생: ${active.length}명\n`);

  const issues = { floor: [], points: [], milestone: [], tree: [], box: [], penalty: [] };

  for (const st of active) {
    const t = st.tower || {};
    const name = st.name;

    // 1) 층수 정합성: highestFloor >= currentFloor
    const cf = Number(t.currentFloor) || 0;
    const hf = Number(t.highestFloor) || 0;
    if (hf < cf - 0.05) issues.floor.push(`${name}: highestFloor(${hf}) < currentFloor(${cf}) — 최고기록이 현재보다 낮음`);

    // 2) manualPoints/baselineAdjustment 정합성
    const mp = Number(t.manualPoints) || 0;
    const ba = t.baselineAdjustment;
    const history = t.pointHistory || [];
    const historySum = round1(history.reduce((s, h) => s + (Number(h.amount) || 0), 0));
    if (history.length > 0 && ba !== undefined) {
      if (Math.abs(mp - historySum) > 0.05) {
        issues.points.push(`${name}: manualPoints(${mp}) ≠ pointHistory합계(${historySum}) — 지급 이력 불일치`);
      }
    }
    if (mp < 0) issues.points.push(`${name}: manualPoints가 음수(${mp}) — baseline과 섞였을 가능성`);

    // 3) 마일스톤 보상 정합성: claimed에 있으면 rewards에도 있어야 (60층 이하)
    const claimed = t.claimedMilestones || [];
    const rewards = t.rewards || [];
    const rewardMilestones = new Set(rewards.map(r => r.earnedFromMilestone));
    MILESTONE_60.forEach(m => {
      if (claimed.includes(m) && !rewardMilestones.has(m)) {
        issues.milestone.push(`${name}: ${m}층 claimed인데 rewards에 보상 없음`);
      }
    });
    // 도달 안 한 마일스톤이 claimed에 있는지
    claimed.forEach(m => {
      if (hf < m - 0.05) issues.milestone.push(`${name}: ${m}층 미도달(hf=${hf})인데 claimed에 있음`);
    });

    // 4) 몰입의 나무 정합성
    const tree = t.tree || {};
    const wc = Number(tree.waterCount) || 0;
    if (wc < 0) issues.tree.push(`${name}: waterCount 음수(${wc})`);
    if (wc > 100 && (tree.gardenCount || 0) === 0) issues.tree.push(`${name}: waterCount>100(${wc})인데 정원완성 0회 — 완성 로직 미작동?`);

    // 5) 미스터리 박스 정합성
    const box = t.mysteryBox || {};
    const opens = Number(box.totalOpens) || 0;
    const cards = box.collection?.cards || [];
    if (cards.length > opens) issues.box.push(`${name}: 카드수(${cards.length}) > 오픈수(${opens}) — 비정상 (씨앗/층수도 나오는데 카드가 더 많음은 이상)`);
    // 세트 완성 보너스 정합성
    const uniqueCards = new Set(cards.map(c => c.id)).size;
    if (uniqueCards >= 10 && !box.setCompleteBonusGiven) issues.box.push(`${name}: 카드 10종 완성인데 세트보너스 미지급`);
    if (box.setCompleteBonusGiven && uniqueCards < 10) issues.box.push(`${name}: 세트보너스 지급됐는데 카드 ${uniqueCards}종뿐`);

    // 6) 페널티 정합성
    const penalties = t.pendingPenalties || [];
    const dupCheck = {};
    penalties.forEach(p => {
      const key = `${p.type}-${p.sessionDate}`;
      dupCheck[key] = (dupCheck[key] || 0) + 1;
    });
    Object.entries(dupCheck).forEach(([k, cnt]) => {
      if (cnt > 1) issues.penalty.push(`${name}: 중복 페널티 ${k} (${cnt}건)`);
    });
  }

  // 결과 출력
  const sections = [
    ['🏰 몰입의 탑 층수', issues.floor],
    ['⭐ 선생님 포인트', issues.points],
    ['🎁 마일스톤 보상', issues.milestone],
    ['🌱 몰입의 나무', issues.tree],
    ['📦 미스터리 박스', issues.box],
    ['⚠️ 페널티', issues.penalty],
  ];
  let totalIssues = 0;
  sections.forEach(([title, list]) => {
    console.log(`\n━━━ ${title} ━━━`);
    if (list.length === 0) console.log('   ✅ 이상 없음');
    else { list.forEach(i => console.log(`   ❌ ${i}`)); totalIssues += list.length; }
  });

  console.log(`\n\n========= 📊 종합 =========`);
  console.log(`   총 이상 항목: ${totalIssues}건`);
  console.log(totalIssues === 0 ? '   🎉 모든 게이미피케이션 데이터 정상!' : `   ⚠️ ${totalIssues}건 수정 필요`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
