// ─────────────────────────────────────────────────────────────
// 몰입관 수업체크 — 체크 항목 정의 (단일 소스)
// 항목·라벨·기준을 바꾸려면 이 파일만 수정하면 앱 전체에 반영됩니다.
// ─────────────────────────────────────────────────────────────

export const PHASES = [
  { id: 'arrival', label: '입실 체크', hint: '수업 시작 5분' },
  { id: 'live', label: '수업 중', hint: '탭 한 번 기록' },
  { id: 'wrap', label: '마무리', hint: '종료 5분 전' },
  { id: 'report', label: '리포트', hint: '요약·학부모 안내' },
];

// ① 입실 체크 ───────────────────────────────────────────────
export const ATTENDANCE = [
  { v: 'present', label: '출석', tone: 'good' },
  { v: 'late', label: '지각', tone: 'warn' },
  { v: 'absent', label: '결석', tone: 'bad' },
  { v: 'early', label: '조퇴', tone: 'warn' },
];

// 완료 → 미지참 순. 'mostly'(약간 미완료)는 거의 다 했지만 일부 남은 경우,
// 'partial'(일부 완료)은 절반 안팎만 해온 경우입니다.
// penalty: 숙제 상태에 따라 자동으로 붙는 보충 시간(분)
// 2026-10-21: '약간 미완료·일부 완료' 대신 해 온 비율(90~30%)을 바로 고른다. 저장은 status 'partial' + percent.
//   예전 기록의 'mostly'(약간 미완료)는 80% 로, percent 없는 'partial' 은 50% 로 본다.
//   보충: 안 한 10% 당 1분 (90% → 1분 … 30% → 7분), 미완료·미지참 10분 — lib/logic.js homeworkPenalty
export const HOMEWORK = [
  { v: 'done', label: '완료', tone: 'good', penalty: 0 },
  { v: 'mostly', label: '80% 완료', tone: 'warn', penalty: 2, legacyPercent: 80 },
  { v: 'partial', label: '일부 완료', tone: 'warn', penalty: 5, legacyPercent: 50 },
  { v: 'undone', label: '미완료', tone: 'bad', penalty: 10 },
  { v: 'missing', label: '미지참', tone: 'bad', penalty: 10 },
];
// 해 온 양(percent) = 숙제 중 '한' 비율 — 내림차순 버튼. 90~70 노랑(warn) · 60~30 주황(amber)
export const HOMEWORK_PERCENTS = [90, 80, 70, 60, 50, 30];
export const homeworkPercentTone = (p) => (p >= 70 ? 'warn' : 'amber');
export const HOMEWORK_PARTIAL = ['mostly', 'partial']; // 비율이 있는 상태
// 숙제 오답 수정(n개 중 m개)과 오답노트 다시 풀기는 '수업 중' 단계에서 기록합니다.

// 숙제의 "질" — 했는지보다 어떻게 했는지
// 풀이과정은 3단계, 나머지는 확인 여부만 체크
// penalty: 풀이과정이 미흡할 때 자동으로 붙는 벌칙 보충 시간(분)
export const HOMEWORK_PROCESS = [
  { v: 'enough', label: '충분', tone: 'good', penalty: 0 },
  { v: 'weak', label: '약간 미흡', tone: 'warn', penalty: 3 },
  { v: 'poor', label: '많이 미흡', tone: 'bad', penalty: 7 },
];
// 📝 논서술형 숙제 — 푼 개수/전체 개수 + 풀이의 질 (입실 체크)
export const ESSAY_PROCESS = [
  { v: 'enough', label: '풀이 충분', tone: 'good' },
  { v: 'weak', label: '약간 미흡', tone: 'warn' },
  { v: 'partial', label: '일부 미흡', tone: 'warn' },
  { v: 'poor', label: '완전 미흡', tone: 'bad' },
];
// 일일·주간테스트 결과
export const TEST_RESULT = [
  { v: 'pass', label: '통과', tone: 'good' },
  { v: 'retry', label: '재시험', tone: 'bad' },
];
export const HOMEWORK_QUALITY = [
  { k: 'selfGrade', label: '자체채점' },
  { k: 'markWrong', label: '오답표시' },
];

