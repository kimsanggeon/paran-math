// 🔁 오답 정복 — 몰입관 웹앱(src/App.jsx의 buildConquestCards 등)과 '같은 규칙'의 사본.
//   · 카드 키 = 원시험 날짜|시험 순번|시험 종류|문제 번호 (양쪽이 같은 키를 만들어야 기록이 이어진다)
//   · 연속 2회 정답 → 정복, 정복 7일 뒤 확인 문제
//   ⚠️ 몰입관 웹앱 쪽 규칙이 바뀌면 여기도 같이 바꿔야 한다.
export const CONQUEST_TEST_TYPES = ['일일테스트', '주간테스트', '월말테스트'];
const STREAK_TO_WIN = 2;
const VERIFY_DAYS = 7;

export const kstDateStr = (d = new Date()) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const addDaysStr = (dateStr, n) => kstDateStr(new Date(dateStr + 'T03:00:00Z').getTime() + n * 86400000);
const conquestKey = (date, testIdx, testType, no) => `${date}|${testIdx}|${testType}|${no}`;
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, customTestName: s.customTestName, testAnswers: s.testAnswers, testErrorTypes: s.testErrorTypes, testScope: s.testScope }] : []),
  ...(s.tests || []),
];

function seeds(reportData) {
  const out = [];
  (reportData?.sessions || []).forEach((s) => {
    if (!s?.date) return;
    sessionTests(s).forEach((t, testIdx) => {
      if (!CONQUEST_TEST_TYPES.includes(t.testType)) return;
      (t.testAnswers || []).forEach((a, i) => {
        if (a !== false) return;
        out.push({
          key: conquestKey(s.date, testIdx, t.testType, i + 1),
          date: s.date, testType: t.testType, testName: t.customTestName || t.testType,
          scope: t.testScope || '', no: i + 1, firstErrorType: (t.testErrorTypes || [])[i] || '',
        });
      });
    });
  });
  return out;
}

function status(attempts, today) {
  let streak = 0;
  for (let i = attempts.length - 1; i >= 0; i -= 1) { if (attempts[i].result === 'right') streak += 1; else break; }
  let ever = false; let run = 0;
  attempts.forEach((a) => { if (a.result === 'right') { run += 1; if (run >= STREAK_TO_WIN) ever = true; } else run = 0; });
  if (streak < STREAK_TO_WIN) return { status: 'open', streak, relapsed: ever };
  const idx = attempts.length - streak + (STREAK_TO_WIN - 1);
  const conqueredAt = attempts[idx]?.date || attempts[attempts.length - 1].date;
  const verified = attempts.some((a) => a.date > conqueredAt);
  return { status: (!verified && today >= addDaysStr(conqueredAt, VERIFY_DAYS)) ? 'verify' : 'conquered', streak, conqueredAt };
}

// 재시험 대상 카드 목록 (open: 아직 정복 못 함, verify: 정복 후 7일 확인)
export function buildConquestCards(reportData, today = kstDateStr()) {
  const stored = new Map((reportData?.conquests || []).map((c) => [c.key, c]));
  return seeds(reportData).map((seed) => {
    const rec = stored.get(seed.key);
    const attempts = [
      { round: 1, date: seed.date, result: 'wrong', errorType: seed.firstErrorType },
      ...((rec?.attempts || []).map((a, i) => ({ ...a, round: i + 2 }))),
    ];
    return {
      ...seed, attempts, rounds: attempts.length,
      todayResult: attempts.find((a) => a.round > 1 && a.date === today)?.result || '',
      ...status(attempts, today),
    };
  });
}

// 채점 결과를 conquests[]에 반영 (같은 날은 덮어쓰기 — 하루 한 번만 푼다)
export function appendConquestAttempts(reportData, results, date = kstDateStr()) {
  const list = [...(reportData?.conquests || [])];
  const byKey = new Map(list.map((c, i) => [c.key, i]));
  results.forEach(({ key, result, errorType }) => {
    if (!key || (result !== 'right' && result !== 'wrong')) return;
    const attempt = { date, result, ...(result === 'wrong' && errorType ? { errorType } : {}) };
    const idx = byKey.get(key);
    if (idx === undefined) { list.push({ key, attempts: [attempt] }); byKey.set(key, list.length - 1); return; }
    const prev = list[idx].attempts || [];
    const sameDay = prev.findIndex((a) => a.date === date);
    list[idx] = { ...list[idx], attempts: sameDay >= 0 ? prev.map((a, i) => (i === sameDay ? attempt : a)) : [...prev, attempt] };
  });
  return list;
}

// 원시험별 묶기 (최근 시험 먼저)
export function groupCards(cards) {
  const m = new Map();
  cards.forEach((c) => {
    const k = `${c.date}|${c.testName}|${c.scope}`;
    if (!m.has(k)) m.set(k, { key: k, date: c.date, testName: c.testName, scope: c.scope, items: [] });
    m.get(k).items.push(c);
  });
  return [...m.values()].sort((a, b) => b.date.localeCompare(a.date)).map((g) => ({ ...g, items: g.items.sort((a, b) => a.no - b.no) }));
}
