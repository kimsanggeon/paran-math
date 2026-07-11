// 🎁 장정후 마일스톤 보상(면제권) 정밀 진단
//   면제권은 highestFloor 기준으로 발급됨. currentFloor 14층인데 보상이 많다면
//   highestFloor가 부풀려졌거나(미스터리박스/계산요동 잔재) 보상이 잘못 발급된 것.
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
const NAME = '장정후';

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

// App.jsx calculateTowerFloor 포팅 (현행 로직)
function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, baselineAdjustment: 0 };
  const usedRewards = (student.tower?.rewards || []).filter(r => r.status === 'used');
  bd.rewardSpent = -usedRewards.reduce((sum, r) => sum + (Number(r.floorCost) || 0), 0);
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;

  if (!reportData?.sessions?.length) {
    bd.manualPoints = student.tower?.manualPoints || 0;
    const sum = bd.homework + bd.manualPoints + bd.rewardSpent + bd.mysteryBonus + bd.baselineAdjustment;
    return { floor: Math.max(0, Math.round(sum * 2) / 2), bd, sum };
  }
  const passThreshold = reportData.passThreshold ?? 5;
  const TOWER_START = '2026-04-01';
  const sessions = [...reportData.sessions].filter(s => (s.date || '') >= TOWER_START).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let cc = 0, chwm = 0;
  const unitBest = {}, scopeCnt = {};
  const appr = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const hwEx = new Set(appr.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const rtEx = new Set(appr.filter(r => r.type === 'retest').map(r => r.sessionDate));

  sessions.forEach(session => {
    const tests = [...(session.testType ? [{ testType: session.testType, testAnswers: session.testAnswers, difficulty: session.difficulty, checkingLevel: session.checkingLevel, testScore: session.testScore, testTotal: session.testTotal, testRank: session.testRank, testScope: session.testScope }] : []), ...(session.tests || [])];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      const answers = test.testAnswers || []; const wrong = answers.filter(a => a === false).length; const correct = answers.filter(a => a === true).length; const total = answers.filter(a => a !== null && a !== undefined).length; const passed = total > 0 ? wrong <= passThreshold : false;
      if (test.testType === '체킹누적테스트' && passed) { const lv = test.checkingLevel || ''; if (lv === 'C') bd.checking += 1; else if (lv === 'B') bd.checking += 0.5; else bd.checking += 0.2; }
      else if (test.testType === '정기고사') { const rank = parseInt(test.testRank) || 999; if (rank <= 10) bd.exam += 10; else if (rank <= 20) bd.exam += 7; else if (rank <= 30) bd.exam += 5; else if (rank <= 50) bd.exam += 3; }
      else if (test.testType === '성취도평가') { const sc = parseFloat(test.testScore) || 0; const tt = parseFloat(test.testTotal) || 100; if ((sc / tt) * 100 >= 70) bd.exam += 2; }
      else if (total > 0) { if (passed) { if (test.difficulty === 'highest' || test.difficulty === 'high') bd.test += 2; else if (test.testType === '주간테스트') bd.test += 1; else bd.test += 0.5; } else { const ex = rtEx.has(session.date) || session.testExempt === true; if (!ex) { if (test.testType === '주간테스트') bd.defense -= 1.0; else if (test.testType === '일일테스트') bd.defense -= 0.7; } } }
      answers.forEach(a => { if (a === true) { cc++; if (cc >= 5) { bd.combo += 0.5; cc = 0; } } else if (a === false) cc = 0; });
      const isMid = test.difficulty === 'medium' || test.difficulty === 'medium-low'; const isReg = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가';
      if (total > 0 && isMid && isReg) bd.participation += 0.1;
      const scope = test.testScope || ''; if (scope && total > 0 && isMid && isReg) { const pct = Math.round((correct / total) * 100); const pb = unitBest[scope] || 0; if (pb > 0 && pct >= pb + 10) bd.grit += 0.5; unitBest[scope] = Math.max(pb, pct); scopeCnt[scope] = (scopeCnt[scope] || 0) + 1; }
    });
    const att = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => v && v > 0);
    if (att.length >= 3) { const avg = att.reduce((s, v) => s + v, 0) / att.length; if (avg >= 4) bd.attitude += 5; else if (avg >= 3.5) bd.attitude += 2.5; else if (avg >= 3) {} else if (avg > 2.5) bd.defense -= 1; else bd.defense -= 2.5; }
    const sm = parseInt(session.studyTime) || 0; if (sm >= 60) bd.studyTime += 0.5; else if (sm >= 30) bd.studyTime += 0.3;
  });
  Object.values(scopeCnt).forEach(c => { if (c >= 5) bd.grit += 1.5; else if (c >= 3) bd.grit += 1.0; });
  const hw = student.homework || [];
  hw.forEach(h => { if (h.completed) { bd.homework += 0.3; chwm = 0; } else if (h.dueDate && hwEx.has(h.dueDate)) { chwm = 0; } else { bd.defense -= 0.5; chwm++; if (chwm >= 2) bd.defense -= 1.0; } });
  const rhw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (rhw.length >= 2 && rhw.every(h => h.completed)) bd.homework += 1;
  bd.manualPoints = student.tower?.manualPoints || 0;
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) bd.defense = Number(student.tower.defenseOverride) || 0;
  else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) bd.defense += Number(student.tower.manualDefense) || 0;
  const sum = bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.baselineAdjustment;
  const floor = Math.max(0, Math.round(sum * 2) / 2);
  return { floor, bd, sum };
}

