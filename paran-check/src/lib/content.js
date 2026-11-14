// 📖 수업 내용·숙제 목록 (마무리) — 몰입관 웹앱 학습 보고서와 '항목 단위'로 양방향 연동된다.
//   record.lessons   = [{ id, textbook, custom, grade, semester, unit, pages, at }]
//   record.homeworks = [{ id, textbook, custom, grade, semester, text, at }]
//   record.contentDeleted = { [id]: 지운 시각(ms) }
//   at = 그 항목을 마지막으로 고친 시각(ms). 같은 항목을 두 앱에서 고치면 더 나중에 고친 쪽이 남는다.
//   ⚠️ 몰입관 웹앱 src/lessonContentSync.js 와 규칙이 같아야 한다.
export const genId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const str = (v) => String(v == null ? '' : v).trim();
export const bookName = (b) => (b?.textbook === '기타' ? str(b?.custom) : (b?.textbook || ''));
export const bookText = (b) => [bookName(b), b?.grade, b?.semester].filter(Boolean).join(' ');
export const lessonItemText = (x) => [bookText(x), str(x?.unit), str(x?.pages)].filter(Boolean).join(' · ');
export const homeworkItemText = (x) => [bookText(x), str(x?.text)].filter(Boolean).join(' · ');

// 예전(한 건짜리) 필드로 저장된 기록을 목록으로 바꿔 읽는다
export function contentDefaults(r) {
  let lessons = Array.isArray(r.lessons) ? r.lessons.filter((x) => x && x.id) : null;
  let homeworks = Array.isArray(r.homeworks) ? r.homeworks.filter((x) => x && x.id) : null;
  if (!lessons) {
    const x = { id: 'L0', textbook: '', custom: '', grade: '', semester: '', ...(r.lessonBook || {}), unit: r.lessonUnit || '', pages: r.lessonPages || '', at: 1 };
    lessons = lessonItemText(x) ? [x] : [];
  }
  if (!homeworks) {
    const x = { id: 'H0', textbook: '', custom: '', grade: '', semester: '', ...(r.hwBook || {}), text: r.nextHomework || '', at: 1 };
    homeworks = homeworkItemText(x) ? [x] : [];
  }
  return { lessons, homeworks, contentDeleted: { ...(r.contentDeleted || {}) } };
}

// 항목별 병합 — 같은 id 는 더 나중에 고친 쪽, 지운 시각이 더 늦으면 뺀다. (a 가 기준, 시각이 같으면 a 유지)
export function mergeItems(a, b, delA, delB) {
  const del = { ...(delA || {}) };
  Object.entries(delB || {}).forEach(([k, v]) => { del[k] = Math.max(del[k] || 0, Number(v) || 0); });
  const map = new Map();
  [...(a || []), ...(b || [])].forEach((x) => {
    if (!x || !x.id) return;
    const cur = map.get(x.id);
    if (!cur || (Number(x.at) || 0) > (Number(cur.at) || 0)) map.set(x.id, x);
  });
  // 🧷 내용이 똑같은 항목이 둘이면(두 앱에 각각 적은 경우) 먼저 생긴 것만 남긴다 (2026-10-18 복제 방지)
  const text = (x) => [x.textbook, x.custom, x.grade, x.semester, x.unit, x.pages, x.text].map((v) => String(v ?? '').trim()).join('|');
  const seen = new Set();
  const items = [...map.values()].filter((x) => !((del[x.id] || 0) >= (Number(x.at) || 0) && del[x.id]))
    .sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0)).filter((x) => { const t = text(x); if (seen.has(t)) return false; seen.add(t); return true; });
  return { items, del };
}

// 저장 직전 — 서버에 있는 목록(몰입관 웹앱이 고쳤을 수 있다)과 내 목록을 항목별로 합친다
export function mergeContent(local, remote) {
  if (!remote) return local;
  const L = contentDefaults(local), R = contentDefaults(remote);
  const a = mergeItems(L.lessons, R.lessons, L.contentDeleted, R.contentDeleted);
  const b = mergeItems(L.homeworks, R.homeworks, L.contentDeleted, R.contentDeleted);
  return { ...local, lessons: a.items, homeworks: b.items, contentDeleted: a.del };
}

