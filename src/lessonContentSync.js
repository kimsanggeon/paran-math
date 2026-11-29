// ─────────────────────────────────────────────────────────────
// 📖 수업 내용·숙제 양방향 연동 (수업체크 앱 ↔ 학습 보고서)
//   수업체크 기록(record)의 lessons[] · homeworks[] 와, 보고서 회차의 lessonContents[] · assignments[] 를
//   '항목 단위'로 맞춘다. 항목마다 id(lcId)와 마지막으로 고친 시각(at / lcAt)이 있어
//   같은 항목을 두 곳에서 고치면 더 나중에 고친 쪽이 남고, 서로 다른 항목은 둘 다 남는다.
//   지운 항목은 지운 시각을 남겨(contentDeleted / lcDeleted) 반대쪽에서 되살아나지 않게 한다.
//   ⚠️ paran-check/src/lib/content.js 와 규칙이 같아야 한다.
// ─────────────────────────────────────────────────────────────
// 키 순서와 무관한 비교 (Firestore 객체는 키 순서가 다를 수 있다)
export const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
export const genLcId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const str = (v) => String(v == null ? '' : v).trim();
const bookText = (b) => [b.textbook === '기타' ? b.custom : b.textbook, b.grade, b.semester].filter(Boolean).join(' ');
export const lessonItemText = (x) => [bookText(x), x.unit, x.pages].filter(Boolean).join(' · ');
export const homeworkItemText = (x) => [bookText(x), x.text].filter(Boolean).join(' · ');

// 수업체크 기록 → { lessons, homeworks, deleted } (2026-10-03 이전의 한 건짜리 필드도 읽는다)
export function lcLists(record) {
  const r = record || {};
  const norm = (x, extra) => ({ id: String(x.id), textbook: str(x.textbook), custom: str(x.custom), grade: str(x.grade), semester: str(x.semester), ...extra, at: Number(x.at) || 1 });
  // isAssignment: 보고서에서 '과제 학습'(📋)으로 표시한 학습 내용 — 수업체크에도 같은 표시로 오간다 (2026-10-10: 이 항목이 빠져 '연동 안 됨'으로 보였다)
  let lessons = Array.isArray(r.lessons) ? r.lessons.filter((x) => x && x.id).map((x) => norm(x, { unit: str(x.unit), pages: str(x.pages), isAssignment: !!x.isAssignment })) : null;
  let homeworks = Array.isArray(r.homeworks) ? r.homeworks.filter((x) => x && x.id).map((x) => norm(x, { text: str(x.text) })) : null;
  if (!lessons) {
    const x = norm({ id: 'L0', ...(r.lessonBook || {}), at: 1 }, { unit: str(r.lessonUnit), pages: str(r.lessonPages) });
    lessons = lessonItemText(x) ? [x] : [];
  }
  if (!homeworks) {
    const x = norm({ id: 'H0', ...(r.hwBook || {}), at: 1 }, { text: str(r.nextHomework) });
    homeworks = homeworkItemText(x) ? [x] : [];
  }
  if (r.nextHomeworkExempt) homeworks = []; // 🎫 다음 숙제 면제 — 과제로 넣지 않는다
  // 📌 다음 수업 예고 — { date, items:{k:{on,scope}}, at } (at: 마지막으로 고친 시각 — 보고서와 '나중에 고친 쪽 우선')
  const plan = r.nextPlan && typeof r.nextPlan === 'object' && (r.nextPlan.date || Object.keys(r.nextPlan.items || {}).length) ? { date: str(r.nextPlan.date), items: { ...(r.nextPlan.items || {}) }, at: Number(r.nextPlan.at) || 1 } : null;
  return { lessons: lessons.filter(lessonItemText), homeworks: homeworks.filter(homeworkItemText), deleted: { ...(r.contentDeleted || {}) }, exempt: !!r.nextHomeworkExempt, plan };
}

const pg = (t) => str(t).replace(/^p\.?\s*/i, '');
const lessonFields = (x) => ({
  textbook: x.textbook || '기타', customTextbook: x.textbook === '기타' ? x.custom : '',
  grade: x.grade, semester: x.semester, detailUnit: x.unit, pages: pg(x.pages), isAssignment: !!x.isAssignment,
});
const homeworkFields = (x) => {
  const named = x.textbook && (x.textbook !== '기타' || x.custom);
  return named
    ? { textbook: x.textbook, customTextbook: x.textbook === '기타' ? x.custom : '', grade: x.grade, semester: x.semester, pages: pg(x.text) }
    : { textbook: '기타', customTextbook: x.text, grade: x.grade, semester: x.semester, pages: '' };
};
const blankLesson = (c) => c && !c.textbook && !c.customTextbook && !c.mainUnit && !c.detailUnit && !c.pages;
const blankAssign = (a) => a && !a.textbook && !a.customTextbook && !a.pages && !a.completed;