// 3단계 학습법 연계: 개념노트 → 오답노트 → 백지 테스트
export const WRONG_NOTE = [
  { v: 'good', label: '정리완료', tone: 'good' },
  { v: 'partial', label: '일부 미완료', tone: 'warn' },
  { v: 'weak', label: '미흡', tone: 'warn' },
  { v: 'none', label: '미작성', tone: 'bad', penalty: 5 }, // 📓 오답노트를 작성하지 않음 → 보충 +5분 (2026-10-19)
];
// 📓 오답노트 '안 푼 개수' 누적 — 시행일부터, 20개가 쌓일 때마다 보충 30분. 보충이 부과된 날 이후 0부터 다시 센다 (2026-10-19)
export const WN_BACKLOG_START = '2026-10-19';
export const WN_BACKLOG_LIMIT = 20;
export const WN_BACKLOG_PENALTY = 30;
export const WN_BACKLOG_WARN = 15; // 이 개수부터 카드에 경고
// 개수 체크 버튼은 최대 10개까지 펼칩니다. 그보다 많으면 ± 버튼으로 바뀝니다.
export const COUNT_BUTTON_MAX = 10;

// 테스트별 오답 수정 — 필요한 테스트만 골라서 체크합니다.
export const TEST_TYPES = [
  { k: 'daily', label: '일일테스트', short: '일일' },
  { k: 'weekly', label: '주간테스트', short: '주간' },
  { k: 'monthly', label: '월말테스트', short: '월말' },
  { k: 'cumulative', label: '누적체킹테스트', short: '누적체킹' },
  { k: 'mock', label: '일요모의고사', short: '일요모의' },
  { k: 'exam', label: '정기고사', short: '정기' },
  { k: 'achievement', label: '성취도평가', short: '성취도' },
  { k: 'etc', label: '기타', short: '기타' },
];
export const emptyTest = () => ({ status: null, total: 0, done: 0 });

// ── 테스트 점수 (수업 중) ────────────────────────────────
// 문항 수와 정답 수를 넣으면 100점 만점으로 균등 배점해 점수를 계산합니다.
// parts: 한 테스트를 여러 파트로 나눌 때 (누적체킹테스트 A·B·C)
// groups: 구간마다 날짜가 다르고 그 안에 여러 회차가 있을 때 (일요모의고사 1~4회 …)
const ONE = [{ k: 'main', label: '전체' }];
// 난이도 — 몰입관 웹앱 학습 보고서와 같은 표기 (최상·상·중·중하)
export const DIFFICULTY = [
  { v: '최상', label: '최상', tone: 'bad' },
  { v: '상', label: '상', tone: 'warn' },
  { v: '중', label: '중', tone: 'ink' },
  { v: '중하', label: '중하', tone: 'good' },
];
// difficulty: 'choose' = 선생님이 고름 / '최상' 등 문자열 = 그 값으로 고정 표시
export const SCORE_TESTS = [
  // result: 통과/재시험 체크 + 통과 시 다음 시험 범위 안내
  { k: 'daily', label: '일일테스트', short: '일일', parts: ONE, difficulty: 'choose', result: true },
  { k: 'weekly', label: '주간테스트', short: '주간', parts: ONE, difficulty: 'choose', result: true },
  { k: 'monthly', label: '월말테스트', short: '월말', parts: ONE, difficulty: '최상' },
  { k: 'cumulative', label: '누적체킹테스트', short: '누적체킹', parts: [{ k: 'A', label: 'A' }, { k: 'B', label: 'B' }, { k: 'C', label: 'C' }] },
  {
    k: 'mock',
    label: '일요모의고사',
    short: '일요모의',
    groups: [
      { k: 'r1_4', label: '1~4회', rounds: ['1회', '2회', '3회', '4회'] },
      { k: 'r5_8', label: '5~8회', rounds: ['5회', '6회', '7회', '8회'] },
      { k: 'r9_12', label: '9~12회', rounds: ['9회', '10회', '11회', '12회'] },
    ],
  },
  { k: 'exam', label: '정기고사', short: '정기', parts: ONE, difficulty: '최상' },
  { k: 'achievement', label: '성취도평가', short: '성취도', parts: ONE },
  { k: 'blank', label: '백지테스트', short: '백지', parts: ONE, scoreOnly: true, stages: true }, // stages: 1단계·2단계 점수를 따로 적고 합계를 자동 계산 (2026-11-12) — // 📝 2026-10-22 — 점수/100 으로 바로 입력 (parts.main = { total: 100, correct: 점수 }). 몰입관 웹앱 보고서 시험에도 연동
  { k: 'retest', label: '오답 테스트', short: '오답', parts: ONE, conquest: true, sourceDate: true }, // 실제 시험일(원시험) + 응시일 // 🔁 몰입관 웹앱 오답 정복과 연동 (채점판에서 자동 입력)
  { k: 'etc', label: '기타', short: '기타', parts: ONE },
];

