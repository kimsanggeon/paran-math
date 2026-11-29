// 🔄 몰입의 탑 층수 되돌리기 — 업데이트(참여/근성/태도5단계/rewardSpent) 이전 상태로
// 전략: OLD 로직으로 계산한 층수를 목표로 두고, manualPoints를 재설정해
//       NEW 로직 결과가 OLD와 같아지도록 보정. 향후 신규 활동은 NEW 로직 그대로 적용.

import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';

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

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) {
      const v = r.data().value;
      if (v) return typeof v === 'string' ? JSON.parse(v) : v;
    }
  } catch (e) {}
  return null;
};

// 통합 breakdown 계산기 — useNewLogic 플래그로 OLD/NEW 로직 전환
function computeBreakdown(reportData, student, useNewLogic) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, participation: 0, grit: 0 };

  if (!reportData?.sessions?.length) {
    const hw = student.homework || [];
    hw.filter(h => h.completed).forEach(() => { bd.homework += 0.3; });
    const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
    if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;
    return bd;
  }

  const passThreshold = reportData.passThreshold ?? 5;
  const TOWER_START_DATE = '2026-04-01';
  const sessions = [...reportData.sessions]
    .filter(s => (s.date || '') >= TOWER_START_DATE)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let consecutiveCorrect = 0;
  let consecutiveHwMiss = 0;
  const unitBestPct = {};
  const scopeAttemptCount = {};

  const approvedTickets = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const homeworkExemptDates = new Set(approvedTickets.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const retestExemptDates = new Set(approvedTickets.filter(r => r.type === 'retest').map(r => r.sessionDate));

  sessions.forEach(session => {
    const tests = [
      ...(session.testType ? [{
        testType: session.testType, testAnswers: session.testAnswers,
        difficulty: session.difficulty, checkingLevel: session.checkingLevel,
        testScore: session.testScore, testTotal: session.testTotal,
        testRank: session.testRank, testRankTotal: session.testRankTotal,
        testScope: session.testScope,
      }] : []),
      ...(session.tests || [])
    ];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      const answers = test.testAnswers || [];
      const wrong = answers.filter(a => a === false).length;
      const correct = answers.filter(a => a === true).length;
      const total = answers.filter(a => a !== null && a !== undefined).length;
      const passed = total > 0 ? wrong <= passThreshold : false;

      if (test.testType === '체킹누적테스트' && passed) {
        const lv = test.checkingLevel || '';
        if (lv === 'C') bd.checking += 1;
        else if (lv === 'B') bd.checking += 0.5;
        else if (lv === 'A') bd.checking += 0.2;
        else bd.checking += 0.2;
      } else if (test.testType === '정기고사') {
        const rank = parseInt(test.testRank) || 999;
        if (rank <= 10) bd.exam += 10;
        else if (rank <= 20) bd.exam += 7;
        else if (rank <= 30) bd.exam += 5;
        else if (rank <= 50) bd.exam += 3;
      } else if (test.testType === '성취도평가') {
        const score = parseFloat(test.testScore) || 0;
        const testTotal = parseFloat(test.testTotal) || 100;
        const pct = (score / testTotal) * 100;
        if (pct >= 70) bd.exam += 2;
      } else if (total > 0) {
        if (passed) {
          if (test.difficulty === 'highest' || test.difficulty === 'high') bd.test += 2;
          else if (test.testType === '주간테스트') bd.test += 1;
          else bd.test += 0.5;
        } else {
          const isRetestExempt = retestExemptDates.has(session.date) || session.testExempt === true;
          if (!isRetestExempt) {
            if (test.testType === '주간테스트') bd.defense -= 1.0;
            else if (test.testType === '일일테스트') bd.defense -= 0.7;
          }
        }
      }

      answers.forEach(a => {
        if (a === true) {
          consecutiveCorrect++;
          if (consecutiveCorrect >= 5) { bd.combo += 0.5; consecutiveCorrect = 0; }
        } else if (a === false) {
          consecutiveCorrect = 0;
        }
      });

      // 🆕 NEW 전용: 참여 + 근성 (난이도 중·중하만)
      if (useNewLogic) {
        const isMid = test.difficulty === 'medium' || test.difficulty === 'medium-low';
        const isRegular = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가';
        if (total > 0 && isMid && isRegular) {
          bd.participation += 0.1;
        }
        const scope = test.testScope || '';
        if (scope && total > 0 && isMid && isRegular) {
          const pct = Math.round((correct / total) * 100);
          const prevBest = unitBestPct[scope] || 0;
          if (prevBest > 0 && pct >= prevBest + 10) bd.grit += 0.5;
          unitBestPct[scope] = Math.max(prevBest, pct);
          scopeAttemptCount[scope] = (scopeAttemptCount[scope] || 0) + 1;
        }
      }
    });

    // 학습 태도 — OLD vs NEW 분기
    const attScores = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => v && v > 0);
    if (attScores.length >= 3) {
      const avg = attScores.reduce((s, v) => s + v, 0) / attScores.length;
      if (useNewLogic) {
        if (avg >= 4) bd.attitude += 5;
        else if (avg >= 3.5) bd.attitude += 2.5;
        else if (avg >= 3) { /* 0점 */ }
        else if (avg > 2.5) bd.defense -= 1;
        else bd.defense -= 2.5;
      } else {
        if (avg >= 4.5) bd.attitude += 1;
        else if (avg >= 4) bd.attitude += 0.5;
        else if (avg <= 2) bd.defense -= 3.5;
        else if (avg <= 3) bd.defense -= 2.5;
        else if (avg <= 3.5) bd.defense -= 1.0;
      }
    }

    const studyMin = parseInt(session.studyTime) || 0;
    if (studyMin >= 60) bd.studyTime += 0.5;
    else if (studyMin >= 30) bd.studyTime += 0.3;
  });

  // 🆕 NEW 전용: 끈기 (같은 단원 3~5회+ 반복)
  if (useNewLogic) {
    Object.values(scopeAttemptCount).forEach(cnt => {
      if (cnt >= 5) bd.grit += 1.5;
      else if (cnt >= 3) bd.grit += 1.0;
    });
  }

  const hw = student.homework || [];
  hw.forEach(h => {
    if (h.completed) { bd.homework += 0.3; consecutiveHwMiss = 0; }
    else if (h.dueDate && homeworkExemptDates.has(h.dueDate)) { consecutiveHwMiss = 0; }
    else {
      bd.defense -= 0.5;
      consecutiveHwMiss++;
      if (consecutiveHwMiss >= 2) bd.defense -= 1.0;
    }
  });
  const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;

  // 수동 방어 오버라이드/가산 (양쪽 모두 동일하게 적용)
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) {
    bd.defense = Number(student.tower.defenseOverride) || 0;
  } else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) {
    bd.defense += Number(student.tower.manualDefense) || 0;
  }

  return bd;
}