// 수업체크 목록을 회차에 반영 — 바뀐 것이 없으면 같은 회차 객체를 그대로 돌려준다.
export function mergeLcIntoSession(session, lists, elsewhere = null) {
  const sdel = session.lcDeleted || {};
  const other = elsewhere || new Set(); // 🔀 다른 회차에 이미 있는 id (날짜가 섞인 기록 방어 — 2026-10-19)
  const apply = (items, lcItems, isBlank, fieldsOf, make, legacyId) => {
    let list = (items || []).map((c) => {
      if (!c || c.lcId || isBlank(c)) return c;
      // 어제 버전이 넣은 항목(fromLessonCheck)은 그때의 한 건짜리 id 로 잇고, 원래 있던 항목은 새 id 를 준다
      return c.fromLessonCheck ? { ...c, lcId: legacyId, lcAt: 0 } : { ...c, lcId: genLcId(), lcAt: 1 };
    });
    // 수업체크에서 지운 항목 (그 뒤에 여기서 고친 적이 없을 때만)
    list = list.filter((c) => !(c && c.lcId && (lists.deleted[c.lcId] || 0) >= (c.lcAt || 0) && lists.deleted[c.lcId]));
    const sameText = (c, f) => c && ['textbook', 'customTextbook', 'grade', 'semester', 'pages', 'detailUnit'].every((k) => String(c[k] ?? '').trim() === String(f[k] ?? '').trim());
    lcItems.forEach((x) => {
      if ((sdel[x.id] || 0) >= x.at) return; // 여기서 지운 항목
      const i = list.findIndex((c) => c && c.lcId === x.id);
      if (i < 0 && other.has(x.id)) return; // 다른 회차의 항목
      if (i >= 0) { if (x.at > (list[i].lcAt || 0)) list[i] = { ...list[i], ...fieldsOf(x), lcAt: x.at }; return; }
      // 🧷 내용이 똑같은 항목이 이미 있으면(두 앱에 각각 적은 경우) 새로 넣지 않고 그 항목에 이 id 를 붙여 잇는다 (2026-10-18 복제 방지)
      const f0 = fieldsOf(x);
      const j = list.findIndex((c) => sameText(c, f0) && !lcItems.some((y) => y.id === c.lcId));
      if (j >= 0) { list[j] = { ...list[j], lcId: x.id, lcAt: Math.max(Number(list[j].lcAt) || 0, x.at) }; return; }
      const entry = make({ ...f0, lcId: x.id, lcAt: x.at });
      const b = list.findIndex(isBlank);
      if (b >= 0) list[b] = entry; else list.push(entry);
    });
    return list;
  };
  const lessonContents = apply(session.lessonContents, lists.lessons, blankLesson, lessonFields,
    (f) => ({ isAssignment: false, mainUnit: '', subUnit: '', memo: '', ...f }), 'L0');
  let assignments = apply(session.assignments, lists.homeworks, blankAssign, homeworkFields,
    (f) => ({ id: Date.now() + Math.floor(Math.random() * 1000), completed: false, wrongProblems: '', dueDate: '', ...f }), 'H0');
  const same = JSON.stringify(lessonContents) === JSON.stringify(session.lessonContents || []) && JSON.stringify(assignments) === JSON.stringify(session.assignments || []);
  // 📌 예고: 수업체크 쪽이 더 나중이면 가져온다
  const rp = lists.plan; const sp = session.nextPlan;
  const planNext = rp && (!sp || (rp.at || 0) > (Number(sp.at) || 0)) ? { date: rp.date, items: rp.items, at: rp.at } : sp;
  const planSame = planNext === sp;
  if (same && planSame) return session;
  return { ...session, lessonContents, assignments, ...(planSame ? {} : { nextPlan: planNext }) };
}

