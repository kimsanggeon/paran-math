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
// 🏖️ 방학 기간 — 이 기간 마감 숙제는 미완료여도 벌칙 없음 (앱과 동일)
const VACATION_PERIODS = [{ start: '2026-07-29', end: '2026-08-01' }];
const isVacationDate = (d) => !!d && VACATION_PERIODS.some(v => d >= v.start && d <= v.end);

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

// ── App.jsx calculateTowerFloor 완전 포팅 (2026-07 최신) ──
function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, treeBonus: 0, baselineAdjustment: 0 };
  // 🆕 되돌림(revokedAt)·복원(restoredAt) 반영 — App.jsx 최신 규칙과 동일
  const revokedMs = new Set((student.tower?.usedMilestones || []).filter(u => u && u.revokedAt).map(u => u.m));
  const usedRewards = (student.tower?.rewards || []).filter(r => r.status === 'used' && !r.restoredAt && !revokedMs.has(r.earnedFromMilestone));
  const usedByMilestone = new Map();
  usedRewards.forEach(r => { if (!usedByMilestone.has(r.earnedFromMilestone)) usedByMilestone.set(r.earnedFromMilestone, Number(r.floorCost) || 0); });
  (student.tower?.usedMilestones || []).forEach(u => { if (u?.revokedAt) return; if (!usedByMilestone.has(u.m)) usedByMilestone.set(u.m, Number(u.floorCost) || 0); });
  bd.rewardSpent = -[...usedByMilestone.values()].reduce((sum, c) => sum + c, 0);
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  bd.treeBonus = Number(student.tower?.treeBonus) || 0;
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;
  const result = { floor: 0, breakdown: bd };
  if (!reportData?.sessions || reportData.sessions.length === 0) {
    const hw = student.homework || [];
    hw.filter(h => h.completed).forEach(() => { bd.homework += 0.3; });
    const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
    if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;
    bd.manualPoints = student.tower?.manualPoints || 0;
    result.floor = Math.max(0, Math.round((bd.homework + bd.manualPoints + bd.rewardSpent + bd.mysteryBonus + bd.treeBonus + bd.baselineAdjustment) * 2) / 2);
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
      } else if (test.testType === '월말테스트') {
        const sc = parseFloat(test.testScore) || 0; const tt = parseFloat(test.testTotal) || 0; const p = tt > 0 ? (sc / tt) * 100 : 0;
        if (p >= 90) bd.exam += 20; else if (p >= 80) bd.exam += 10; else if (p >= 70) bd.exam += 5; else if (p >= 60) bd.exam += 3;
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
      const isRegularTest = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가' && test.testType !== '월말테스트';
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
    else if (h.dueDate && (homeworkExemptDates.has(h.dueDate) || isVacationDate(h.dueDate))) { consecutiveHwMiss = 0; }
    else { bd.defense -= 0.5; consecutiveHwMiss++; if (consecutiveHwMiss >= 2) bd.defense -= 1.0; }
  });
  const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;

  Object.values(scopeAttemptCount).forEach(cnt => { if (cnt >= 5) bd.grit += 1.5; else if (cnt >= 3) bd.grit += 1.0; });

  bd.manualPoints = student.tower?.manualPoints || 0;
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) bd.defense = Number(student.tower.defenseOverride) || 0;
  else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) bd.defense += Number(student.tower.manualDefense) || 0;

  result.floor = Math.max(0, Math.round((bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.treeBonus + bd.baselineAdjustment) * 2) / 2);
  return result;
}

const main = async () => {
  console.log('========= 🏰 전 학생 몰입의 탑 층수 정밀 전수 점검 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allDocs = [];
  const nameCount = {};
  snap.forEach(d => { const s = { docId: d.id, ...d.data() }; allDocs.push(s); nameCount[s.name] = (nameCount[s.name] || 0) + 1; });
  // 🆕 순위·점검은 활성 학생만 (퇴원·전원은 랭킹에서 제외되므로)
  const students = allDocs.filter(s => s.status !== 'withdrawn' && s.status !== 'transferred');
  console.log(`대상 학생: ${students.length}명 (전체 ${allDocs.length}명 중 퇴원·전원 ${allDocs.length - students.length}명 제외)\n`);

  // 🆕 채널 D(블롭 — 학생 앱이 읽는 소스)도 로드해 순위 대조
  let blobList = [];
  try {
    const b = await getDoc(doc(db, 'storage', 'paran__students'));
    if (b.exists()) { const v = b.data().value; blobList = typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  const blobByName = new Map((Array.isArray(blobList) ? blobList : []).map(s => [s.name, s]));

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

  // ── 🆕 순위 점검: 랭킹 기준(highestFloor)으로 채널 A vs 블롭(학생 앱) 대조 ──
  console.log('\n━━━ 🏆 몰입의 탑 순위 (랭킹 기준 = highestFloor) ━━━');
  const rankRows = students.map(s => {
    const aHigh = Number(s.tower?.highestFloor) || 0;
    const blob = blobByName.get(s.name);
    const dHigh = blob ? (Number(blob.tower?.highestFloor) || 0) : null;
    return { name: s.name, className: s.className || '-', aHigh, dHigh, cur: Number(s.tower?.currentFloor) || 0 };
  }).sort((x, y) => y.aHigh - x.aHigh);

  const chMismatch = [];
  rankRows.forEach((r, i) => {
    const dMark = r.dHigh === null ? ' (블롭 없음!)' : Math.abs(r.dHigh - r.aHigh) >= 0.05 ? ` ⚠️ 블롭=${r.dHigh}` : '';
    if (dMark && r.dHigh !== null) chMismatch.push({ ...r });
    if (r.dHigh === null) chMismatch.push({ ...r });
    console.log(`  ${String(i + 1).padStart(2)}위  ${r.name.padEnd(5)} ${String(r.aHigh).padStart(6)}층  (현재 ${r.cur})${dMark}`);
  });

  // 블롭 기준 순위와 순서가 달라지는 학생 검출
  const blobOrder = [...rankRows].sort((x, y) => (y.dHigh ?? -1) - (x.dHigh ?? -1)).map(r => r.name);
  const aOrder = rankRows.map(r => r.name);
  const orderDiff = aOrder.filter((n, i) => blobOrder[i] !== n);
  console.log('\n━━━ 🔀 채널 간 순위 어긋남 ━━━');
  if (chMismatch.length === 0 && orderDiff.length === 0) console.log('  ✅ 원장 화면과 학생 앱의 순위가 동일');
  else {
    chMismatch.forEach(m => console.log(`  ⚠️ ${m.name}: 원장측 ${m.aHigh}층 vs 학생앱측 ${m.dHigh ?? '(없음)'}층`));
    if (orderDiff.length) console.log(`  ⚠️ 순서가 달라지는 위치: ${orderDiff.length}곳`);
  }

  console.log('\n═══ 요약 ═══');
  console.log(`  동명이인: ${dupNames.length}건 · 층수 불일치: ${mismatches.length}건 · 무결성 이상: ${integrity.length}건 · 채널 간 순위 어긋남: ${chMismatch.length}건`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