// date: 그 파트·회차를 실제로 응시한 날 (수업일이 아닐 수도 있어 따로 둡니다)
export const emptyScorePart = () => ({ total: 0, correct: 0, date: '' });
export function emptyScoreEntry(cfg) {
  if (cfg.groups) {
    return {
      scope: '', // 📝 시험 범위 (선생님이 직접 적는다)
      groups: Object.fromEntries(cfg.groups.map((g) => [g.k, {
        date: '', // 구간별 시행 날짜 (수업 날짜와 별개)
        rounds: Object.fromEntries(g.rounds.map((r) => [r, emptyScorePart()])),
      }])),
    };
  }
  return {
    date: '', // 시행 날짜 (오답 테스트에서는 '응시일')
    scope: '', // 📝 시험 범위 (선생님이 직접 적는다)
    ...(cfg.difficulty ? { difficulty: cfg.difficulty === 'choose' ? '' : cfg.difficulty } : {}),
    ...(cfg.sourceDate ? { sourceDate: '' } : {}), // 오답 테스트: 원래 시험을 본 날
    ...(cfg.result ? { result: '', nextScope: '' } : {}), // 통과(pass)/재시험(retry) · 통과 시 다음 시험 범위
    parts: Object.fromEntries(cfg.parts.map((p) => [p.k, emptyScorePart()])),
  };
}

export const MATERIALS = [
  { k: 'textbook', label: '교재' },
  { k: 'wrongNote', label: '오답노트' },
];

// ── 반 편성 ──────────────────────────────────────────────
export const GRADES = ['초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2', '고3'];
export const WEEKDAYS = [
  { k: 'mon', label: '월' }, { k: 'tue', label: '화' }, { k: 'wed', label: '수' },
  { k: 'thu', label: '목' }, { k: 'fri', label: '금' }, { k: 'sat', label: '토' }, { k: 'sun', label: '일' },
];

// ② 수업 중 ────────────────────────────────────────────────
export const FOCUS_LEVELS = [1, 2, 3, 4, 5]; // 몰입도 1~5
export const FOCUS_LABEL = { 1: '이탈', 2: '산만', 3: '보통', 4: '집중', 5: '몰입' };

export const START_SPEED = [
  { v: 'quick', label: '즉시 착수', tone: 'good' },
  { v: 'slow', label: '착수 지연', tone: 'warn' },
];

// 수업 중 작성하는 노트 — 완료 여부만 체크
export const DONE_UNDONE = [
  { v: 'done', label: '완료', tone: 'good' },
  { v: 'partial', label: '일부', tone: 'warn' },
  { v: 'undone', label: '미완료', tone: 'bad' },
];
export const LIVE_NOTES = [
  { k: 'conceptNote', label: '개념노트' },
  { k: 'blankNote', label: '백지테스트' },
];

// 탭하면 +1 되는 카운터.
// sign: '+' 긍정 행동 / '-' 교정이 필요한 행동 / 'n' 중립(자리 비움 — 잘못은 아니지만 흐름이 끊김)
// penalty: 1회당 자동으로 붙는 보충 시간(분) — 교정 행동(−)에만 (2026-10-11: 3분 → 2분, 착수 지연 추가)
// credit:  1회당 '그날 태도 보충'을 줄이는 분 — 능동 행동(+)에만. 하루 합산 PARTICIPATION_CREDIT_MAX 분까지, 태도 보충이 0분 아래로는 안 내려간다
// tower:   1회당 몰입의 탑 층수(+) — 능동 행동(+)에만 (몰입관 웹앱 탑 계산에 합산됨)
export const PARTICIPATION_CREDIT_MAX = 3;
export const COUNTERS = [
  { k: 'question', label: '질문', sign: '+', tower: 0.3, credit: 1 },
  { k: 'explain', label: '설명·발표', sign: '+', tower: 0.3, credit: 1 },
  { k: 'phone', label: '휴대폰', sign: '-', penalty: 2 },
  { k: 'offTask', label: '딴짓·잡담', sign: '-', penalty: 2 },
  { k: 'sleepy', label: '졸음', sign: '-', penalty: 2 },
  { k: 'away', label: '자리이탈', sign: '-', penalty: 2 },
  { k: 'slowStart', label: '착수 지연', sign: '-', penalty: 2 }, // 🆕 과제·문제에 바로 들어가지 않고 미적거린 횟수
  { k: 'water', label: '물 마시기', sign: 'n' },
  { k: 'toilet', label: '화장실', sign: 'n' },
];