const sumBd = (bd) => bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.participation + bd.grit;

const main = async () => {
  console.log('========= 🔄 몰입의 탑 층수 — 업데이트 전 상태로 복원 =========\n');

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));
  console.log(`총 ${allStudents.length}명 학생 로드 완료\n`);

  let processed = 0, restored = 0, unchanged = 0, noReport = 0, errors = 0;
  const changes = [];

  for (const st of allStudents) {
    try {
      const report = await loadReport(st.name);
      if (!report) {
        noReport++;
        continue;
      }

      // OLD 층수 계산 (업데이트 이전 로직)
      const oldBd = computeBreakdown(report, st, false);
      const existingManualPoints = Number(st.tower?.manualPoints) || 0;
      const oldFloorRaw = sumBd(oldBd) + existingManualPoints;
      const oldFloor = Math.max(0, Math.round(oldFloorRaw * 2) / 2);

      // NEW 합계 (manualPoints 제외, rewardSpent 포함)
      const newBd = computeBreakdown(report, st, true);
      const usedRewards = (st.tower?.rewards || []).filter(r => r.status === 'used');
      const rewardSpent = -usedRewards.reduce((sum, r) => sum + (Number(r.floorCost) || 0), 0);
      const newSumWithoutManual = sumBd(newBd) + rewardSpent;

      // 새 manualPoints — NEW 로직 결과가 OLD 층수와 일치하도록 보정
      const newManualPoints = Math.round((oldFloor - newSumWithoutManual) * 10) / 10;

      const prevSavedFloor = Number(st.tower?.currentFloor) || 0;
      const prevSavedHighest = Number(st.tower?.highestFloor) || 0;

      const newTower = {
        ...(st.tower || {}),
        manualPoints: newManualPoints,
        highestFloor: oldFloor,
        currentFloor: oldFloor,
        lastUpdated: new Date().toISOString(),
      };

      await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
        ...st,
        tower: newTower,
        updatedAt: new Date().toISOString(),
      });

      processed++;
      const floorChanged = prevSavedFloor !== oldFloor || prevSavedHighest !== oldFloor;
      if (floorChanged) {
        restored++;
        changes.push({ name: st.name, prevFloor: prevSavedFloor, prevHighest: prevSavedHighest, newFloor: oldFloor, prevManual: existingManualPoints, newManual: newManualPoints });
      } else {
        unchanged++;
      }
    } catch (e) {
      errors++;
      console.error(`❌ ${st.name}: ${e.message}`);
    }
  }

  console.log('\n--- 변경된 학생 (TOP 30) ---');
  changes.sort((a, b) => Math.abs(b.prevFloor - b.newFloor) - Math.abs(a.prevFloor - a.newFloor));
  changes.slice(0, 30).forEach(c => {
    const arrow = c.newFloor < c.prevFloor ? '🔻' : c.newFloor > c.prevFloor ? '🔺' : '=';
    console.log(`  ${arrow} ${c.name}: ${c.prevFloor}층 → ${c.newFloor}층 (manualPoints: ${c.prevManual.toFixed(1)} → ${c.newManual.toFixed(1)})`);
  });

  console.log(`\n✨ 완료`);
  console.log(`   처리: ${processed}명`);
  console.log(`   복원: ${restored}명`);
  console.log(`   변경 없음: ${unchanged}명`);
  console.log(`   보고서 없음 (스킵): ${noReport}명`);
  console.log(`   오류: ${errors}명`);
  console.log(`\n   ▶ 학생들이 다음에 로그인하면 NEW 로직 + 새 manualPoints로 동일 층수 표시됩니다.`);
  process.exit(0);
};

main().catch(e => { console.error(e); process.exit(1); });