const main = async () => {
  console.log(`========= 🎁 ${NAME} 마일스톤 보상(면제권) 정밀 진단 =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const matches = [];
  snap.forEach(d => { if (d.data().name === NAME) matches.push({ docId: d.id, ...d.data() }); });
  if (matches.length === 0) { console.log('❌ 없음'); process.exit(1); }
  console.log(`동명 문서: ${matches.length}개`);
  matches.forEach(m => console.log(`   docId=${m.docId} · id=${m.id} · className=${m.className || '?'} · rewards=${(m.tower?.rewards || []).length}건 · highestFloor=${m.tower?.highestFloor}`));

  const st = matches.slice().sort((a, b) => (b.tower?.rewards || []).length - (a.tower?.rewards || []).length)[0];
  const t = st.tower || {};
  console.log(`\n▶ 진단 대상 docId=${st.docId}`);

  console.log('\n━━━ 저장된 층수 ━━━');
  console.log(`  currentFloor:        ${t.currentFloor}`);
  console.log(`  highestFloor:        ${t.highestFloor}  ← 마일스톤 보상 발급 기준`);
  console.log(`  mysteryBonus:        ${t.mysteryBonus}`);
  console.log(`  baselineAdjustment:  ${t.baselineAdjustment}`);
  console.log(`  manualPoints:        ${t.manualPoints}`);

  const report = await loadReport(NAME);
  const result = calculateTowerFloor(report, st);
  console.log('\n━━━ 실시간 재계산 (현재 정당한 currentFloor) ━━━');
  console.log(`  계산 floor: ${result.floor} (raw sum ${result.sum.toFixed(1)})`);
  console.log(`  bd:`, Object.entries(result.bd).filter(([, v]) => Math.abs(v) > 0.001).map(([k, v]) => `${k}=${Math.round(v * 10) / 10}`).join(', '));

  // 사용한 보상 floorCost 합 (사용 전엔 그만큼 층이 높았음 → 정당 highestFloor에 가산)
  const rewards = t.rewards || [];
  const usedCost = rewards.filter(r => r.status === 'used').reduce((s, r) => s + (Number(r.floorCost) || 0), 0);
  const DEFENSE_HEADROOM = 25;
  // mysteryBonus가 오염됐을 수 있으므로, "보상 오염 없는 정당 최고층" = 재계산 floor에서 mysteryBonus 오염분을 뺀 실력 기반 + 사용보상 + 여유
  const cleanFloor = result.floor; // 현재 계산값(오염 포함일 수 있음)
  const legitHighest = cleanFloor + usedCost + DEFENSE_HEADROOM;

  console.log('\n━━━ 🎁 보유 마일스톤 보상 전수 ━━━');
  console.log(`  총 ${rewards.length}건 (사용 ${rewards.filter(r => r.status === 'used').length} · 보유 ${rewards.filter(r => r.status !== 'used').length})`);
  const byMilestone = {};
  rewards.forEach(r => {
    const m = r.earnedFromMilestone || '?';
    byMilestone[m] = byMilestone[m] || [];
    byMilestone[m].push(r);
  });
  Object.keys(byMilestone).sort((a, b) => Number(a) - Number(b)).forEach(m => {
    byMilestone[m].forEach(r => {
      console.log(`   [${m}층] ${r.icon || ''} ${r.typeName || r.type} · status=${r.status} · -${r.floorCost}층 · id=${r.id}`);
    });
    if (byMilestone[m].length > 1) console.log(`      ⚠️ ${m}층 보상 중복 ${byMilestone[m].length}건!`);
  });

  console.log('\n━━━ 📊 정합성 판정 ━━━');
  console.log(`  현재 정당 currentFloor(재계산): ${result.floor}`);
  console.log(`  사용한 보상 floorCost 합:      ${usedCost}`);
  console.log(`  정당 highestFloor 상한:        ${legitHighest} (= ${cleanFloor} + ${usedCost} + 방어여유 ${DEFENSE_HEADROOM})`);
  console.log(`  저장 highestFloor:             ${t.highestFloor}`);
  const highInflated = (t.highestFloor || 0) > legitHighest + 0.5;
  console.log(`  → highestFloor ${highInflated ? '⚠️ 과대(부풀려짐)' : '✅ 정상'}`);

  // 정당하게 받을 수 있는 마일스톤 = legitHighest 이하 (미스터리 오염 배제하려면 실력기반이 이상적이나 보수적으로 상한 사용)
  const legitMilestones = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter(m => m <= (highInflated ? legitHighest : (t.highestFloor || 0)));
  const heldMilestones = Object.keys(byMilestone).map(Number).filter(n => !isNaN(n));
  const invalidMilestones = heldMilestones.filter(m => m > legitHighest + 0.5);
  console.log(`\n  정당 해금 마일스톤: [${legitMilestones.join(', ')}]`);
  console.log(`  보유 보상 마일스톤: [${heldMilestones.sort((a, b) => a - b).join(', ')}]`);
  if (invalidMilestones.length > 0) {
    console.log(`  ⚠️ 부당 발급 의심 마일스톤: [${invalidMilestones.join(', ')}] — highestFloor 오염으로 잘못 발급`);
    const invalidRewards = rewards.filter(r => invalidMilestones.includes(r.earnedFromMilestone));
    console.log(`     회수 대상 보상 ${invalidRewards.length}건 (사용됨 ${invalidRewards.filter(r => r.status === 'used').length}건 포함)`);
  } else {
    console.log(`  ✅ 모든 보상이 highestFloor 상한 내 — 부당 발급 없음`);
  }

  // 중복 보상 체크
  const dups = Object.entries(byMilestone).filter(([, arr]) => arr.length > 1);
  if (dups.length > 0) console.log(`\n  ⚠️ 중복 발급 마일스톤: ${dups.map(([m, arr]) => `${m}층×${arr.length}`).join(', ')}`);
  else console.log(`\n  ✅ 마일스톤별 중복 발급 없음`);

  console.log('\n━━━ 🎫 면제권 신청함(ticketRequests) 상태 ━━━');
  const tr = t.ticketRequests || [];
  console.log(`  ${tr.length}건: ${tr.map(r => `${r.type}/${r.status}`).join(', ') || '없음'}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