// 정답률 구간 — "85% 존"(Wilson et al., 2019, Nature Communications:
// 학습 효율이 최대가 되는 오류율 ≈15%)을 기준으로 난이도 조정 신호를 줍니다.
export const ACCURACY_ZONES = [
  { min: 95, id: 'easy', label: '너무 쉬움 · 난이도↑', tone: 'info' },
  { min: 75, id: 'sweet', label: '85% 존 · 적정', tone: 'good' },
  { min: 60, id: 'hard', label: '다소 어려움', tone: 'warn' },
  { min: 0, id: 'over', label: '과부하 · 개념 보충', tone: 'bad' },
];

// ③ 마무리 ─────────────────────────────────────────────────
export const BLANK_TEST = [
  { v: 'pass', label: '통과', tone: 'good' },
  { v: 'partial', label: '부분통과', tone: 'warn' },
  { v: 'retry', label: '재시험', tone: 'bad' },
];

export const UNDERSTANDING = [
  { v: 'high', label: '상', tone: 'good' },
  { v: 'mid', label: '중', tone: 'warn' },
  { v: 'low', label: '하', tone: 'bad' },
];

// 한 번 탭으로 붙이는 코멘트 (학부모 안내문에 그대로 들어갑니다)
export const COMMENT_CHIPS = [
  // 칭찬 (+)
  { k: 'focusGood', label: '집중력이 좋았습니다', sign: '+', core: true },
  { k: 'askGood', label: '질문이 적극적이었습니다', sign: '+', core: true },
  { k: 'hwGood', label: '숙제를 성실히 해왔습니다', sign: '+', core: true },
  { k: 'improve', label: '지난 시간보다 좋아졌습니다', sign: '+', core: true },
  { k: 'fixAll', label: '틀린 문제를 끝까지 고쳤습니다', sign: '+' },
  { k: 'processGood', label: '풀이과정을 꼼꼼히 썼습니다', sign: '+' },
  { k: 'noteGood', label: '오답노트를 정성껏 정리했습니다', sign: '+' },
  { k: 'explainGood', label: '친구에게 설명을 잘해 주었습니다', sign: '+' },
  { k: 'grit', label: '어려운 문제도 포기하지 않았습니다', sign: '+' },
  { k: 'selfLed', label: '스스로 계획해서 공부했습니다', sign: '+' },
  { k: 'testReady', label: '테스트 준비를 잘해 왔습니다', sign: '+' },
  { k: 'attitudeGood', label: '수업 태도가 모범적이었습니다', sign: '+' },
  // 보완 (-)
  { k: 'skipProcess', label: '풀이과정 생략이 잦습니다', sign: '-', core: true },
  { k: 'conceptReview', label: '개념 복습이 필요합니다', sign: '-', core: true },
  { k: 'careless', label: '계산 실수가 반복됩니다', sign: '-', core: true },
  { k: 'hwHabit', label: '숙제 습관 관리가 필요합니다', sign: '-', core: true },
  { k: 'fixLeft', label: '오답 수정을 다 마치지 못했습니다', sign: '-' },
  { k: 'readCarefully', label: '문제를 끝까지 읽는 연습이 필요합니다', sign: '-' },
  { k: 'askMore', label: '모르는 것을 질문하는 연습이 필요합니다', sign: '-' },
  { k: 'reviewAtHome', label: '오늘 배운 내용은 집에서 한 번 더 봐 주세요', sign: '-' },
  { k: 'focusLow', label: '수업 중 집중이 자주 끊겼습니다', sign: '-' },
  { k: 'testReview', label: '테스트 대비 복습이 더 필요합니다', sign: '-' },
  { k: 'materials', label: '준비물을 챙겨 오지 않았습니다', sign: '-' },
  { k: 'phoneGuide', label: '휴대폰 사용 지도가 필요합니다', sign: '-' },
  // 안내·부탁 (n) — 학부모에게 요청하는 말
  { k: 'checkHwTime', label: '가정에서 숙제 시간을 확인해 주세요', sign: 'n' },
  { k: 'sleep', label: '충분한 수면이 필요해 보입니다', sign: 'n' },
  { k: 'condition', label: '컨디션이 좋지 않아 보였습니다', sign: 'n' },
  { k: 'consult', label: '상담이 필요하니 연락 부탁드립니다', sign: 'n' },
];