// 회차 → 수업체크 목록 (저장할 때 수업체크 기록으로 보낸다)
export function sessionToLc(session) {
  const at = (c) => Number(c.lcAt) || 1;
  const lessons = (session.lessonContents || []).filter((c) => c && c.lcId && !blankLesson(c)).map((c) => ({
    id: c.lcId, textbook: str(c.textbook), custom: c.textbook === '기타' ? str(c.customTextbook) : '', grade: str(c.grade), semester: str(c.semester),
    unit: str(c.detailUnit || c.mainUnit), pages: str(c.pages), isAssignment: !!c.isAssignment, at: at(c),
  }));
  const homeworks = (session.assignments || []).filter((a) => a && a.lcId && (a.textbook || a.customTextbook || a.pages)).map((a) => ({
    id: a.lcId, textbook: str(a.textbook), custom: a.textbook === '기타' ? str(a.customTextbook) : '', grade: str(a.grade), semester: str(a.semester),
    text: str(a.pages), at: at(a),
  }));
  const plan = session.nextPlan && session.nextPlan.at ? { date: str(session.nextPlan.date), items: { ...(session.nextPlan.items || {}) }, at: Number(session.nextPlan.at) || 1 } : null;
  return { lessons, homeworks, deleted: { ...(session.lcDeleted || {}) }, plan };
}

// 항목별 병합 — 같은 id 는 더 나중에 고친 쪽, 지운 시각이 더 늦으면 뺀다. (a 가 기준, 시각이 같으면 a 유지)
export function mergeLcItems(a, b, delA, delB) {
  const del = { ...(delA || {}) };
  Object.entries(delB || {}).forEach(([k, v]) => { del[k] = Math.max(del[k] || 0, Number(v) || 0); });
  const map = new Map();
  [...(a || []), ...(b || [])].forEach((x) => {
    if (!x || !x.id) return;
    const cur = map.get(x.id);
    if (!cur || (Number(x.at) || 0) > (Number(cur.at) || 0)) map.set(x.id, x);
  });
  return { items: [...map.values()].filter((x) => !((del[x.id] || 0) >= (Number(x.at) || 0) && del[x.id])), del };
}

// 보고서에서 과제·학습 내용의 '연동되는 칸'을 고쳤을 때만 시각을 올린다 (완료 체크 등은 연동 대상이 아니다)
export const LC_LESSON_FIELDS = ['textbook', 'customTextbook', 'grade', 'semester', 'detailUnit', 'mainUnit', 'pages'];
export const LC_ASSIGN_FIELDS = ['textbook', 'customTextbook', 'grade', 'semester', 'pages'];
export const lcStamp = (item, field) => ({ lcId: item.lcId || genLcId(), lcAt: Date.now() });

