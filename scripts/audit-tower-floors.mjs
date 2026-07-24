// 🏰 전 학생 몰입의 탑 층수 정밀 전수 점검
//   App.jsx calculateTowerFloor를 '그대로' 포팅해, 저장된 currentFloor와 실시간 재계산을 대조.
//   + 무결성 검사: 음수 층수, highestFloor < currentFloor, highestFloor 과대, mysteryBonus 이상치,
//     보상 유실(used 있으나 원장 비어있음), 동명이인 문서.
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

const PENALTY_START_DATE = '2026-07-20';

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

// ── App.jsx calculateTowerFloor 완전 포팅 (2026-07 최신) ──
function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, baselineAdjustment: 0 };
  const usedRewards = (student.tower?.rewards || []).filter(r => r.status === 'used');
  const usedByMilestone = new Map();
  usedRewards.forEach(r => { if (!usedByMilestone.has(r.earnedFromMilestone)) usedByMilestone.set(r.earnedFromMilestone, Number(r.floorCost) || 0); });
  (student.tower?.usedMilestones || []).forEach(u => { if (!usedByMilestone.has(u.m)) usedByMilestone.set(u.m, Number(u.floorCost) || 0); });
  bd.rewardSpent = -[...usedByMilestone.values()].reduce((sum, c) => sum + c, 0);
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;
  const result = { floor: 0, breakdown: bd };
  if (!reportData?.sessions || reportData.sessions.length === 0) {
    const hw = student.homework || [];
    hw.filter(h => h.completed).forEach(() => { bd.homework += 0.3; });
    const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
    if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;
    bd.manualPoints = student.tower?.manualPoints || 0;
    result.floor = Math.max(0, Math.round((bd.homework + bd.manualPoints + bd.rewardSpent + bd.mysteryBonus + bd.baselineAdjustment) * 2) / 2);
    return result;
  }
  const passThreshold = reportData.passThreshold ?? 5;
  const TOWER_START_DATE = '2026-04-01';
  const sessions = [...reportData.sessions].filter(s => (s.date || '') >= TOWER_START_DATE).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let consecutiveCorrect = 0, consecutiveHwMiss = 0, consecutiveTestFails = 0;
  const unitBestPct = {}, scopeAttemptCount = {};
  const approvedTickets = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const homeworkExemptDates = new Set(approvedTickets.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const retestExemptDates = new Set(approvedTickets.filter(r => r.type === 'retest').map(r => r.sessionDate));
  const passEaseDates = new Set(approvedTickets.filter(r => r.type === 'pass-ease').map(r => r.sessionDate));

  sessions.forEach(session => {
    const tests = [
      ...(session.testType ? [{ testType: session.testType, testAnswers: session.testAnswers, difficulty: session.difficulty, checkingLevel: session.checkingLevel, testScore: session.testScore, testTotal: session.testTotal, testRank: session.testRank, testRankTotal: session.testRankTotal }] : []),
      ...(session.tests || [])
    ];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      const answers = test.testAnswers || [];
      const wrong = answers.filter(a => a === false).length;
      const total = answers.filter(a => a !== null && a !== undefined).length;
      const effThreshold = (test.testType === '일일테스트' && passEaseDates.has(session.date)) ? passThreshold + 1 : passThreshold;
      const passed = total > 0 ? wrong <= effThreshold : false;
      if (test.testType === '체킹누적테스트' && passed) {
        const lv = test.checkingLevel || '';
        if (lv === 'C') bd.checking += 1; else if (lv === 'B') bd.checking += 0.5; else bd.checking += 0.2;
      } else if (test.testType === '정기고사') {
        const rank = parseInt(test.testRank) || 999;
        if (rank <= 10) bd.exam += 10; else if (rank <= 20) bd.exam += 7; else if (rank <= 30) bd.exam += 5; else if (rank <= 50) bd.exam += 3;
      } else if (test.testType === '성취도평가') {
        const score = parseFloat(test.testScore) || 0; const testTotal = parseFloat(test.testTotal) || 100;
        if ((score / testTotal) * 100 >= 70) bd.exam += 2;
      } else if (total > 0) {
        if (passed) {
          if (test.difficulty === 'highest' || test.difficulty === 'high') bd.test += 2;
          else if (test.testType === '주간테스트') bd.test += 1; else bd.test += 0.5;
          if (test.testType === '주간테스트' || test.testType === '일일테스트') consecutiveTestFails = 0;
        } else {
          const isRetestExempt = retestExemptDates.has(session.date) || session.testExempt === true;
          if (!isRetestExempt) {
            if (test.testType === '주간테스트') bd.defense -= 1.0; else if (test.testType === '일일테스트') bd.defense -= 0.7;
            if (test.testType === '주간테스트' || test.testType === '일일테스트') consecutiveTestFails++;
          }
        }
      }
      answers.forEach(a => { if (a === true) { consecutiveCorrect++; if (consecutiveCorrect >= 5) { bd.combo += 0.5; consecutiveCorrect = 0; } } else if (a === false) consecutiveCorrect = 0; });
      const isMidDifficulty = test.difficulty === 'medium' || test.difficulty === 'medium-low';
      const isRegularTest = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가';
      if (total > 0 && isMidDifficulty && isRegularTest) bd.participation += 0.1;
      const scope = test.testScope || '';
      if (scope && total > 0 && isMidDifficulty && isRegularTest) {
        const pct = Math.round((answers.filter(a => a === true).length / total) * 100);
        const prevBest = unitBestPct[scope] || 0;
        if (prevBest > 0 && pct >= prevBest + 10) bd.grit += 0.5;
        unitBestPct[scope] = Math.max(prevBest, pct);
        scopeAttemptCount[scope] = (scopeAttemptCount[scope] || 0) + 1;
      }
    });
    const attScores = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => v && v > 0);
    if (attScores.length >= 3) {
      const avg = attScores.reduce((s, v) => s + v, 0) / attScores.length;
      if (avg >= 4) bd.attitude += 5;
      else if (avg >= 3.5) bd.attitude += 2.5;
      else if (avg >= 3) { }
      else if (avg > 2.5) bd.defense -= 1;
      else bd.defense -= 2.5;
    }
    const studyMin = parseInt(session.studyTime) || 0;
    if (studyMin >= 60) bd.studyTime += 0.5; else if (studyMin >= 30) bd.studyTime += 0.3;
  });

  const hw = student.homework || [];
  hw.forEach(h => {
    if (h.completed) { bd.homework += 0.3; consecutiveHwMiss = 0; }
    else if (h.dueDate && homeworkExemptDates.has(h.dueDate)) { consecutiveHwMiss = 0; }
    else { bd.defense -= 0.5; consecutiveHwMiss++; if (consecutiveHwMiss >= 2) bd.defense -= 1.0; }
  });
  const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;

  Object.values(scopeAttemptCount).forEach(cnt => { if (cnt >= 5) bd.grit += 1.5; else if (cnt >= 3) bd.grit += 1.0; });

  bd.manualPoints = student.tower?.manualPoints || 0;
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) bd.defense = Number(student.tower.defenseOverride) || 0;
  else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) bd.defense += Number(student.tower.manualDefense) || 0;

  result.floor = Math.max(0, Math.round((bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.baselineAdjustment) * 2) / 2);
  return result;
}