// ── 보충 누적 ────────────────────────────────────────────
// 누적 보충 시간이 이 시간을 넘으면 '보충 확정'으로 강조합니다.
export const MAKEUP_CONFIRM_MIN = 60;
// 누적 집계 기간 (일)
export const MAKEUP_LOOKBACK_DAYS = 56;

// ── 주의 플래그 기준 (리포트·학생 카드 상단 표시) ─────────────
export const FLAG_RULES = {
  phoneMax: 2, // 휴대폰 경고 n회 이상
  offTaskMax: 3, // 딴짓·잡담 n회 이상
  focusMin: 2, // 몰입도 n 이하
  accuracyMin: 60, // 정답률 n% 미만 (최소 5문항 이상 풀었을 때)
  accuracyMinSolved: 5,
};

// 빈 기록 (Firestore 문서 스키마와 동일)
export function emptyRecord() {
  return {
    attendance: { status: null, lateMin: 0 },
    homework: {
      status: null, percent: null, process: null, quality: {},
      exempt: false, // 🎫 숙제 면제권 사용 — 숙제·풀이과정 보충 없음, 숙제 평가에서 제외
      exemptGift: false, // 🎁 그 면제가 '선생님 선물'인지 (학생 면제권 차감 없음)
      essay: { total: 0, done: 0, process: null }, // 📝 논서술형 전체/푼 개수 + 풀이 질 (enough|weak|partial|poor)
      fix: {
        total: 0, done: 0,
        doneAt: null, // 완료 시각 'HH:MM'
        // 소요 시간 타이머 — runningSince: 진행 중이면 시작 시각(ms), elapsedMs: 누적 시간
        timer: { runningSince: null, elapsedMs: 0 },
      },
    },
    // 오답노트 — 작성(정리)과 풀이를 각각 "총 n개 중 m개"로 기록
    wrongNote: null, // good | partial | weak | none
    wrongNoteExempt: false, // 🎫 오답노트 면제권 사용 — 오답노트 작성·풀이를 요구하지 않음
    // 🎫 '오늘 내는' 숙제·오답노트에 면제권 사용 (마무리에서 체크) → 다음 수업 입실 체크에 자동으로 면제 표시
    nextHomeworkExempt: false,
    nextHomeworkGift: false, // 🎁 다음 숙제 면제가 선생님 선물인지
    nextWrongNoteExempt: false,
    // 🚫 오늘은 오답노트·논서술형 숙제를 내지 않음 (마무리에서 표시) → 다음 수업 입실 체크에 '지난 수업에 숙제 없음'으로 전달되어 검사·보충이 없다 (2026-10-28)
    nextSkip: { wrongNote: false, essay: false },
    // 🚫 지난 수업에서 내지 않은 숙제 (입실 체크에 자동 표시) — 오답노트 면제와 같은 효과, 논서술형은 '없음' 표시
    skipped: { wrongNote: false, essay: false },
    shareToken: null, // 📄 학부모 공개 링크 토큰 (처음 안내를 열 때 만들어 계속 쓴다)
    exemptCarryFrom: null, // 지난 수업(날짜)의 '다음 숙제 면제'가 이 기록에 이미 반영됐는지
    wrongNoteWrite: { total: 0, done: 0 }, // 작성해야 할 개수 / 작성 완료 개수
    wrongNoteSolve: { total: 0, done: 0 }, // 다시 풀어야 할 개수 / 풀이 완료 개수 (밀린 것을 풀면 done 이 total 보다 클 수 있다)
    wrongNoteBacklogAdjust: null, // ✂ { n, reason, by, at } — 선생님이 수동으로 줄인 안 푼 개수 (2026-10-28)
    wrongNoteBacklog: null, // 📓 { count, min, at } — 이 날 '안 푼 개수 누적'이 20개를 넘어 보충이 붙었을 때 (앱이 저장 때 자동 계산)
    // 🌱 첫 수업 — 처음 등록한 학생의 첫 수업날은 지난 숙제·오답노트가 없으므로 둘 다 면제 (면제권 차감 없음). firstDayDecided: 자동 적용을 한 번만 하기 위한 표시 (2026-10-22)
    firstDay: false, firstDayDecided: false,
    // 🧪 수업이 없는 날 시험 결과만 적은 기록 — 출결·숙제 없이 scores 만 있다. 수업 횟수·보충·오답노트 누적에는 들어가지 않는다 (2026-10-22)
    testOnly: false,
    // 테스트별 오답 수정 — { daily: { status, total, done }, … } 체크한 테스트만 들어갑니다
    tests: {},
    // 테스트 점수 — { daily: { date, parts: { main: { total, correct } } }, mock: { groups: {…} } }
    scores: {},
    // 📌 다음 수업 예고 (마무리) — { date:'YYYY-MM-DD', items:{ blankNote:{ on, scope }, … } }. 그 날짜의 카드 위에 띠로 뜨고, 실시 여부와 자동으로 맞춰진다
    nextPlan: { date: '', items: {} },
    // ✂️ 선생님 보충 감면 — 그날 자동 계산된 보충에서 빼는 분(음수)과 사유. 특별한 사정일 때만 (2026-10-16)
    penaltyAdjust: null, // { min: -5, reason: '병원 진료', by: '김상건' }
    // 📌 오늘 예정 — 지난 수업의 nextPlan 을 그 날짜에 복사한 것 { from, date, items }
    todayPlan: null,
    materialsMissing: [],
    // 실제 집중해서 공부한 시간 (수업 중 타이머)
    study: { timer: { runningSince: null, elapsedMs: 0 }, endedAt: null }, // 집중 시간 — 이제 선생님이 분 단위로 직접 입력 (elapsedMs = 분×60000)
    // ⏱ 문제 풀이 타이머 — 한 문제씩 걸린 시간을 잰다.
    //   laps: 문제별 걸린 시간(ms) · lapStart: 지금 푸는 문제를 시작한 시각(ms, 멈춤이면 null) · lapElapsed: 멈춘 동안 쌓인 이 문제의 시간
    // ⏱ 문제 풀이 총 시간 — 시작/멈춤으로 재고(elapsedMs·runningSince), 문제당 평균 = 총 시간 ÷ 푼 문항(accuracy.solved). 2026-10-13: 문제별 랩 → 총 시간 방식
    solveTimer: { elapsedMs: 0, runningSince: null, laps: [], lapStart: null, lapElapsed: 0 },
    conceptNote: null, // 수업 중 개념노트: done | partial | undone
    blankNote: null, // 수업 중 백지테스트: done | partial | undone
    focus: null,
    startSpeed: null,
    counts: {},
    // ⏱ 카운터를 누른 '시각' 기록 — [{ k: 'toilet', at: '14:12', ts: 1789… }] (횟수 counts와 항상 같이 움직임)
    events: [],
    // ⏱ 입실~마무리 항목을 체크한 시각 — { attendance: '17:31', homework: '17:33', focus: '18:02', … }
    stamps: {},
    accuracy: { solved: 0, correct: 0 },
    blankTest: null,
    understanding: null,
    chips: [],
    comment: '',
    // 📖 오늘 수업한 내용 — 단원 · 페이지 (마무리에서 적는다)
    // 📖 오늘 수업 내용·숙제 — 여러 건. 몰입관 웹앱 학습 보고서와 항목 단위로 양방향 연동 (lib/content.js)
    lessons: [],   // [{ id, textbook, custom, grade, semester, unit, pages, at }]
    homeworks: [], // [{ id, textbook, custom, grade, semester, text, at }]
    contentDeleted: {}, // { [id]: 지운 시각 }
    // 📘 개념노트 · 백지테스트 (수업 중) — 오늘 실시했는지, 실시 범위 (결과는 conceptNote / blankNote 에 완료·일부·미완료)
    conceptNoteHeld: null, conceptNoteScope: '',
    blankNoteHeld: null, blankNoteScope: '',
  };
}

// 📌 다음 수업 예고 항목 — done(r): 그날 기록에서 '실시'로 볼 조건
export const PLAN_ITEMS = [
  { k: 'conceptNote', label: '개념노트', done: (r) => r?.conceptNoteHeld === true },
  { k: 'blankNote', label: '백지테스트', done: (r) => r?.blankNoteHeld === true || !!r?.scores?.blank },
  { k: 'cumulative', label: '체킹테스트', done: (r) => !!r?.scores?.cumulative },
  { k: 'monthly', label: '월말테스트', done: (r) => !!r?.scores?.monthly },
  { k: 'exam', label: '정기고사', done: (r) => !!r?.scores?.exam },
];