// ── 📥 몰입관 웹앱 보고서 회차 → 수업체크 기록 (웹앱 src/lessonContentSync.js sessionToLc / sessionToLcScores / mergeLcScores 와 같은 규칙)
//    보고서를 먼저 써 두고 나중에 체크한 날에도, 기록이 생기는 순간 보고서의 학습 내용·과제·시험이 들어온다.
const blankLesson = (c) => c && !c.textbook && !c.customTextbook && !c.mainUnit && !c.detailUnit && !c.pages;
export function reportSessionToLists(session) {
  const at = (c) => Number(c.lcAt) || 1;
  // isAssignment: 보고서의 '과제 학습'(📋) 표시 — 그대로 오간다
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
const TYPE_TO_K = { '일일테스트': 'daily', '주간테스트': 'weekly', '월말테스트': 'monthly', '정기고사': 'exam', '성취도평가': 'achievement', '백지테스트': 'blank', '기타': 'etc' };
const DIFF_TO_LC = { highest: '최상', high: '상', medium: '중', 'medium-low': '중하' };
// 🔀 수업체크에서 넘어간 시험의 종류를 보고서에서 바꾼 경우 → 보고서가 주인 (웹앱 lessonContentSync.js lcDetached 와 같은 규칙)
const LC_K_TYPE = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', achievement: '성취도평가', exam: '정기고사', cumulative: '체킹누적테스트', mock: '일요모의고사', blank: '백지테스트', etc: '기타' };
const lcDetached = (t) => {
  if (!t?.fromLessonCheck || !t.lcKey || !t.testType) return false;
  const k = String(t.lcKey).split('|')[1] || '';
  return !!LC_K_TYPE[k] && t.testType !== LC_K_TYPE[k];
};
export function reportSessionToScores(session) {
  const out = {};
  const tests = [...(session.tests || [])];
  if (session.testType && !tests.some((t) => t && t.testType === session.testType)) tests.push({ testType: session.testType, testAnswers: session.testAnswers, testScore: session.testScore, testTotal: session.testTotal, testScope: session.testScope, difficulty: session.difficulty });
  tests.forEach((t) => {
    if (!t || (t.fromLessonCheck && !lcDetached(t))) return;
    const k = TYPE_TO_K[t.testType]; if (!k || out[k]) return;
    const answers = (t.testAnswers || []).filter((a) => a === true || a === false);
    const graded = answers.length > 0;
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
export function mergeReportScores(cur, pushed) {
  const next = {};
  Object.entries(cur || {}).forEach(([k, v]) => { if (v && !v.fromReport) next[k] = v; });
  Object.entries(pushed || {}).forEach(([k, v]) => {
    const own = cur?.[k];
    if (own && !own.fromReport && !v.graded) return;
    const keep = own ? {
      ...(own.result !== undefined ? { result: own.result || '', nextScope: own.nextScope || '' } : {}),
      ...(!v.scope && own.scope ? { scope: own.scope } : {}),
      ...(!v.difficulty && own.difficulty ? { difficulty: own.difficulty } : {}),
      ...(own.date ? { date: own.date } : {}),
    } : {};
    const merged = { ...v, ...keep };
    const prev = cur?.[k]?.fromReport ? cur[k] : null;
    const sameAsPrev = prev && canon({ ...prev, reportAt: 0 }) === canon({ ...merged, reportAt: 0 });
    next[k] = sameAsPrev ? prev : merged;
  });
  return next;
}
// 키 순서와 무관한 비교 — Firestore 에서 받은 객체는 키 순서가 다를 수 있어 JSON 그대로 비교하면 '바뀜'으로 오인해 저장이 반복된다
export const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
// 보고서 회차를 기록(record)에 반영 — 바뀐 것이 없으면 null
export function applyReportSession(record, session) {
  const L = contentDefaults(record);
  const lists = reportSessionToLists(session);
  const a = mergeItems(L.lessons, lists.lessons, L.contentDeleted, lists.deleted);
  const b = mergeItems(L.homeworks, lists.homeworks, L.contentDeleted, lists.deleted);
  const scores = mergeReportScores(record.scores || {}, reportSessionToScores(session));
  const sameC = canon(a.items) === canon(L.lessons) && canon(b.items) === canon(L.homeworks) && canon(a.del) === canon(L.contentDeleted);
  const sameS = canon(scores) === canon(record.scores || {});
  const pp0 = lists.plan; const rp0 = record.nextPlan || null;
  const planChanged = !!(pp0 && (!rp0 || (pp0.at || 0) > (Number(rp0.at) || 0)));
  if (sameC && sameS && !planChanged) return null;
  const rp = record.nextPlan || null; const pp = lists.plan;
  const plan = pp && (!rp || (pp.at || 0) > (Number(rp.at) || 0)) ? pp : (rp || null);
  return { lessons: a.items, homeworks: record.nextHomeworkExempt ? L.homeworks : b.items, contentDeleted: a.del, scores, plan };
}

// ── 📤 수업체크 기록 → 몰입관 웹앱 보고서 회차 (저장할 때마다) — 2026-10-19
//    선생님이 보고서를 열지 않아도 수업 내용·숙제·예고가 보고서와 같아지도록, 기록을 저장할 때 보고서 회차에 항목별로 합쳐 쓴다.
//    규칙은 웹앱 src/lessonContentSync.js mergeLcIntoSession 과 같다 (같은 id 는 나중에 고친 쪽, 지운 항목은 되살리지 않음, 내용이 같으면 잇는다).
//    회차가 없으면 날짜 순서에 맞는 자리에 만들고 그 뒤 회차 번호를 +1 한다.
const pg = (t) => str(t).replace(/^p\.?\s*/i, '');
const lessonFields = (x) => ({ textbook: x.textbook || '기타', customTextbook: x.textbook === '기타' ? str(x.custom) : '', grade: str(x.grade), semester: str(x.semester), detailUnit: str(x.unit), pages: pg(x.pages), isAssignment: !!x.isAssignment });
const homeworkFields = (x) => {
  const named = x.textbook && (x.textbook !== '기타' || x.custom);
  return named ? { textbook: x.textbook, customTextbook: x.textbook === '기타' ? str(x.custom) : '', grade: str(x.grade), semester: str(x.semester), pages: pg(x.text) }
    : { textbook: '기타', customTextbook: str(x.text), grade: str(x.grade), semester: str(x.semester), pages: '' };
};
const blankL = (c) => c && !c.textbook && !c.customTextbook && !c.mainUnit && !c.detailUnit && !c.pages;
const blankA = (a) => a && !a.textbook && !a.customTextbook && !a.pages && !a.completed;
const sameText = (c, f) => c && ['textbook', 'customTextbook', 'grade', 'semester', 'pages', 'detailUnit'].every((k) => str(c[k]) === str(f[k]));
export function mergeRecordIntoReport(rep, date, record) {
  if (!rep || !Array.isArray(rep.sessions)) return null;
  const L = contentDefaults(record);
  const lessons = L.lessons.filter((x) => lessonItemText(x)), homeworks = record?.nextHomeworkExempt ? [] : L.homeworks.filter((x) => homeworkItemText(x));
  const del = L.contentDeleted || {};
  const plan = record?.nextPlan && record.nextPlan.at ? { date: str(record.nextPlan.date), items: { ...(record.nextPlan.items || {}) }, at: Number(record.nextPlan.at) || 1 } : null;
  let sessions = rep.sessions.slice();
  let si = sessions.findIndex((x) => x && String(x.date) === String(date));
  let created = false;
  if (si < 0) {
    if (!lessons.length && !homeworks.length && !plan) return null;
    // 🛡️ 이 기록의 연동 항목이 전부 '다른 날짜 회차'에 이미 있으면(날짜를 잘못 고른 채 열린 기록 등) 회차를 만들지 않는다 (2026-10-19 유령 회차 방지)
    const ids = [...lessons, ...homeworks].map((x) => x.id);
    if (ids.length) {
      const have = new Set(); sessions.forEach((x) => [...(x?.assignments || []), ...(x?.lessonContents || [])].forEach((c) => { if (c?.lcId) have.add(c.lcId); }));
      if (ids.every((id) => have.has(id))) return null;
    }
    // 날짜 순서에 맞는 자리 — 그 날짜보다 늦은 첫 회차 앞
    let pos = sessions.findIndex((x) => x && String(x.date) > String(date)); if (pos < 0) pos = sessions.length;
    const prevNum = pos > 0 ? Number(sessions[pos - 1]?.sessionNumber) || 0 : 0;
    const sess = { id: Date.now(), sessionNumber: prevNum + 1, sessionType: 'regular', date: String(date), attendanceStatus: 'present', lessonContents: [], assignments: [], tests: [], problemSets: [], fromLessonCheck: true, createdBy: 'lessonCheck' };
    sessions = [...sessions.slice(0, pos), sess, ...sessions.slice(pos).map((x) => (x && Number.isFinite(Number(x.sessionNumber)) ? { ...x, sessionNumber: Number(x.sessionNumber) + 1 } : x))];
    si = pos; created = true;
  }
  const sess = { ...sessions[si] };
  const sdel = sess.lcDeleted || {};
  // 🔀 다른 회차에 이미 있는 id 는 이 회차에 넣지 않는다 (날짜가 섞인 기록이 와도 복사되지 않게 — 2026-10-19)
  const elsewhere = new Set(); sessions.forEach((x, k) => { if (k === si) return; [...(x?.assignments || []), ...(x?.lessonContents || [])].forEach((c) => { if (c?.lcId) elsewhere.add(c.lcId); }); });
  const apply = (items, lcItems, isBlank, fieldsOf, make) => {
    let list = (items || []).filter((c) => !(c && c.lcId && del[c.lcId] && (del[c.lcId] || 0) >= (Number(c.lcAt) || 0)));
    lcItems.forEach((x) => {
      if ((sdel[x.id] || 0) >= (Number(x.at) || 0)) return;
      if (elsewhere.has(x.id) && !list.some((c) => c && c.lcId === x.id)) return;
      const i = list.findIndex((c) => c && c.lcId === x.id);
      if (i >= 0) { if ((Number(x.at) || 0) > (Number(list[i].lcAt) || 0)) list[i] = { ...list[i], ...fieldsOf(x), lcAt: Number(x.at) || 1 }; return; }
      const f0 = fieldsOf(x);
      const j = list.findIndex((c) => sameText(c, f0) && !lcItems.some((y) => y.id === c.lcId));
      if (j >= 0) { list[j] = { ...list[j], lcId: x.id, lcAt: Math.max(Number(list[j].lcAt) || 0, Number(x.at) || 1) }; return; }
      const entry = make({ ...f0, lcId: x.id, lcAt: Number(x.at) || 1 });
      const b = list.findIndex(isBlank); if (b >= 0) list[b] = entry; else list.push(entry);
    });
    return list;
  };
  const lessonContents = apply(sess.lessonContents, lessons, blankL, lessonFields, (f) => ({ mainUnit: '', subUnit: '', memo: '', ...f }));
  const assignments = apply(sess.assignments, homeworks, blankA, homeworkFields, (f) => ({ id: Date.now() + Math.floor(Math.random() * 1000), completed: false, wrongProblems: '', dueDate: '', ...f }));
  const sp = sess.nextPlan; const planNext = plan && (!sp || (plan.at || 0) > (Number(sp.at) || 0)) ? plan : sp;
  const changed = created || canon(lessonContents) !== canon(sess.lessonContents || []) || canon(assignments) !== canon(sess.assignments || []) || canon(planNext || null) !== canon(sp || null);
  if (!changed) return null;
  sessions[si] = { ...sess, lessonContents, assignments, ...(planNext ? { nextPlan: planNext } : {}) };
  return { ...rep, sessions };
}
