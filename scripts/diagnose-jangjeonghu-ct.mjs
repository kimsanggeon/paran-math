// 🎫 장정후 CT면제권 사용 → 몰입의 탑 층수 미반영 정밀 진단
//   보상 사용 기록(usedAt)·글로벌 신청함·저장 층수·실시간 재계산을 전수 대조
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

// App.jsx calculateTowerFloor 포팅 (현행)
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
  console.log(`========= 🎫 ${NAME} CT면제권 층수 미반영 진단 =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  let st = null;
  snap.forEach(d => { if (d.data().name === NAME) st = { docId: d.id, ...d.data() }; });
  if (!st) { console.log('❌ 없음'); process.exit(1); }
  const t = st.tower || {};

  console.log('━━━ 저장된 층수 ━━━');
  console.log(`  currentFloor: ${t.currentFloor}  · highestFloor: ${t.highestFloor}  · lastUpdated: ${t.lastUpdated}`);
  console.log(`  저장 breakdown.rewardSpent: ${t.breakdown?.rewardSpent}`);

  console.log('\n━━━ 🎁 보상 전수 (사용 시각 포함) ━━━');
  (t.rewards || []).forEach(r => {
    console.log(`  [${r.earnedFromMilestone}층] ${r.icon || ''} ${r.typeName} · status=${r.status} · floorCost=${r.floorCost} · usedAt=${r.usedAt || '-'} · id=${r.id}`);
  });
  const used = (t.rewards || []).filter(r => r.status === 'used');
  const usedSum = used.reduce((s, r) => s + (Number(r.floorCost) || 0), 0);
  console.log(`  → used 보상 ${used.length}건 · floorCost 합 = ${usedSum}`);
  const badCost = used.filter(r => !(Number(r.floorCost) > 0));
  if (badCost.length) console.log(`  ⚠️ floorCost가 없거나 0인 used 보상: ${badCost.map(r => r.typeName).join(', ')} — 차감 미반영 원인!`);

  console.log('\n━━━ 🗂️ pendingMilestonePicks / claimedMilestones ━━━');
  console.log(`  pendingPicks: ${JSON.stringify(t.pendingMilestonePicks || [])}`);
  console.log(`  claimed: ${JSON.stringify(t.claimedMilestones || [])}`);

  console.log('\n━━━ 🌐 글로벌 신청함 (CT/milestone 관련) ━━━');
  try {
    const g = await getDoc(doc(db, 'storage', 'paran__ticket-requests'));
    if (g.exists()) {
      const list = JSON.parse(g.data().value || '[]');
      const mine = list.filter(r => r.studentName === NAME);
      mine.forEach(r => console.log(`  ${r.id} · ${r.rewardName || r.type} · status=${r.status} · floorCost=${r.floorCost} · requestedAt=${r.requestedAt} · resolvedAt=${r.resolvedAt || '-'}`));
      if (mine.length === 0) console.log('  (장정후 항목 없음)');
    }
  } catch (e) { console.log('  글로벌 신청함 읽기 실패:', e.message); }

  console.log('\n━━━ 🧮 실시간 재계산 ━━━');
  const report = await loadReport(NAME);
  console.log(`  보고서 세션: ${report?.sessions?.length || 0}개`);
  const result = calculateTowerFloor(report, st);
  console.log(`  계산 floor: ${result.floor} (raw ${result.sum.toFixed(1)})`);
  console.log(`  bd:`, Object.entries(result.bd).filter(([, v]) => Math.abs(v) > 0.001).map(([k, v]) => `${k}=${Math.round(v * 10) / 10}`).join(', '));

  console.log('\n━━━ 📊 판정 ━━━');
  console.log(`  저장 currentFloor: ${t.currentFloor} vs 재계산: ${result.floor}`);
  const diff = result.floor - (t.currentFloor || 0);
  if (Math.abs(diff) < 0.05) console.log('  ✅ 일치 — 층수는 이미 사용 반영된 값');
  else console.log(`  ⚠️ 불일치 ${diff.toFixed(1)}층 — 학생 재로그인 시 재계산값으로 갱신 예정 (저장 시점 문제)`);
  console.log(`  참고: rewardSpent 재계산 = ${result.bd.rewardSpent} (used ${used.length}건 합 -${usedSum})`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