// 🧪 수업체크 테스트 점수 → 회차 시험 목록 (오답 테스트 제외). 바뀐 것이 없으면 같은 회차 객체를 돌려준다.
//   · fromLessonCheck 표시가 붙은 시험만 고친다 (없으면 추가, 값이 바뀌면 갱신, 수업체크에서 지우면 뺀다)
//   · 같은 종류의 시험을 선생님이 보고서 채점판(문항별 O/X)으로 직접 넣어 두었으면 그쪽을 쓰고 수업체크 점수는 넣지 않는다
//     (둘 다 있으면 같은 시험이 두 번 보인다 — 2026-10-08 주간테스트 6건 중복의 원인)
const LC_DIFF = { '최상': 'highest', '상': 'high', '중': 'medium', '중하': 'medium-low' };
const graded = (t) => (t?.testAnswers || []).some((a) => a === true || a === false);
// 🔀 수업체크에서 넘어온 시험의 '종류'를 보고서에서 바꾼 경우 (예: 일요모의고사로 적힌 것을 일일테스트로 정정, 2026-11-05)
//   → 이제 보고서가 주인이다: 수업체크 값으로 되돌리지 않고, 바뀐 종류로 수업체크에 다시 보낸다.
const LC_K_TYPE = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', achievement: '성취도평가', exam: '정기고사', cumulative: '체킹누적테스트', mock: '일요모의고사', blank: '백지테스트', etc: '기타' };
export const lcDetached = (t) => {
  if (!t?.fromLessonCheck || !t.lcKey || !t.testType) return false;
  const k = String(t.lcKey).split('|')[1] || '';
  return !!LC_K_TYPE[k] && t.testType !== LC_K_TYPE[k];
};
export function mergeLcTestsIntoSession(session, date, list) {
  const fields = (t) => ({
    testType: t.type, customTestName: t.type === '기타' ? (t.label || '기타') : '',
    // 보고서의 testScore/testTotal 은 '점수/만점'이다 (문항 수가 아니다) → 환산 점수 / 100. 문항 수는 testQuestionCount 에
    testScore: String(t.score ?? Math.round((t.correct / t.total) * 1000) / 10), testTotal: '100', testQuestionCount: t.total, lcCorrect: t.correct,
    difficulty: LC_DIFF[t.difficulty] || (t.type === '월말테스트' || t.type === '정기고사' ? 'highest' : ''),
    testScope: t.scope || '', lcNextScope: t.nextScope || '', lcResult: t.result || null, lcTestDate: t.date || '',
  });
  const tests = [...(session.tests || [])];
  const manualTypes = new Set(tests.filter((t) => t && (!t.fromLessonCheck || lcDetached(t)) && t.testType).map((t) => t.testType));
  if (session.testType && !session.fromLessonCheck) manualTypes.add(session.testType); // 예전 단일 시험 칸
  const heldKeys = new Set(tests.filter(lcDetached).map((t) => t.lcKey)); // 종류를 바꾼 시험의 원래 수업체크 항목 — 다시 들여오지 않는다(같은 시험이 두 번 보인다)
  const keep = list.filter((t) => !manualTypes.has(t.type) && !heldKeys.has(t.lcKey));
  const keys = new Set(keep.map((t) => t.lcKey));
  let changed = false;
  for (let i = tests.length - 1; i >= 0; i--) {
    const t = tests[i];
    if (t?.fromLessonCheck && !lcDetached(t) && String(t.lcKey || '').startsWith(`${date}|`) && !keys.has(t.lcKey) && !graded(t)) { tests.splice(i, 1); changed = true; }
  }
  keep.forEach((t) => {
    const f = fields(t);
    const i = tests.findIndex((x) => x?.fromLessonCheck && !lcDetached(x) && x.lcKey === t.lcKey);
    if (i < 0) { tests.push({ ...f, testAnswers: [], testErrorTypes: [], problemPoints: [], problemScores: [], fromLessonCheck: true, lcKey: t.lcKey }); changed = true; return; }
    const o = tests[i];
    if (Object.keys(f).some((k) => (o[k] ?? '') !== (f[k] ?? ''))) { tests[i] = { ...o, ...f }; changed = true; }
  });
  return changed ? { ...session, tests } : session;
}

// 수업체크 요약(scoreSummary) → 연동 목록 (오답 테스트 제외)
export const LC_TEST_TYPE = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', achievement: '성취도평가', exam: '정기고사', cumulative: '체킹누적테스트', mock: '일요모의고사', blank: '백지테스트', etc: '기타' };
export function lcTestList(row) {
  const ss = row?.summary?.scoreSummary || {};
  return Object.entries(ss).filter(([k, v]) => k !== 'retest' && v?.total > 0).map(([k, v]) => ({ k, type: LC_TEST_TYPE[k] || v.label || k, ...v, lcKey: `${row.date}|${k}` }));
}

// 회차 하나에 수업체크 기록 하나를 통째로 반영 (학습 내용·과제 + 시험)
export function applyLcRow(session, row, elsewhere = null) {
  let next = mergeLcIntoSession(session, lcLists(row.record), elsewhere);
  next = mergeLcTestsIntoSession(next, row.date, lcTestList(row));
  return next;
}