const main = async () => {
  console.log('========= 🏰 전 학생 몰입의 탑 층수 정밀 전수 점검 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  const nameCount = {};
  snap.forEach(d => { const s = { docId: d.id, ...d.data() }; students.push(s); nameCount[s.name] = (nameCount[s.name] || 0) + 1; });
  console.log(`대상 학생: ${students.length}명\n`);

  const mismatches = [];
  const integrity = [];
  const dupNames = Object.entries(nameCount).filter(([, c]) => c > 1);

  for (const st of students) {
    const t = st.tower || {};
    const report = await loadReport(st.name);
    const calc = calculateTowerFloor(report, st);
    const savedFloor = Number(t.currentFloor);
    const savedHigh = Number(t.highestFloor);

    if (!isNaN(savedFloor)) {
      const diff = calc.floor - savedFloor;
      if (Math.abs(diff) >= 0.05) mismatches.push({ name: st.name, saved: savedFloor, calc: calc.floor, diff: Math.round(diff * 10) / 10, sessions: report?.sessions?.length || 0, bd: calc.breakdown });
    }
    if (savedFloor < -0.001) integrity.push(`${st.name}: currentFloor 음수 (${savedFloor})`);
    if (calc.floor < -0.001) integrity.push(`${st.name}: 재계산 층수 음수 (${calc.floor})`);
    if (!isNaN(savedHigh) && !isNaN(savedFloor) && savedHigh < savedFloor - 0.05) integrity.push(`${st.name}: highestFloor(${savedHigh}) < currentFloor(${savedFloor})`);
    const usedCost = (t.rewards || []).filter(r => r.status === 'used').reduce((s, r) => s + (Number(r.floorCost) || 0), 0);
    if (!isNaN(savedHigh) && savedHigh > calc.floor + usedCost + 25.5) integrity.push(`${st.name}: highestFloor 과대 (${savedHigh}, 정당상한 ~${Math.round((calc.floor + usedCost + 25) * 10) / 10})`);
    const mb = Number(t.mysteryBonus) || 0;
    if (mb > 30) integrity.push(`${st.name}: mysteryBonus 과다 (${mb})`);
    if (mb < 0) integrity.push(`${st.name}: mysteryBonus 음수 (${mb})`);
    const usedRw = (t.rewards || []).filter(r => r.status === 'used');
    if (usedRw.length > 0 && (t.usedMilestones || []).length === 0) integrity.push(`${st.name}: used 보상 ${usedRw.length}건 있으나 usedMilestones 원장 비어있음(유실 위험)`);
  }

  console.log('━━━ 👯 동명이인 문서 ━━━');
  if (dupNames.length === 0) console.log('  ✅ 없음');
  else dupNames.forEach(([n, c]) => console.log(`  ⚠️ ${n}: ${c}개 문서`));

  console.log('\n━━━ 🧮 저장 층수 vs 실시간 재계산 불일치 ━━━');
  console.log('   (학생 로그인 시 재계산값으로 자동 갱신 — 큰 차이는 stale 저장/데이터 이상 신호)');
  if (mismatches.length === 0) console.log('  ✅ 전원 일치 — 버그 없음');
  else {
    mismatches.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
    mismatches.forEach(m => {
      const flag = Math.abs(m.diff) >= 5 ? '🔴' : Math.abs(m.diff) >= 1 ? '🟠' : '🟡';
      console.log(`  ${flag} ${m.name.padEnd(7)} 저장 ${String(m.saved).padStart(6)} → 재계산 ${String(m.calc).padStart(6)} (차이 ${m.diff > 0 ? '+' : ''}${m.diff}) · ${m.sessions}세션`);
    });
    console.log(`\n  총 ${mismatches.length}건 (🔴 5층↑ ${mismatches.filter(m => Math.abs(m.diff) >= 5).length} · 🟠 1~5층 ${mismatches.filter(m => Math.abs(m.diff) >= 1 && Math.abs(m.diff) < 5).length} · 🟡 <1층 ${mismatches.filter(m => Math.abs(m.diff) < 1).length})`);
  }

  console.log('\n━━━ 🔒 무결성 이상 ━━━');
  if (integrity.length === 0) console.log('  ✅ 이상 없음 (음수·highestFloor 역전/과대·mysteryBonus 이상·보상 유실 없음)');
  else integrity.forEach(x => console.log(`  ⚠️ ${x}`));

  console.log('\n═══ 요약 ═══');
  console.log(`  동명이인: ${dupNames.length}건 · 층수 불일치: ${mismatches.length}건 · 무결성 이상: ${integrity.length}건`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
