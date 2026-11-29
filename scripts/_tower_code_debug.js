const kstDateStr = (d = new Date()) => {
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  return dt.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }); // 'sv-SE' → YYYY-MM-DD
};
const PENALTY_START_DATE = '2026-07-20';
const VACATION_PERIODS = [
  { start: '2026-07-29', end: '2026-08-01' }, // 여름 방학
];
const isVacationDate = (dateStr) => !!dateStr && VACATION_PERIODS.some(v => dateStr >= v.start && dateStr <= v.end);
const MONTHLY_USE_LIMITS = {
  'homework-exempt': { limit: 2, label: '숙제 면제권' },
  'retest-exempt':   { limit: 1, label: '재시험 면제권' },
  'ct-exempt':       { limit: 1, label: 'CT 면제권' },
  // 보유 면제권(티켓) 신청도 동일 한도 적용
  homework:          { limit: 2, label: '숙제 면제권' },
  retest:            { limit: 1, label: '재시험 면제권' },
  passEase:          { limit: 1, label: '일일테스트 통과 완화권' }, // 🆕 월 1회
};
const TICKET_MILESTONE_FLOORS = [30, 60, 90];
const MILESTONE_REWARDS = {
  10: { type: 'rest5min',         name: '휴식 5분 추가권',      icon: '☕', cost: 10, desc: '쉬는 시간 5분 추가' },
  20: { type: 'wrongnote-exempt', name: '오답노트 작성 면제권', icon: '📝', cost: 20, desc: '오답노트 1회 작성 면제' },
  30: { type: 'homework-exempt',  name: '숙제 면제권',          icon: '📚', cost: 30, desc: '숙제 1회 면제' },
  40: { type: 'retest-exempt',    name: '재시험 면제권',        icon: '🛡️', cost: 40, desc: '재시험 1회 면제' },
  50: { type: 'remedial-exempt',  name: '보충 면제권',          icon: '🎯', cost: 50, desc: '보충 1회 면제' },
  60: { type: 'ct-exempt',        name: 'CT 면제권',            icon: '✅', cost: 60, desc: '체킹테스트 1회 면제' },
};
function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, treeBonus: 0, lessonBonus: 0, baselineAdjustment: 0 };
  // 🆕 사용한 마일스톤 보상의 층수 차감 (음수)
  //    rewards 배열의 used + 내구 원장(usedMilestones) 합집합 기준 — 마일스톤별 1회 차감.
  //    (stale 저장으로 rewards가 유실·재발급돼도 usedMilestones 원장이 차감을 보존)
  //    🆕 단, 원장이 '거절(되돌리기)'한 사용은 제외한다. 사용 기록은 유실 방지를 위해
  //       배열에서 지우지 않고 revokedAt 표식만 남기므로, 차감 계산에서 걸러 준다.
  //       (예전엔 배열에서 지웠는데, 병합이 union이라 다른 기기 저장 한 번에 되살아났다)
  const revokedMs = new Set(
    (student.tower?.usedMilestones || []).filter(u => u && u.revokedAt).map(u => u.m)
  );
  const usedRewards = (student.tower?.rewards || [])
    .filter(r => r.status === 'used' && !r.restoredAt && !revokedMs.has(r.earnedFromMilestone));
  const usedByMilestone = new Map();
  usedRewards.forEach(r => { if (!usedByMilestone.has(r.earnedFromMilestone)) usedByMilestone.set(r.earnedFromMilestone, Number(r.floorCost) || 0); });
  (student.tower?.usedMilestones || []).forEach(u => {
    if (u?.revokedAt) return; // 되돌린 사용은 차감하지 않음
    if (!usedByMilestone.has(u.m)) usedByMilestone.set(u.m, Number(u.floorCost) || 0);
  });
  bd.rewardSpent = -[...usedByMilestone.values()].reduce((sum, c) => sum + c, 0);
  // 🆕 미스터리 박스 누적 층수 보너스
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  // 🆕 몰입의 나무 완성(100회) 누적 층수 보너스 — 정원 1그루당 +5층
  bd.treeBonus = Number(student.tower?.treeBonus) || 0;
  // 🆕 수업체크 앱 — 질문·설명발표 1회당 +0.3층 (수업체크가 학생 문서 tower.lessonCheckBonus에 합산 기록)
  bd.lessonBonus = Number(student.tower?.lessonCheckBonus) || 0;
  // 🆕 시스템 baseline 조정 (음수) — 이전 revert 스크립트로 설정된 기준선, 학생에게 안 보임
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;
  // 🆕 층수 변화 일지 — 학생에게 '왜 올랐고 왜 내렸는지'를 날짜별로 보여 주기 위한 항목 로그
  //    [{ date:'YYYY-MM-DD', amount:+0.5, reason:'일일테스트 통과', cat:'test' }]
  const events = [];
  const log = (date, amount, reason, cat) => { if (date && amount) events.push({ date: String(date).slice(0, 10), amount, reason, cat }); };
  usedRewards.forEach(r => log(r.usedAt || r.usedSessionDate, -(Number(r.floorCost) || 0), `${r.name || MONTHLY_USE_LIMITS[r.type]?.label || r.type || '보상'} 사용 (${r.earnedFromMilestone}층 보상)`, 'reward'));
  (student.tower?.pointHistory || []).forEach(h => log(h.date, Number(h.amount) || 0, h.reason || '선생님 포인트', 'manual'));
  (student.tower?.bonusLog || []).forEach(h => log(h.date, Number(h.amount) || 0, h.reason || '보너스', h.cat || 'bonus'));
  // 수업체크 질문·설명발표 보너스 — 수업체크 앱이 날짜별로 남긴 맵 { 'YYYY-MM-DD': { floors, question, explain } }
  Object.entries(student.tower?.lessonCheckBonusByDate || {}).forEach(([d, v]) => {
    const f = Number(typeof v === 'object' ? v.floors : v) || 0;
    if (!f) return;
    const q = Number(v?.question) || 0, x = Number(v?.explain) || 0;
    log(d, f, `수업체크 — 질문 ${q}회${x ? ` · 설명·발표 ${x}회` : ''} (+0.3층/회)`, 'lesson');
  });
  const result = { floor: 0, breakdown: bd, defenseStatus: 'safe', lastDefenseDate: null, defenseStreak: 0, milestones: [], unclaimedMilestones: [], events };
  if (!reportData?.sessions || reportData.sessions.length === 0) {
    // 숙제+수동 포인트는 세션 없어도 계산
    const hw = student.homework || [];
    hw.filter(h => h.completed).forEach(() => { bd.homework += 0.3; });
    const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7*86400000));
    if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;
    bd.manualPoints = student.tower?.manualPoints || 0;
    // 🆕 세션이 없어도 박스 보너스·보상 사용 차감·기준선 조정은 본 계산과 같은 규칙으로 반영
    //    (예전엔 셋을 빼먹어, 보고서가 비어 있는 학생의 층수가 화면마다 달랐다)
    result.floor = Math.max(0, Math.round((bd.homework + bd.manualPoints + bd.treeBonus + bd.mysteryBonus + bd.lessonBonus + bd.rewardSpent + bd.baselineAdjustment) * 2) / 2);
    result.milestones = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].filter(m => result.floor >= m);
    return result;
  }

  const passThreshold = reportData.passThreshold ?? 5;
  // ★ 4월 1일 이후 세션만 계산 (몰입의 탑은 2026년 4월부터 시작)
  const TOWER_START_DATE = '2026-04-01';
  const sessions = [...reportData.sessions]
    .filter(s => (s.date || '') >= TOWER_START_DATE)
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let consecutiveCorrect = 0;
  let consecutiveHwMiss = 0;
  // ★ 학습 태도 방어 실패 누적 카운트 (방어 상태 최종 판정에 활용)
  let recentLowAttitudeCount = 0;
  let recentVeryLowAttitudeCount = 0;
  // 🆕 근성 트래킹: 같은 단원 반복 응시 + 점수 향상 감지
  const unitBestPct = {}; // { scope: bestPct }
  const scopeAttemptCount = {}; // { scope: 응시횟수 }
  // 🆕 연속 미통과 추적 — 3회+ → 벌칙 30문제, 5회+ → 보충 안내
  let consecutiveTestFails = 0;
  const penaltyEvents = []; // [{ type: '30problems' | 'remedial', sessionDate, consecutiveCount, testType }]

  // ★ 승인된 면제권 — 패널티 면제용 (숙제/재시험 모두 sessionDate 기준)
  const approvedTickets = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const homeworkExemptDates = new Set(approvedTickets.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const retestExemptDates = new Set(approvedTickets.filter(r => r.type === 'retest').map(r => r.sessionDate));
  // 🆕 보고서 세션에 직접 찍힌 숙제 면제(homeworkExempt)도 인정 — 탑 보상(마일스톤) 숙제 면제권은
  //    승인 시 세션에만 표시되고 ticketRequests엔 남지 않아, 재시험(testExempt)과 달리 숙제 벌점이
  //    그대로 깎이고 있었다. 재시험과 같은 규칙으로 맞춘다.
  //    ※ 만점 자동 면제(상장)와 같은 플래그를 쓰므로, 사유에 '면제권'이 적힌 회차만 인정한다.
  (reportData.sessions || []).forEach(s => { if (s?.homeworkExempt === true && s.date && /면제권/.test(String(s.homeworkExemptReason || ''))) homeworkExemptDates.add(s.date); });
  // 🆕 일일테스트 통과 완화권 — 승인된 날짜의 '일일테스트'만 통과 기준을 1개 더 허용
  //    (원래 5개까지 통과 → 6개 틀려도 통과 인정). 다른 시험 종류에는 적용되지 않는다.
  const passEaseDates = new Set(approvedTickets.filter(r => r.type === 'pass-ease').map(r => r.sessionDate));

  sessions.forEach(session => {
    const tests = [
      ...(session.testType ? [{ testType: session.testType, testAnswers: session.testAnswers, difficulty: session.difficulty, checkingLevel: session.checkingLevel, testScore: session.testScore, testTotal: session.testTotal, testRank: session.testRank, testRankTotal: session.testRankTotal }] : []),
      ...(session.tests || [])
    ];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      if (test.fromLessonCheck) return; // 수업체크에서 가져온 시험은 아래 lessonCheckTestsByDate로 한 번만 계산
      const answers = test.testAnswers || [];
      const wrong = answers.filter(a => a === false).length;
      const correct = answers.filter(a => a === true).length;
      const total = answers.filter(a => a !== null && a !== undefined).length;
      // 🆕 통과 완화권이 승인된 날짜의 일일테스트는 기준 +1 (5개 → 6개까지 통과)
      const effThreshold = (test.testType === '일일테스트' && passEaseDates.has(session.date))
        ? passThreshold + 1
        : passThreshold;
      const passed = total > 0 ? wrong <= effThreshold : false;

      // ── 체킹누적테스트 (단계별) ──
      if (test.testType === '체킹누적테스트' && passed) {
        const lv = test.checkingLevel || '';
        const pts = lv === 'C' ? 1 : lv === 'B' ? 0.5 : 0.2;
        bd.checking += pts; log(session.date, pts, `체킹누적테스트 ${lv || ''}단계 통과`, 'test');
      }
      // ── 정기고사 (등수 기반) ──
      else if (test.testType === '정기고사') {
        const rank = parseInt(test.testRank) || 999;
        const pts = rank <= 10 ? 10 : rank <= 20 ? 7 : rank <= 30 ? 5 : rank <= 50 ? 3 : 0;
        if (pts) { bd.exam += pts; log(session.date, pts, `정기고사 ${rank}등`, 'exam'); }
      }
      // ── 성취도평가 (70점 이상) ──
      else if (test.testType === '성취도평가') {
        const score = parseFloat(test.testScore) || 0;
        const testTotal = parseFloat(test.testTotal) || 100;
        const pct = (score / testTotal) * 100;
        if (pct >= 70) { bd.exam += 2; log(session.date, 2, `성취도평가 ${Math.round(pct)}점`, 'exam'); }
      }
      // ── 🆕 월말테스트 (점수 기반 종합 시험 — 100점 만점 환산 점수로 평가) ──
      //    일일/주간 방어 패널티·벌칙 대상 아님(종합 시험). 환산 점수 구간별 층수 기여.
      //    60~70 미만 +3 / 70~80 미만 +5 / 80~90 미만 +10 / 90 이상 +20
      else if (test.testType === '월말테스트') {
        const score = parseFloat(test.testScore) || 0;
        const testTotal = parseFloat(test.testTotal) || 0;
        const pct = testTotal > 0 ? (score / testTotal) * 100 : 0;
        const pts = pct >= 90 ? 20 : pct >= 80 ? 10 : pct >= 70 ? 5 : pct >= 60 ? 3 : 0;
        if (pts) { bd.exam += pts; log(session.date, pts, `월말테스트 ${Math.round(pct)}점`, 'exam'); }
      }
      // ── 일반 시험 (일일/주간/심화) ──
      else if (total > 0) {
        if (passed) {
          const pts = (test.difficulty === 'highest' || test.difficulty === 'high') ? 2 : test.testType === '주간테스트' ? 1 : 0.5;
          bd.test += pts; log(session.date, pts, `${test.testType} 통과 (오답 ${wrong}개)`, 'test');
          // 🆕 통과 시 연속 미통과 카운터 리셋
          if (test.testType === '주간테스트' || test.testType === '일일테스트') {
            consecutiveTestFails = 0;
          }
        } else {
          // ★ 미통과 패널티 (완화 적용): 주간 -1.0, 일일 -0.7
          //    🛡️ 재시험 면제권 승인된 날짜의 시험은 패널티 면제 (session 또는 ticket 기반)
          const isRetestExempt = retestExemptDates.has(session.date) || session.testExempt === true;
          if (!isRetestExempt) {
            if (test.testType === '주간테스트') { bd.defense -= 1.0; log(session.date, -1.0, `주간테스트 미통과 (오답 ${wrong}개)`, 'defense'); }
            else if (test.testType === '일일테스트') { bd.defense -= 0.7; log(session.date, -0.7, `일일테스트 미통과 (오답 ${wrong}개)`, 'defense'); }
            // 🆕 연속 미통과 카운트 (난이도 무관) → 3회+: 벌칙 30문제, 5회+: 보충
            if (test.testType === '주간테스트' || test.testType === '일일테스트') {
              consecutiveTestFails++;
              // 🆕 PENALTY_START_DATE 이후 수업분만 벌칙 생성 (연속 카운트는 그대로 이어감)
              const penaltyActive = (session.date || '') >= PENALTY_START_DATE;
              if (consecutiveTestFails === 3 && penaltyActive) {
                penaltyEvents.push({ type: '30problems', sessionDate: session.date, consecutiveCount: 3, testType: test.testType });
              } else if (consecutiveTestFails === 5 && penaltyActive) {
                penaltyEvents.push({ type: 'remedial', sessionDate: session.date, consecutiveCount: 5, testType: test.testType });
              }
            }
          }
        }
      }

      // ── 연속 정답 콤보 보너스 ──
      answers.forEach(a => {
        if (a === true) { consecutiveCorrect++; if (consecutiveCorrect >= 5) { bd.combo += 0.5; log(session.date, 0.5, '5문제 연속 정답 콤보', 'combo'); consecutiveCorrect = 0; } }
        else if (a === false) { consecutiveCorrect = 0; }
      });

      // 🆕 참여/근성 보상은 난이도 '중'·'중하'만 적용 (medium / medium-low)
      const isMidDifficulty = test.difficulty === 'medium' || test.difficulty === 'medium-low';
      const isRegularTest = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가' && test.testType !== '월말테스트';

      // 🆕 참여 보상 — 시험 응시 시 +0.1 (난이도 '중'·'중하'만, 통과 여부 무관)
      if (total > 0 && isMidDifficulty && isRegularTest) {
        bd.participation += 0.1; log(session.date, 0.1, `${test.testType} 응시 (참여)`, 'participation');
      }

      // 🆕 근성 보너스 — 점수 향상 감지 (같은 단원에서 +10점 이상 향상, 난이도 '중'·'중하'만)
      const scope = test.testScope || '';
      if (scope && total > 0 && isMidDifficulty && isRegularTest) {
        const pct = Math.round((answers.filter(a => a === true).length / total) * 100);
        const prevBest = unitBestPct[scope] || 0;
        if (prevBest > 0 && pct >= prevBest + 10) {
          bd.grit += 0.5; log(session.date, 0.5, `${scope} 점수 향상 (+${pct - prevBest}점)`, 'grit'); // 점수 +10점 이상 성장
        }
        unitBestPct[scope] = Math.max(prevBest, pct);
        scopeAttemptCount[scope] = (scopeAttemptCount[scope] || 0) + 1;
      }
    });

    // ── 학습 태도 (5단계 보상/패널티 — 사용자 정의) ──
    // 평균 ≥4: +5점 / 3.5~3.99: +2.5점 / 3~3.49: 0점 / 2.6~2.99: -1점 / ≤2.5: -2.5점
    // 수업체크 연동 태도값은 음수(−1·−2·−3 패널티)일 수 있다 — 0/미입력만 제외하고 음수는 평균에 포함
    const attScores = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => typeof v === 'number' && v !== 0);
    if (attScores.length >= 3) {
      const avg = attScores.reduce((s, v) => s + v, 0) / attScores.length;
      const avgTxt = `학습 태도 평균 ${avg.toFixed(1)}`;
      if (avg >= 4) {
        bd.attitude += 5; log(session.date, 5, `${avgTxt} (최우수)`, 'attitude'); // 최우수 태도
      } else if (avg >= 3.5) {
        bd.attitude += 2.5; log(session.date, 2.5, `${avgTxt} (우수)`, 'attitude'); // 우수 태도
      } else if (avg >= 3) {
        // 보통 — 가감 없음
      } else if (avg > 2.5) {
        bd.defense -= 1; log(session.date, -1, `${avgTxt} (낮음)`, 'defense'); // 낮음 (2.6~2.99)
        recentLowAttitudeCount++;
      } else {
        bd.defense -= 2.5; log(session.date, -2.5, `${avgTxt} (매우 낮음)`, 'defense'); // 매우 낮음 (≤2.5)
        recentLowAttitudeCount++;
        recentVeryLowAttitudeCount++;
      }
    }

    // ── 자습 시간 (인증 기반) ──
    const studyMin = parseInt(session.studyTime) || 0;
    if (studyMin >= 60) { bd.studyTime += 0.5; log(session.date, 0.5, `자습 ${studyMin}분`, 'study'); }
    else if (studyMin >= 30) { bd.studyTime += 0.3; log(session.date, 0.3, `자습 ${studyMin}분`, 'study'); }
  });

  // ── 🧾 수업체크 테스트 점수 (수업체크 앱이 날짜별로 남긴 결과) ──
  //    같은 날짜 보고서 회차에 같은 종류 시험이 채점판(문항별 O/X)으로 이미 있으면 그쪽을 쓰고 여기서는 건너뛴다.
  //    통과 판정: 선생님이 누른 통과/재시험이 있으면 그대로, 없으면 오답 수 ≤ 통과 기준(기본 5개).
  const LC_TYPE = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', achievement: '성취도평가' };
  const LC_DIFF = { '최상': 'highest', '상': 'high', '중': 'medium', '중하': 'medium-low' };
  Object.entries(student.tower?.lessonCheckTestsByDate || {}).forEach(([date, list]) => {
    if (!Array.isArray(list) || date < TOWER_START_DATE) return;
    const sess = sessions.find(s => s.date === date);
    const reportHas = (type) => !!sess && [
      ...(sess.testType ? [{ testType: sess.testType, testAnswers: sess.testAnswers }] : []), ...(sess.tests || []),
    ].some(t => t.testType === type && !t.fromLessonCheck && (t.testAnswers || []).some(a => a === true || a === false));
    list.forEach(t => {
      const type = LC_TYPE[t.k]; if (!type || !(t.total > 0) || reportHas(type)) return;
      const wrong = Math.max(0, t.total - t.correct);
      const pct = t.total ? (t.correct / t.total) * 100 : 0;
      const diff = LC_DIFF[t.difficulty] || (type === '월말테스트' ? 'highest' : '');
      if (type === '월말테스트') {
        const pts = pct >= 90 ? 20 : pct >= 80 ? 10 : pct >= 70 ? 5 : pct >= 60 ? 3 : 0;
        if (pts) { bd.exam += pts; log(date, pts, `월말테스트 ${Math.round(pct)}점 (수업체크)`, 'exam'); }
        return;
      }
      if (type === '성취도평가') { if (pct >= 70) { bd.exam += 2; log(date, 2, `성취도평가 ${Math.round(pct)}점 (수업체크)`, 'exam'); } return; }
      const eff = (type === '일일테스트' && passEaseDates.has(date)) ? passThreshold + 1 : passThreshold;
      const passed = t.result === 'pass' ? true : t.result === 'retry' ? false : wrong <= eff;
      if (passed) {
        const pts = (diff === 'highest' || diff === 'high') ? 2 : type === '주간테스트' ? 1 : 0.5;
        bd.test += pts; log(date, pts, `${type} 통과 (${t.correct}/${t.total}, 수업체크)`, 'test');
        consecutiveTestFails = 0;
      } else if (!(retestExemptDates.has(date))) {
        const pen = type === '주간테스트' ? -1.0 : -0.7;
        bd.defense += pen; log(date, pen, `${type} 미통과 (${t.correct}/${t.total}, 수업체크)`, 'defense');
      }
      if (diff === 'medium' || diff === 'medium-low') { bd.participation += 0.1; log(date, 0.1, `${type} 응시 (참여)`, 'participation'); }
    });
  });

  // ── 숙제 (보상 + 패널티) ──
  const hw = student.homework || [];
  hw.forEach(h => {
    if (h.completed) {
      bd.homework += 0.3; log(h.completedAt || h.dueDate, 0.3, `숙제 완료${h.title ? ` — ${h.title}` : ''}`, 'homework');
      consecutiveHwMiss = 0;
    } else if (h.dueDate && (homeworkExemptDates.has(h.dueDate) || isVacationDate(h.dueDate) || isNoClassDay(h.dueDate))) {
      // 🎯 숙제 면제권 승인된 날짜 · 🏖️ 방학 기간 마감 숙제는 패널티 면제, 연속 카운트도 리셋
      consecutiveHwMiss = 0;
    } else {
      bd.defense -= 0.5; log(h.dueDate, -0.5, `숙제 미완료${h.title ? ` — ${h.title}` : ''}`, 'defense'); // 숙제 1회 미완료 (강화: -0.3 → -0.5)
      consecutiveHwMiss++;
      if (consecutiveHwMiss >= 2) { bd.defense -= 1.0; log(h.dueDate, -1.0, `숙제 ${consecutiveHwMiss}회 연속 미완료`, 'defense'); } // 연속 미완료 시 추가 -1.0 (합계 -1.5, 강화: -0.7 → -1.0)
    }
  });
  // 주간 숙제 전부 완료 보너스
  const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7*86400000));
  if (recentHw.length >= 2 && recentHw.every(h => h.completed)) { bd.homework += 1; log(kstDateStr(), 1, '이번 주 숙제 전부 완료 보너스', 'homework'); }

  // ── 방어 체크 (최근 7일 일일/주간테스트) ──
  // ★ 일일테스트도 주간테스트와 동일하게 방어 체크에 포함
  const today = new Date();
  const weekAgo = kstDateStr(today.getTime() - 7*86400000);
  const recentDefenseTests = [];
  sessions.filter(s => (s.date || '') >= weekAgo).forEach(s => {
    const tt = [
      ...(s.testType === '주간테스트' || s.testType === '일일테스트' ? [s] : []),
      ...(s.tests || []).filter(t => t.testType === '주간테스트' || t.testType === '일일테스트'),
    ];
    tt.forEach(t => {
      if (t.testAnswers?.length > 0) {
        const wrong = t.testAnswers.filter(a => a === false).length;
        recentDefenseTests.push({ passed: wrong <= passThreshold, date: s.date, type: t.testType });
      }
    });
  });
  // ★ 방어 상태 판정 (UI 배지용) — 각 회차 미통과 차감은 위 테스트 루프에서 이미 처리됨.
  //    여기서는 중복 차감 없이 최근 7일 통과 여부로 상태만 결정.
  if (recentDefenseTests.length > 0) {
    const anyPassed = recentDefenseTests.some(t => t.passed);
    if (anyPassed) {
      result.defenseStatus = 'safe';
      result.lastDefenseDate = recentDefenseTests.filter(t => t.passed).pop()?.date;
      result.defenseStreak = (student.tower?.defenseStreak || 0) + 1;
    } else {
      result.defenseStatus = 'failed';
    }
  } else { result.defenseStatus = 'pending'; }

  // ★ 학습 태도 누적 실패도 방어 실패에 반영 (테스트 통과 여부와 별개로)
  // 매우 낮음(2 이하) 1회 이상 OR 낮음(3 이하) 2회 이상 → 방어 실패
  if (recentVeryLowAttitudeCount >= 1 || recentLowAttitudeCount >= 2) {
    result.defenseStatus = 'failed';
    if (result.defenseStreak) result.defenseStreak = 0; // 연속 방어 카운트 초기화
  }

  // 🆕 연속 응시 보너스 — 같은 단원 3회+ 반복 도전 (끈기)
  Object.entries(scopeAttemptCount).forEach(([scope, cnt]) => {
    if (cnt >= 5) { bd.grit += 1.5; log(kstDateStr(), 1.5, `${scope} 5회 이상 도전 (끈기)`, 'grit'); }
    else if (cnt >= 3) { bd.grit += 1.0; log(kstDateStr(), 1.0, `${scope} 3회 이상 도전 (끈기)`, 'grit'); }
  });

  // ── 선생님 수동 몰입 포인트 ──
  bd.manualPoints = student.tower?.manualPoints || 0;
  // ── 선생님 수동 방어 조정 ──
  //   defenseOverride: 절대값으로 덮어쓰기 (계산된 모든 방어값 무시 → 예: -10으로 고정)
  //   manualDefense: 가산 (기존 계산에 더하기)
  //   둘 다 있으면 defenseOverride 우선
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) {
    bd.defense = Number(student.tower.defenseOverride) || 0;
  } else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) {
    bd.defense += Number(student.tower.manualDefense) || 0;
  }

  // ── 최종 층수 계산 (rewardSpent, mysteryBonus, treeBonus, baselineAdjustment 모두 포함) ──
  result.floor = Math.max(0, Math.round((bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.treeBonus + bd.lessonBonus + bd.baselineAdjustment) * 2) / 2);

  // ── 마일스톤 달성 체크 (10층 단위 — 달성 배지 표시용) ──
  const milestoneFloors = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  result.milestones = milestoneFloors.filter(m => result.floor >= m);

  // ── 보유 면제권(숙제/재시험) 지급 마일스톤 — 🆕 30층 단위로 강화 (기존 10층마다 → 30/60/90층) ──
  //    ※ 몰입의 탑 '탑 보상'(휴식·오답노트·CT 등, MILESTONE_REWARDS)은 별도 체계로 영향 없음
  const claimedMilestones = student.tower?.claimedMilestones || [];
  result.unclaimedMilestones = TICKET_MILESTONE_FLOORS.filter(m => result.floor >= m && !claimedMilestones.includes(m));

  // ── 점령자 보상 (가장 높은 학생에게만) ──
  result.isConqueror = false; // 호출하는 쪽에서 전체 학생 비교 후 설정

  // 🆕 연속 미통과 페널티 이벤트 + 현재 연속 카운트 노출
  result.penaltyEvents = penaltyEvents;
  result.consecutiveTestFails = consecutiveTestFails;

  return result;
}