// 🧪 회차의 시험(보고서에서 직접 넣은 것) → 수업체크 record.scores 항목. 수업체크에서 온 시험(fromLessonCheck)은 되돌려 보내지 않는다.
//   한 파트짜리 시험만 (일일·주간·월말·정기고사·성취도·기타). 누적체킹(A/B/C)·일요모의고사(회차)는 구조가 달라 넘기지 않는다.
//   graded: 문항별 채점판으로 채점한 시험 — 수업체크 쪽에 같은 시험이 있어도 이쪽이 우선한다.
const TYPE_TO_K = { '일일테스트': 'daily', '주간테스트': 'weekly', '월말테스트': 'monthly', '정기고사': 'exam', '성취도평가': 'achievement', '백지테스트': 'blank', '기타': 'etc' };
const DIFF_TO_LC = { highest: '최상', high: '상', medium: '중', 'medium-low': '중하' };
export function sessionToLcScores(session) {
  const out = {};
  const tests = [...(session.tests || [])];
  if (session.testType && !tests.some((t) => t && t.testType === session.testType)) tests.push({ testType: session.testType, customTestName: session.customTestName, testAnswers: session.testAnswers, testScore: session.testScore, testTotal: session.testTotal, testScope: session.testScope, difficulty: session.difficulty });
  tests.forEach((t) => {
    if (!t || (t.fromLessonCheck && !lcDetached(t))) return;
    const k = TYPE_TO_K[t.testType]; if (!k || out[k]) return;
    const answers = (t.testAnswers || []).filter((a) => a === true || a === false);
    const graded = answers.length > 0;
    // 수업체크에서 온 뒤 종류만 바꾼 시험(채점판 없음)은 원래 문항 수·정답 수를 쓴다 (testScore/testTotal 은 환산 점수/100 이다)
    const lcCount = !graded && t.fromLessonCheck && Number(t.testQuestionCount) > 0 && t.lcCorrect != null;
    const total = graded ? answers.length : lcCount ? Number(t.testQuestionCount) : Number(t.testTotal) || 0;
    const correct = graded ? answers.filter((a) => a === true).length : Math.min(lcCount ? Number(t.lcCorrect) || 0 : Number(t.testScore) || 0, total);
    if (!total) return;
    out[k] = {
      date: session.date || '', scope: String(t.testScope || ''),
      difficulty: DIFF_TO_LC[t.difficulty] || (k === 'monthly' || k === 'exam' ? '최상' : ''),
      ...(k === 'daily' || k === 'weekly' ? { result: '', nextScope: '' } : {}),
      parts: { main: { total, correct, date: '' } },
      fromReport: true, graded, reportAt: Date.now(),
    };
  });
  return out;
}
// 수업체크 scores 와 합치기 — 수업체크가 직접 적은 시험은 지키고(채점판이 아니면), 보고서에서 온 것은 보고서 현재 상태로 맞춘다
export function mergeLcScores(cur, pushed) {
  const next = {};
  Object.entries(cur || {}).forEach(([k, v]) => { if (v && !v.fromReport) next[k] = v; });
  Object.entries(pushed || {}).forEach(([k, v]) => {
    const own = cur?.[k];
    if (own && !own.fromReport && !v.graded) return; // 수업체크에서 직접 적은 시험이 있고 보고서 쪽은 채점판이 아니면 수업체크 것을 둔다
    // 수업체크에서 적어 둔 통과/재시험 · 다음 시험 범위 · 범위 · 난이도 · 응시일은 채점판이 덮어써도 남긴다 (보고서에는 그 칸이 없다)
    const keep = own ? {
      ...(own.result !== undefined ? { result: own.result || '', nextScope: own.nextScope || '' } : {}),
      ...(!v.scope && own.scope ? { scope: own.scope } : {}),
      ...(!v.difficulty && own.difficulty ? { difficulty: own.difficulty } : {}),
      ...(own.date ? { date: own.date } : {}),
    } : {};
    const merged = { ...v, ...keep };
    const prev = cur?.[k]?.fromReport ? cur[k] : null;
    const sameAsPrev = prev && canon({ ...prev, reportAt: 0 }) === canon({ ...merged, reportAt: 0 });
    next[k] = sameAsPrev ? prev : merged; // 값이 같으면 시각도 그대로 (쓸데없는 변경 방지)
  });
  return next;
}

// 📌 다음 수업 예고 항목 (수업체크 PLAN_ITEMS 와 같은 키·이름)
export const LC_PLAN_ITEMS = [
  { k: 'conceptNote', label: '개념노트' }, { k: 'blankNote', label: '백지테스트' }, { k: 'cumulative', label: '체킹테스트' }, { k: 'monthly', label: '월말테스트' }, { k: 'exam', label: '정기고사' },
];
// 항목마다 날짜가 다를 수 있다 (items[k].date, 없으면 plan.date) — 날짜가 여럿이면 '10/22 백지테스트 / 10/24 월말테스트'
export const lcPlanByDate = (plan) => {
  const m = new Map();
  LC_PLAN_ITEMS.filter((p) => plan?.items?.[p.k]?.on).forEach((p) => { const it = plan.items[p.k]; const d = String(it.date || plan.date || ''); const sc = String(it.scope || '').trim(); if (!m.has(d)) m.set(d, []); m.get(d).push(sc ? `${p.label}(${sc})` : p.label); });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, items]) => ({ date, text: items.join(' · ') }));
};
export const lcPlanText = (plan) => { const g = lcPlanByDate(plan); return g.length <= 1 ? (g[0]?.text || '') : g.map((x) => `${x.date.slice(5).replace('-', '/')} ${x.text}`).join(' / '); };
