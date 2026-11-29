import { askText, notify } from './dialog.js';
import { contentDefaults, lessonItemText, homeworkItemText } from './content.js';
import {
  ATTENDANCE, HOMEWORK, HOMEWORK_PROCESS, HOMEWORK_QUALITY, WRONG_NOTE, MATERIALS, COUNTERS,
  ACCURACY_ZONES, BLANK_TEST, UNDERSTANDING, COMMENT_CHIPS, FOCUS_LABEL, FLAG_RULES,
  DONE_UNDONE, LIVE_NOTES, ESSAY_PROCESS, TEST_TYPES, emptyTest, MAKEUP_CONFIRM_MIN, MAKEUP_LOOKBACK_DAYS, WEEKDAYS, PARTICIPATION_CREDIT_MAX, PLAN_ITEMS,
  WN_BACKLOG_START, WN_BACKLOG_LIMIT, WN_BACKLOG_PENALTY,
  SCORE_TESTS, emptyScoreEntry,
  emptyRecord,
} from '../config/checkItems.js';

// 💬 코멘트 자동 추천 — 그날 체크한 내용에 맞는 칩의 key 목록 (선생님이 누르기 전까지는 안내문에 들어가지 않는다)
export function suggestedChips(r) {
  if (!r) return [];
  const out = [];
  const c = r.counts || {};
  const hw = r.homework || {};
  const fix = hw.fix || {};
  const neg = (c.phone || 0) + (c.offTask || 0) + (c.sleepy || 0) + (c.away || 0);
  const scores = Object.values(r.scores || {});
  const pct = r.accuracy?.solved ? (Math.min(r.accuracy.correct, r.accuracy.solved) / r.accuracy.solved) * 100 : null;
  // 칭찬
  if (r.focus >= 4) out.push('focusGood');
  if ((c.question || 0) >= 2) out.push('askGood');
  if ((c.explain || 0) >= 1) out.push('explainGood');
  if (hw.status === 'done' && !hw.exempt) out.push('hwGood');
  if (fix.total > 0 && fix.done >= fix.total) out.push('fixAll');
  if (hw.process === 'enough') out.push('processGood');
  if (r.wrongNote === 'good') out.push('noteGood');
  if (scores.some((x) => x?.result === 'pass')) out.push('testReady');
  if (neg === 0 && r.focus >= 4) out.push('attitudeGood');
  // 보완
  if (hw.process === 'weak' || hw.process === 'poor') out.push('skipProcess');
  if (hw.status === 'undone' || hw.status === 'missing' || hw.status === 'partial') out.push('hwHabit');
  if (fix.total > 0 && fix.done < fix.total) out.push('fixLeft');
  if (r.understanding === 'low' || (pct != null && pct < 60)) out.push('conceptReview');
  if (r.understanding === 'mid') out.push('reviewAtHome');
  if ((r.focus && r.focus <= 2) || (c.offTask || 0) + (c.sleepy || 0) >= 2) out.push('focusLow');
  if ((c.question || 0) === 0 && (r.understanding === 'low' || (pct != null && pct < 60))) out.push('askMore');
  if (scores.some((x) => x?.result === 'retry')) out.push('testReview');
  if ((r.materialsMissing || []).length > 0) out.push('materials');
  if ((c.phone || 0) >= 1) out.push('phoneGuide');
  // 안내·부탁
  if ((c.sleepy || 0) >= 2) out.push('sleep');
  if (hw.status === 'undone' || hw.status === 'missing') out.push('checkHwTime');
  return [...new Set(out)];
}

// 반 표시 이름 — '반 이름 · 담당 선생님'. 반 이름 끝에 선생님 이름을 직접 써 둔 경우는 떼어 내어 두 번 나오지 않게 한다.
export function classLabel(c) {
  if (!c) return '';
  let name = String(c.name || '').trim();
  const t = String(c.teacherName || '').trim();
  if (!t) return name;
  // 이름 끝이 선생님 이름이면 떼고, 그 앞의 구분 기호(· - / | 공백 괄호)도 지운다
  if (name.endsWith(t) && name !== t) {
    let base = name.slice(0, -t.length);
    base = base.replace(/[\s·ㆍ・\-–—/|(]+$/u, '').trim();
    if (base) name = base;
  }
  return `${name} · ${t}`;
}
export const labelOf = (list, v) => list.find((o) => o.v === v)?.label ?? '';

// ── 테스트 점수 (균등 배점) ─────────────────────────────
const emptyScorePartLocal = () => ({ total: 0, correct: 0, date: '' });

// 요일 키 (Date.getDay 순서)
export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
// 그 날짜가 이 반의 수업 요일인지 — 모르면 null
export function isClassDay(dateStr, days) {
  if (!dateStr || !days?.length) return null;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return days.includes(DAY_KEYS[d.getDay()]);
}
// 이 반의 다음 수업일 (from 다음 날부터 14일 안에서 첫 수업 요일) — 요일을 모르면 ''
export function nextClassDate(from, days) {
  if (!from || !days?.length) return '';
  const d = new Date(`${from}T00:00:00`);
  for (let i = 1; i <= 14; i++) {
    d.setDate(d.getDate() + 1);
    if (days.includes(DAY_KEYS[d.getDay()])) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return '';
}
// 📌 예고 항목 목록 [{ k, label, scope, date }] — 켜진 것만. 항목마다 날짜를 따로 둘 수 있다 (items[k].date, 없으면 plan.date) — 2026-10-21
export const planItems = (plan) => PLAN_ITEMS.filter((p) => plan?.items?.[p.k]?.on).map((p) => ({ k: p.k, label: p.label, scope: String(plan.items[p.k].scope || '').trim(), date: String(plan.items[p.k].date || plan.date || '') }));
const itemText = (x) => (x.scope ? `${x.label}(${x.scope})` : x.label);
// 날짜별 묶음 [{ date, items, text }] — 날짜 순
export const planByDate = (plan) => {
  const m = new Map();
  planItems(plan).forEach((x) => { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, items]) => ({ date, items, text: items.map(itemText).join(' · ') }));
};
// 한 줄 글자: 날짜가 하나면 항목만, 여럿이면 '10/22 백지테스트 · 체킹테스트 / 10/24 월말테스트'
export const planText = (plan) => { const g = planByDate(plan); return g.length <= 1 ? (g[0]?.text || '') : g.map((x) => `${shortDate(x.date)} ${x.text}`).join(' / '); };
// 오늘 예정(todayPlan)의 실시 여부 — date 를 주면 그 날짜(또는 지나간 날짜) 항목만, 다가올 항목은 뺀다
export const todayPlanStatus = (r, date = '') => planItems(r?.todayPlan).filter((x) => !date || !x.date || x.date <= date)
  .map((x) => ({ ...x, done: !!PLAN_ITEMS.find((p) => p.k === x.k)?.done(r), stale: !!(date && x.date && x.date < date) }));
// 다가올 예정 — todayPlan 에 실려 온 항목 중 아직 날짜가 안 된 것 + 오늘 새로 적은 nextPlan
export const upcomingPlan = (r, date) => {
  const m = {};
  planItems(r?.todayPlan).filter((x) => x.date && x.date > date).forEach((x) => { m[x.k] = x; });
  planItems(r?.nextPlan).forEach((x) => { m[x.k] = x; });
  const list = Object.values(m).sort((a, b) => a.date.localeCompare(b.date));
  return planByDate({ date: '', items: Object.fromEntries(list.map((x) => [x.k, { on: true, scope: x.scope, date: x.date }])) });
};
// 지난 기록들의 예고를 모아 오늘 기록에 실을 것 { from, items } — 항목별로 가장 나중에 적은 것.
//   살아 있는 항목: 날짜가 오늘 이후이거나, 날짜는 지났지만 그 뒤로 수업 기록이 없어 아직 실시 못 한 것 (지난 예고로 표시)
export function carryPlan(prevRecords, today) {
  const rows = (prevRecords || []).filter((x) => x && x.date && x.date < today).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) return null;
  const last = rows[rows.length - 1].date; const picked = {};
  rows.forEach((row) => {
    const plan = row.record?.nextPlan; if (!plan) return; const at = Number(plan.at) || 0;
    planItems(plan).forEach((x) => {
      if (!x.date || x.date <= row.date) return; // 그 기록 날짜 이전의 예고는 의미 없음
      const alive = x.date >= today || x.date > last;
      if (!alive) return;
      if (!picked[x.k] || at >= picked[x.k].at) picked[x.k] = { on: true, scope: x.scope, date: x.date, at };
    });
  });
  if (!Object.keys(picked).length) return null;
  const items = Object.fromEntries(Object.entries(picked).map(([k, v]) => [k, { on: true, scope: v.scope, date: v.date }]));
  const sig = Object.entries(items).map(([k, v]) => `${k}:${v.date}:${v.scope}`).sort().join('|');
  return { from: last, items, sig };
}

export const scoreCfg = (k) => SCORE_TESTS.find((t) => t.k === k);
const round1 = (n) => Math.round(n * 10) / 10;
// 문항당 배점 (100점 ÷ 문항 수)
export const perPoint = (total) => (total > 0 ? round1(100 / total) : null);
// 한 묶음의 점수
export function partScore(p) {
  const total = p?.total || 0;
  if (!total) return null;
  return round1((Math.min(p.correct || 0, total) / total) * 100);
}
// 테스트 전체 합계 (문항 기준 균등 배점)
export function scoreTotals(entry, cfg) {
  let total = 0;
  let correct = 0;
  const add = (p) => { total += p?.total || 0; correct += Math.min(p?.correct || 0, p?.total || 0); };
  if (cfg?.groups) Object.values(entry?.groups || {}).forEach((g) => Object.values(g.rounds || {}).forEach(add));
  else Object.values(entry?.parts || {}).forEach(add);
  return { total, correct, score: total ? round1((correct / total) * 100) : null };
}
export function groupTotals(g) {
  let total = 0;
  let correct = 0;
  Object.values(g?.rounds || {}).forEach((p) => { total += p?.total || 0; correct += Math.min(p?.correct || 0, p?.total || 0); });
  return { total, correct, score: total ? round1((correct / total) * 100) : null };
}
// 📝 백지테스트 1·2단계 (2026-11-12) — entry.stages = { s1: { score, max }, s2: { score, max } }
//    합계는 parts.main = { total: 만점 합, correct: 점수 합 } 에 넣어 두므로 환산 점수·보고서 연동은 예전 그대로 돈다.
//    한 단계만 본 날은 그 단계만 합산한다 (안 본 단계가 0점으로 들어가지 않게).
export const BLANK_STAGES = [
  { k: 's1', label: '1단계', hint: '빈칸 채우기', max: 50 },
  { k: 's2', label: '2단계', hint: '완전 백지', max: 100 },
];
export function stageSum(entry) {
  if (!entry?.stages) return null;
  const parts = BLANK_STAGES.map((s) => ({ ...s, max: Number(entry.stages[s.k]?.max) || s.max, score: entry.stages[s.k]?.score }))
    .filter((p) => p.score != null && p.score !== '');
  if (!parts.length) return null;
  const sum = round1(parts.reduce((a, p) => a + Number(p.score), 0));
  const max = parts.reduce((a, p) => a + p.max, 0);
  return { parts, sum, max, score100: round1((sum / max) * 100) }; // score100: 합산 점수를 100점 만점으로 환산
}
// '1단계 40/50 · 2단계 80/100 · 합산 100점 중 80점' (단계 입력이 없으면 '')
export function stageText(entry) {
  const s = stageSum(entry);
  if (!s) return '';
  return [...s.parts.map((p) => `${p.label} ${p.score}/${p.max}`), `합산 100점 중 ${s.score100}점`].join(' · ');
}
// 단계 점수를 고친 뒤 합계(parts.main)를 다시 맞춘다 — update() 안에서 부른다
export function setBlankStage(entry, k, patch) {
  const def = BLANK_STAGES.find((s) => s.k === k);
  entry.stages = entry.stages || {};
  const cur = { score: null, max: def.max, ...(entry.stages[k] || {}), ...patch };
  cur.max = Math.max(1, Math.min(1000, Number(cur.max) || def.max));
  if (cur.score != null) cur.score = Math.max(0, Math.min(cur.max, Number(cur.score) || 0));
  entry.stages[k] = cur;
  const s = stageSum(entry);
  entry.parts.main = { ...(entry.parts.main || {}), total: s ? s.max : 0, correct: s ? s.sum : 0 };
}
// 점수를 입력한 테스트 목록
export const activeScores = (r) => SCORE_TESTS.filter((t) => r?.scores?.[t.k]).map((t) => ({ cfg: t, entry: r.scores[t.k] }));
// '2026-09-15' → '9/15'
export const shortDate = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');

// 📖 오늘 수업한 내용 — '3단원 일차방정식 · p.52~60'
// 📖 오늘 수업 / 📋 오늘 내는 숙제 — 여러 건이면 ' / ' 로 잇는다. 예: '쎈 중1 2학기 · 4단원 함수 · p.52~60'
export const lessonText = (r) => contentDefaults(r || {}).lessons.map(lessonItemText).filter(Boolean).join(' / ');
export const homeworkText = (r) => contentDefaults(r || {}).homeworks.map(homeworkItemText).filter(Boolean).join(' / ');
// 📋 숙제를 한 줄씩 — 학부모 안내에서 '①  쎈 중1 2학기 · p.84~89' 처럼 번호를 붙여 읽기 쉽게 (2026-10-14)
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];
export const homeworkLines = (r) => contentDefaults(r || {}).homeworks.map(homeworkItemText).filter(Boolean).map((t, i) => `${CIRCLED[i] || `${i + 1}.`} ${t}`);

export function withDefaults(r) {
  const base = emptyRecord();
  if (!r) return base;
  return {
    ...base,
    ...r,
    ...contentDefaults(r), // 수업 내용·숙제 목록 (예전 한 건짜리 필드도 목록으로 읽는다)
    attendance: { ...base.attendance, ...(r.attendance || {}) },
    homework: {
      ...base.homework,
      ...(r.homework || {}),
      quality: { ...(r.homework?.quality || {}) },
      essay: { ...base.homework.essay, ...(r.homework?.essay || {}) },
      fix: {
        ...base.homework.fix,
        ...(r.homework?.fix || {}),
        timer: { ...base.homework.fix.timer, ...(r.homework?.fix?.timer || {}) },
      },
    },
    wrongNote: typeof r.wrongNote === 'string' || r.wrongNote == null ? r.wrongNote ?? null : (r.wrongNote.status ?? null),
    wrongNoteWrite: {
      ...base.wrongNoteWrite,
      ...(r.wrongNoteWrite || {}),
      // 예전 기록: wrongNoteCount(정리한 개수)만 있던 형태
      ...(r.wrongNoteWrite ? {} : r.wrongNoteCount ? { done: r.wrongNoteCount } : {}),
    },
    wrongNoteSolve: { ...base.wrongNoteSolve, ...(r.wrongNoteSolve || {}) },
    study: {
      ...base.study,
      ...(r.study || {}),
      // 집중 시간은 이제 분을 직접 입력한다 — 예전 타이머가 '돌아가는 중'으로 남은 기록은 멈춘 값으로 고정
      timer: { ...base.study.timer, ...(r.study?.timer || {}), runningSince: null },
    },
    solveTimer: { ...base.solveTimer, ...(r.solveTimer || {}), laps: Array.isArray(r.solveTimer?.laps) ? [...r.solveTimer.laps] : [] },
    counts: { ...(r.counts || {}) },
    events: Array.isArray(r.events) ? r.events : [],
    stamps: { ...(r.stamps || {}) },
    accuracy: { ...base.accuracy, ...(r.accuracy || {}) },
    tests: Object.fromEntries(
      Object.entries(r.tests || {}).map(([k, v]) => [k, { ...emptyTest(), ...(v || {}) }]),
    ),
    scores: Object.fromEntries(
      Object.entries(r.scores || {}).map(([k, v]) => {
        const cfg = scoreCfg(k);
        if (!cfg) return [k, v];
        const base = emptyScoreEntry(cfg);
        if (cfg.groups) {
          return [k, {
            scope: v?.scope || '',
            groups: Object.fromEntries(cfg.groups.map((g) => {
              const cur = v?.groups?.[g.k] || {};
              return [g.k, {
                date: cur.date || '',
                rounds: Object.fromEntries(g.rounds.map((rd) => [rd, { ...emptyScorePartLocal(), ...(cur.rounds?.[rd] || {}) }])),
              }];
            })),
          }];
        }
        return [k, {
          date: v?.date || '',
          scope: v?.scope || '', // 📝 시험 범위
          // 난이도(일일·주간: 선택, 월말·정기고사: 최상 고정) · 실제 시험일(오답 테스트) — 여기서 빼먹으면 저장할 때마다 사라진다
          ...(cfg.difficulty ? { difficulty: cfg.difficulty === 'choose' ? (v?.difficulty || '') : cfg.difficulty } : {}),
          ...(cfg.sourceDate ? { sourceDate: v?.sourceDate || '' } : {}),
          ...(cfg.result ? { result: v?.result || '', nextScope: v?.nextScope || '' } : {}),
          // 📋 몰입관 웹앱 보고서(채점판·직접 입력)에서 넘어온 시험 — 보고서에서 고친다 (여기서는 잠금)
          ...(v?.fromReport ? { fromReport: true, reportAt: Number(v.reportAt) || 0, graded: !!v.graded } : {}),
          // 📝 백지테스트 1·2단계 점수 — 여기서 빼먹으면 저장할 때마다 사라진다
          ...(cfg.stages && v?.stages ? { stages: v.stages } : {}),
          parts: Object.fromEntries(cfg.parts.map((pt) => [pt.k, { ...emptyScorePartLocal(), ...(v?.parts?.[pt.k] || {}) }])),
        }];
      }),
    ),
    materialsMissing: [...(r.materialsMissing || [])],
    chips: [...(r.chips || [])],
  };
}

export const isAbsent = (r) => r?.attendance?.status === 'absent';

// 보충 시간(분)
// 숙제: 약간 미완료 2 · 일부 완료 3 · 미완료/미지참 각 10
// 풀이과정: 약간 미흡 3 · 많이 미흡 7   (2026-10-02 하향 — 지난 기록은 저장된 summary.penaltyMin 그대로)
// 🎫 숙제 면제권을 쓴 날은 숙제·풀이과정 보충이 붙지 않는다
// 📘 숙제 해 온 비율 — 'partial'/'mostly' 는 percent(없으면 예전 기준값), 완료 100, 미완료·미지참 0, 그 외 null
export function homeworkPercentOf(h) {
  if (!h || !h.status) return null;
  if (h.status === 'done') return 100;
  if (h.status === 'undone' || h.status === 'missing') return 0;
  const p = Number(h.percent);
  if (p > 0 && p < 100) return p;
  return HOMEWORK.find((x) => x.v === h.status)?.legacyPercent ?? null;
}
// 📘 숙제 상태 글자 — '완료' · '70% 완료' · '미완료' · '미지참' (면제는 호출하는 쪽에서 먼저 처리)
export function homeworkLabel(h) {
  if (!h || !h.status) return '';
  if (h.status === 'done' || h.status === 'undone' || h.status === 'missing') return labelOf(HOMEWORK, h.status);
  const p = homeworkPercentOf(h);
  return p ? `${p}% 완료` : labelOf(HOMEWORK, h.status);
}
export const homeworkTone = (h) => (!h?.status ? 'ink' : h.status === 'done' ? 'good' : (h.status === 'undone' || h.status === 'missing') ? 'bad' : (homeworkPercentOf(h) >= 70 ? 'warn' : 'amber'));
// 숙제 보충(분): 안 한 10% 당 1분 (90% → 1 … 30% → 7), 미완료·미지참 10, 면제 0 (2026-10-21)
export const homeworkPenalty = (r) => {
  const h = r?.homework; if (!h || h.exempt || !h.status) return 0;
  if (h.status === 'undone' || h.status === 'missing') return 10;
  if (h.status === 'done') return 0;
  const p = homeworkPercentOf(h);
  return p ? Math.max(0, Math.round((100 - p) / 10)) : (HOMEWORK.find((x) => x.v === h.status)?.penalty || 0);
};
export const processPenalty = (r) => (r?.homework?.exempt ? 0 : HOMEWORK_PROCESS.find((p) => p.v === r?.homework?.process)?.penalty || 0);
// 교정 행동(휴대폰·딴짓·졸음·자리이탈·착수 지연) 1회당 보충 시간 합 — 참여 감면 전
export function behaviorPenaltyRaw(r) {
  const c = r?.counts || {};
  return COUNTERS.filter((x) => x.penalty).reduce((s, x) => s + (c[x.k] || 0) * x.penalty, 0);
}
// 🙋 참여 감면 — 질문·설명발표 1회당 1분, 하루 최대 PARTICIPATION_CREDIT_MAX 분. '그날 태도 보충'만 줄이고 숙제·풀이과정 보충은 건드리지 않는다.
export function participationCredit(r) {
  const c = r?.counts || {};
  const n = COUNTERS.filter((x) => x.credit).reduce((s, x) => s + (c[x.k] || 0) * x.credit, 0);
  return Math.min(PARTICIPATION_CREDIT_MAX, n, behaviorPenaltyRaw(r));
}
export const participationCount = (r) => COUNTERS.filter((x) => x.credit).reduce((s, x) => s + (r?.counts?.[x.k] || 0), 0);
// 교정 행동 보충 (참여 감면 후, 0분 아래로는 안 내려감)
export function behaviorPenalty(r) {
  return Math.max(0, behaviorPenaltyRaw(r) - participationCredit(r));
}
// 🆕 능동 행동(질문·설명발표) 1회당 몰입의 탑 층수 — COUNTERS.tower(기본 0.3층)
export function towerFloorBonus(r) {
  const c = r?.counts || {};
  const v = COUNTERS.filter((x) => x.tower).reduce((s, x) => s + (c[x.k] || 0) * x.tower, 0);
  return Math.round(v * 10) / 10;
}

// 📓 오답노트 미작성 보충 (면제권을 쓴 날은 없음)
export const wrongNotePenalty = (r) => (r?.wrongNoteExempt ? 0 : WRONG_NOTE.find((w) => w.v === r?.wrongNote)?.penalty || 0);
// 📓 오답노트 안 푼 개수 누적 보충 — 저장 때 applyBacklog 가 record.wrongNoteBacklog 에 적어 둔 값
export const backlogPenalty = (r) => Number(r?.wrongNoteBacklog?.min) || 0;
// 📓 안 푼 개수 누적 계산 — rows: 이 학생의 다른 날 기록 [{ date, solveTotal, solveDone, backlogMin }], today: 오늘 날짜, rec: 오늘 기록(없으면 null)
//    보충이 붙은 가장 최근 날(오늘 이전) 다음 날부터 센다. 시행일(WN_BACKLOG_START) 이전은 세지 않는다. 밀린 것을 더 풀면(done > total) 그만큼 줄어든다.
export function computeBacklog(rows, today, rec = null) {
  const prev = (rows || []).filter((x) => x && x.date && x.date < today && x.date >= WN_BACKLOG_START);
  const reset = prev.filter((x) => (x.backlogMin || 0) > 0).map((x) => x.date).sort().pop() || '';
  // adjust: ✂ 선생님이 수동으로 줄인 개수 (그날 기록의 wrongNoteBacklogAdjust.n) — 2026-10-28
  const prior = prev.filter((x) => x.date > reset).reduce((s, x) => s + ((Number(x.solveTotal) || 0) - (Number(x.solveDone) || 0) - (Number(x.adjust) || 0)), 0);
  const todayN = rec && rec.attendance?.status && today >= WN_BACKLOG_START ? ((Number(rec.wrongNoteSolve?.total) || 0) - (Number(rec.wrongNoteSolve?.done) || 0) - (Number(rec.wrongNoteBacklogAdjust?.n) || 0)) : 0;
  return { prior, count: Math.max(0, prior + todayN), reset };
}
// 저장 직전 — 오늘 누적이 20개 이상이면 보충을 붙이고(20개마다 30분), 아니면 뗀다
export function applyBacklog(rec, rows, today) {
  if (!rec || !rec.attendance?.status || isAbsent(rec) || today < WN_BACKLOG_START) return rec;
  const { count } = computeBacklog(rows, today, rec);
  const n = Math.floor(count / WN_BACKLOG_LIMIT);
  const next = n > 0 ? { count, min: n * WN_BACKLOG_PENALTY, at: today } : null;
  const cur = rec.wrongNoteBacklog || null;
  if ((cur?.min || 0) === (next?.min || 0) && (cur?.count || 0) === (next?.count || 0)) return rec;
  return { ...rec, wrongNoteBacklog: next };
}
// 자동 계산 보충 (감면 전)
export const penaltyMinAuto = (r) => (isAbsent(r) ? 0 : homeworkPenalty(r) + processPenalty(r) + behaviorPenalty(r) + wrongNotePenalty(r) + backlogPenalty(r));
// ✂️ 선생님 감면 적용 후 — 0분 아래로는 안 내려간다
export const penaltyAdjustMin = (r) => Math.min(0, Number(r?.penaltyAdjust?.min) || 0);
export function penaltyMin(r) {
  const auto = penaltyMinAuto(r);
  if (!auto) return 0;
  return Math.max(0, auto + penaltyAdjustMin(r));
}

// 보충 사유 목록 — 안내문·상세에 그대로 사용
export function penaltyReasons(r) {
  const out = [];
  const hp = homeworkPenalty(r);
  if (hp) out.push({ label: `숙제 ${homeworkLabel(r.homework)}`, min: hp });
  const pp = processPenalty(r);
  if (pp) out.push({ label: `풀이과정 ${labelOf(HOMEWORK_PROCESS, r.homework.process)}`, min: pp });
  const wp = wrongNotePenalty(r);
  if (wp) out.push({ label: '📓 오답노트 미작성', min: wp });
  const bp = backlogPenalty(r);
  if (bp) out.push({ label: `📓 오답노트 안 푼 개수 누적 ${r.wrongNoteBacklog?.count || 0}개`, min: bp });
  COUNTERS.filter((x) => x.penalty && (r?.counts?.[x.k] || 0) > 0)
    .forEach((x) => out.push({ label: `${x.label} ${r.counts[x.k]}회`, min: r.counts[x.k] * x.penalty }));
  const credit = participationCredit(r);
  if (credit > 0) out.push({ label: `🙋 질문·발표 ${participationCount(r)}회 참여 감면`, min: -credit });
  const adj = penaltyAdjustMin(r);
  if (adj < 0 && penaltyMinAuto(r) > 0) out.push({ label: `✂️ 선생님 감면${r.penaltyAdjust?.reason ? ` (${r.penaltyAdjust.reason})` : ''}`, min: Math.max(adj, -penaltyMinAuto(r)) });
  return out;
}

// 45 → '45분', 72 → '1시간 12분'
export function fmtMin(m) {
  const n = Math.max(0, Math.round(m || 0));
  if (n < 60) return `${n}분`;
  const h = Math.floor(n / 60);
  const rest = n % 60;
  return rest ? `${h}시간 ${rest}분` : `${h}시간`;
}

export { MAKEUP_CONFIRM_MIN, MAKEUP_LOOKBACK_DAYS };
export const isMakeupConfirmed = (min) => (min || 0) >= MAKEUP_CONFIRM_MIN;

// 누적 집계 시작일 (YYYY-MM-DD)
export function lookbackDate(days = MAKEUP_LOOKBACK_DAYS, base = new Date()) {
  const d = new Date(base);
  d.setDate(d.getDate() - days);
  return todayStr(d);
}

// 오답 수정: 남은 개수 (총 - 완료)
export function fixLeft(r) {
  const { total = 0, done = 0 } = r?.homework?.fix || {};
  return Math.max(0, total - Math.min(done, total));
}
export const hasFix = (r) => (r?.homework?.fix?.total || 0) > 0;

// 체크한 테스트 목록 (라벨 + 값)
export function activeTests(r) {
  return TEST_TYPES.filter((t) => r?.tests?.[t.k]).map((t) => ({ ...t, v: r.tests[t.k] }));
}
export const testLeft = (v) => Math.max(0, (v?.total || 0) - Math.min(v?.done || 0, v?.total || 0));
// 개수를 넣었으면 개수로, 아니면 직접 고른 상태로 판단
export function testDone(v) {
  if (v?.total > 0) return v.done >= v.total;
  return v?.status === 'done';
}

// 타이머 — 진행 중이면 현재 시각까지 더해서 계산
export function timerMs(t) {
  const acc = t?.elapsedMs || 0;
  return acc + (t?.runningSince ? Math.max(0, Date.now() - t.runningSince) : 0);
}
export const isRunning = (t) => !!t?.runningSince;

// 12:05 · 1:02:30 형태
export function fmtDur(ms) {
  const total = Math.max(0, Math.round((ms || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}
export const fixElapsedMs = (r) => timerMs(r?.homework?.fix?.timer);
export const studyMs = (r) => timerMs(r?.study?.timer);
export const studyMin = (r) => Math.round(studyMs(r) / 60000);

// ⏱ 문제 풀이 타이머 요약 — 푼 문제 수 · 총 시간 · 평균 · 가장 오래 걸린 문제
// ⏱ 문제 풀이 시간 — 총 시간(elapsedMs + 돌아가는 중이면 지금까지) ÷ 푼 문항(accuracy.solved) = 문제당 평균
//   예전 기록(문제별 랩 laps)은 그 합을 총 시간으로, 랩 수를 문제 수로 본다.
export function solveStats(r) {
  const t = r?.solveTimer || {};
  const laps = (t.laps || []).map((x) => Number(x) || 0).filter((x) => x > 0);
  const legacy = laps.reduce((a, b) => a + b, 0);
  const own = (Number(t.elapsedMs) || 0) + (t.runningSince ? Math.max(0, Date.now() - t.runningSince) : 0);
  const totalMs = own > 0 ? own : legacy;
  const solved = Number(r?.accuracy?.solved) || 0;
  const count = solved > 0 ? solved : (own > 0 ? 0 : laps.length);
  return {
    totalMs, count, avgMs: count && totalMs ? Math.round(totalMs / count) : 0,
    running: !!t.runningSince, maxMs: 0, minMs: 0, maxNo: 0, laps: own > 0 ? [] : laps,
  };
}
// ✎ 시간 직접 고치기 — 창에 적은 값을 ms 로. '20' → 20분, '3:05' → 3분 5초, '1:02:30' → 1시간 2분 30초. 잘못 적으면 null
export function parseDurMs(text) {
  const t = String(text || '').trim().replace(/분/g, ':').replace(/초/g, '').replace(/\s+/g, '');
  if (!t) return null;
  const parts = t.split(':').filter((x) => x !== '');
  if (parts.some((x) => !/^\d+$/.test(x))) return null;
  const n = parts.map(Number);
  const ms = n.length === 1 ? n[0] * 60000 : n.length === 2 ? (n[0] * 60 + n[1]) * 1000 : n.length === 3 ? (n[0] * 3600 + n[1] * 60 + n[2]) * 1000 : NaN;
  return Number.isFinite(ms) ? ms : null;
}
// ✎ 시각 직접 고치기 — '14:05' / '1405' / '2시 5분' → 'HH:MM', 잘못 적으면 null
export function parseHM(text) {
  const t = String(text || '').trim().replace(/시/g, ':').replace(/분/g, '').replace(/\s+/g, '');
  const m = t.match(/^(\d{1,2}):?(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
// ✎ 앱 안 대화창으로 묻는다 (브라우저 prompt 는 태블릿 PWA 에서 안 뜬다) — 취소하면 null
export const askDur = async (label, curMs) => {
  const v = await askText({ title: label, message: '시간을 적어 주세요 (예: 20 → 20분, 3:05 → 3분 5초)', value: fmtDur(curMs), inputMode: 'numeric' });
  if (v == null) return null;
  const ms = parseDurMs(v);
  if (ms == null) await notify('시간을 읽지 못했습니다. 예: 20 또는 3:05');
  return ms;
};
export const askHM = async (label, cur) => {
  const v = await askText({ title: label, message: '시각을 적어 주세요 (예: 14:05)', value: cur || nowHM(), inputMode: 'numeric' });
  if (v == null) return null;
  const hm = parseHM(v);
  if (hm == null) await notify('시각을 읽지 못했습니다. 예: 14:05');
  return hm;
};

// 3분 5초 / 45초 처럼 읽기 쉬운 길이
export function fmtSpan(ms) {
  const s = Math.round((Number(ms) || 0) / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m}분${s % 60 ? ` ${s % 60}초` : ''}` : `${s}초`;
}

// 'HH:MM' — 오답 수정 완료 시각 기록용
export function nowHM(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${z(d.getHours())}:${z(d.getMinutes())}`;
}

// ⏱ 카운터별 누른 시각 목록 — { toilet: ['14:12', '14:40'], … }
export function eventTimes(r) {
  const out = {};
  (r?.events || []).forEach((e) => { if (!e?.k) return; (out[e.k] = out[e.k] || []).push(e.at); });
  return out;
}
// '화장실 2회 (14:12, 14:40)' 형태 — 안내문·리포트 공통
export function countWithTimes(r, k, label) {
  const n = r?.counts?.[k] || 0;
  if (!n) return null;
  const t = eventTimes(r)[k] || [];
  return `${label} ${n}회${t.length ? ` (${t.join(', ')})` : ''}`;
}

// "총 n개 중 m개" 묶음 도우미
export const pairLeft = (p) => Math.max(0, (p?.total || 0) - Math.min(p?.done || 0, p?.total || 0));
export const hasPair = (p) => (p?.total || 0) > 0 || (p?.done || 0) > 0;
export const pairText = (p) => (p?.total ? `${Math.min(p.done || 0, p.total)}/${p.total}` : `${p?.done || 0}개`);

export function accuracyPct(r) {
  const { solved = 0, correct = 0 } = r?.accuracy || {};
  if (!solved) return null;
  return Math.round((Math.min(correct, solved) / solved) * 100);
}

export function accuracyZone(pct) {
  if (pct == null) return null;
  return ACCURACY_ZONES.find((z) => pct >= z.min);
}

// 단계별 완료 판정 — 진행률 표시에 사용
export function phaseDone(phase, r) {
  if (!r) return false;
  if (phase === 'arrival') {
    if (isAbsent(r)) return true;
    return !!r.attendance.status && (!!r.homework.status || !!r.homework.exempt) && (!!r.wrongNote || !!r.wrongNoteExempt);
  }
  if (phase === 'live') return isAbsent(r) || r.focus != null; // 착수는 2026-10-11 부터 '착수 지연' 횟수로 (단계 완료 조건에서 제외)
  if (phase === 'wrap') return isAbsent(r) || (!!r.blankTest && !!r.understanding);
  return false;
}

// 주의 플래그 — 교사가 수업 직후 챙겨야 할 학생
export function flagsOf(r) {
  const f = [];
  if (!r) return f;
  const a = r.attendance.status;
  if (a === 'absent') { f.push({ k: 'absent', label: '결석', tone: 'bad' }); return f; }
  if (a === 'late') f.push({ k: 'late', label: `지각${r.attendance.lateMin ? ` ${r.attendance.lateMin}분` : ''}`, tone: 'warn' });
  if (r.firstDay) f.push({ k: 'first', label: '🌱 첫 수업 (숙제·오답노트 면제)', tone: 'good' });
  if (r.homework.exempt && !r.firstDay) f.push({ k: 'hwx', label: r.homework.exemptGift ? '🎁 선물 면제' : '숙제 면제권', tone: 'good' });
  if (r.skipped?.wrongNote) f.push({ k: 'wns0', label: '지난 수업 오답노트 숙제 없음', tone: 'ink' });
  else if (r.wrongNoteExempt && !r.firstDay) f.push({ k: 'wnx', label: '오답노트 면제권', tone: 'good' });
  if (r.skipped?.essay) f.push({ k: 'es0', label: '지난 수업 논서술형 숙제 없음', tone: 'ink' });
  if (!r.homework.exempt && (r.homework.status === 'undone' || r.homework.status === 'missing'))
    f.push({ k: 'hw', label: `숙제 ${homeworkLabel(r.homework)}`, tone: 'bad' });
  if (!r.homework.exempt && (r.homework.status === 'partial' || r.homework.status === 'mostly'))
    f.push({ k: 'hwp', label: `숙제 ${homeworkLabel(r.homework)} · 보충 ${homeworkPenalty(r)}분`, tone: homeworkTone(r.homework) });
  if (r.homework.process === 'poor') f.push({ k: 'proc', label: `풀이과정 많이 미흡 · 보충 ${processPenalty(r)}분`, tone: 'bad' });
  else if (r.homework.process === 'weak') f.push({ k: 'proc', label: `풀이과정 약간 미흡 · 보충 ${processPenalty(r)}분`, tone: 'warn' });
  if (homeworkPenalty(r) >= 15) f.push({ k: 'hwpen', label: `숙제 보충 ${homeworkPenalty(r)}분`, tone: 'bad' });
  if (wrongNotePenalty(r)) f.push({ k: 'wnpen', label: `오답노트 미작성 · 보충 ${wrongNotePenalty(r)}분`, tone: 'bad' });
  if (backlogPenalty(r)) f.push({ k: 'wnbl', label: `오답노트 누적 ${r.wrongNoteBacklog.count}개 · 보충 ${backlogPenalty(r)}분`, tone: 'bad' });
  if (hasFix(r) && fixLeft(r) > 0) f.push({ k: 'fix', label: `오답수정 ${fixLeft(r)}개 남음`, tone: 'warn' });
  activeTests(r).forEach((t) => {
    if (testDone(t.v)) return;
    const left = testLeft(t.v);
    if (t.v.total > 0) f.push({ k: `test-${t.k}`, label: `${t.short} 수정 ${left}개 남음`, tone: 'warn' });
    else if (t.v.status === 'undone') f.push({ k: `test-${t.k}`, label: `${t.short} 수정 미완료`, tone: 'warn' });
  });
  if (r.conceptNote === 'undone') f.push({ k: 'cn', label: '개념노트 미완료', tone: 'warn' });
  if (r.blankNote === 'undone') f.push({ k: 'bn', label: '백지테스트 미완료', tone: 'warn' });
  if (r.wrongNote === 'none' && !wrongNotePenalty(r)) f.push({ k: 'wn', label: '오답노트 미작성', tone: 'warn' });
  if (r.wrongNote === 'partial') f.push({ k: 'wnp', label: `오답노트 작성 ${pairText(r.wrongNoteWrite)}`, tone: 'warn' });
  if (hasPair(r.wrongNoteSolve) && pairLeft(r.wrongNoteSolve) > 0)
    f.push({ k: 'wns', label: `오답 풀이 ${pairLeft(r.wrongNoteSolve)}개 남음`, tone: 'warn' });
  if (r.materialsMissing.length) f.push({ k: 'mat', label: `준비물 ${r.materialsMissing.length}`, tone: 'warn' });
  const c = r.counts || {};
  if ((c.phone || 0) >= FLAG_RULES.phoneMax) f.push({ k: 'phone', label: `휴대폰 ${c.phone}회`, tone: 'bad' });
  if ((c.offTask || 0) >= FLAG_RULES.offTaskMax) f.push({ k: 'off', label: `딴짓 ${c.offTask}회`, tone: 'warn' });
  if ((c.sleepy || 0) >= 2) f.push({ k: 'sleep', label: `졸음 ${c.sleepy}회`, tone: 'warn' });
  if (r.focus != null && r.focus <= FLAG_RULES.focusMin) f.push({ k: 'focus', label: `몰입도 ${r.focus}`, tone: 'bad' });
  const pct = accuracyPct(r);
  if (pct != null && r.accuracy.solved >= FLAG_RULES.accuracyMinSolved && pct < FLAG_RULES.accuracyMin)
    f.push({ k: 'acc', label: `정답률 ${pct}%`, tone: 'bad' });
  if (r.blankTest === 'retry') f.push({ k: 'blank', label: '백지 재시험', tone: 'bad' });
  return f;
}

export function positiveCount(r) {
  const c = r?.counts || {};
  return COUNTERS.filter((x) => x.sign === '+').reduce((s, x) => s + (c[x.k] || 0), 0);
}
export function negativeCount(r) {
  const c = r?.counts || {};
  return COUNTERS.filter((x) => x.sign === '-').reduce((s, x) => s + (c[x.k] || 0), 0);
}
// 물 마시기·화장실 등 자리 비움 횟수
export function neutralCount(r) {
  const c = r?.counts || {};
  return COUNTERS.filter((x) => x.sign === 'n').reduce((s, x) => s + (c[x.k] || 0), 0);
}

// 반 전체 요약
export function classSummary(students, records) {
  const rs = students.map((s) => withDefaults(records[s.id]));
  const present = rs.filter((r) => r.attendance.status && r.attendance.status !== 'absent').length;
  const hwDone = rs.filter((r) => r.homework.status === 'done').length;
  const hwPoorProcess = rs.filter((r) => r.homework.process === 'poor').length;
  const hwChecked = rs.filter((r) => r.homework.status).length;
  const flagged = students.filter((s) => flagsOf(withDefaults(records[s.id])).some((f) => f.tone === 'bad')).length;
  const focusVals = rs.filter((r) => r.focus != null).map((r) => r.focus);
  const focusAvg = focusVals.length ? focusVals.reduce((a, b) => a + b, 0) / focusVals.length : null;
  const solved = rs.reduce((s, r) => s + (r.accuracy.solved || 0), 0);
  const correct = rs.reduce((s, r) => s + Math.min(r.accuracy.correct || 0, r.accuracy.solved || 0), 0);
  const blankPass = rs.filter((r) => r.blankTest === 'pass').length;
  const studyVals = rs.filter((r) => studyMs(r) > 0).map((r) => studyMs(r));
  const studyAvgMin = studyVals.length ? Math.round(studyVals.reduce((a, b) => a + b, 0) / studyVals.length / 60000) : null;
  const penaltyTotal = rs.reduce((sum, r) => sum + penaltyMin(r), 0);
  const penaltyStudents = rs.filter((r) => penaltyMin(r) > 0).length;
  return {
    total: students.length, present, hwDone, hwChecked, hwPoorProcess, flagged, focusAvg,
    solved, correct, blankPass, penaltyTotal, penaltyStudents, studyAvgMin, studyCount: studyVals.length,
  };
}

// ── 학부모 안내문 생성 ──────────────────────────────────────
export function parentMessage({ student, record, date, className, academyName = '파란수학학원 몰입관' }) {
  const r = withDefaults(record);
  const d = new Date(date + 'T00:00:00');
  const md = `${d.getMonth() + 1}월 ${d.getDate()}일`;
  const L = [];
  L.push(`[${academyName}] ${student.name} 학생 ${md} 수업 안내`);
  L.push('');
  if (isAbsent(r)) {
    L.push('· 출결: 결석');
    L.push('· 결석한 수업 범위는 다음 등원 시 보충 지도하겠습니다.');
  } else {
    const att = labelOf(ATTENDANCE, r.attendance.status) || '출석';
    L.push(`· 출결: ${att}${r.attendance.status === 'late' && r.attendance.lateMin ? ` (${r.attendance.lateMin}분)` : ''}`);
    if (r.firstDay) L.push('· 🌱 첫 수업: 처음 등록한 학생의 첫 수업이라 지난 숙제·오답노트 검사는 없습니다');
    else {
      if (r.homework.exempt) L.push(r.homework.exemptGift ? '· 숙제: 🎁 선생님 선물 숙제 면제' : '· 숙제: 🎫 숙제 면제권 사용');
      if (r.skipped?.wrongNote) L.push('· 오답노트: 지난 수업에 숙제를 내지 않아 검사 없음');
      else if (r.wrongNoteExempt) L.push('· 오답노트: 🎫 오답노트 면제권 사용');
      if (r.skipped?.essay) L.push('· 논서술형: 지난 수업에 숙제를 내지 않아 검사 없음');
    }
    if (r.homework.status && !r.homework.exempt) {
      let hw = homeworkLabel(r.homework);
      const hpct = homeworkPercentOf(r.homework);
      if (hpct && hpct < 100) hw += ` (${100 - hpct}% 안 함)`;
      const done = r.homework.status !== 'undone' && r.homework.status !== 'missing';
      const detail = [];
      if (done && r.homework.process) detail.push(`풀이과정 ${labelOf(HOMEWORK_PROCESS, r.homework.process)}`);
      if (r.homework.essay?.total > 0) detail.push(`논서술형 ${Math.min(r.homework.essay.done, r.homework.essay.total)}/${r.homework.essay.total}개${r.homework.essay.process ? ` (${labelOf(ESSAY_PROCESS, r.homework.essay.process)})` : ''}`);
      const q = HOMEWORK_QUALITY.filter((x) => r.homework.quality[x.k]).map((x) => x.label);
      if (done && q.length) detail.push(`${q.join('·')} 확인`);
      if (detail.length) hw += ` · ${detail.join(', ')}`;
      L.push(`· 숙제: ${hw}`);
      if (hasFix(r)) {
        const parts = [];
        if (r.homework.fix.doneAt && fixLeft(r) === 0) parts.push(`${r.homework.fix.doneAt} 완료`);
        const dur = fixElapsedMs(r);
        if (dur >= 60000) parts.push(`${Math.round(dur / 60000)}분 소요`);
        const at = parts.length ? ` (${parts.join(', ')})` : '';
        L.push(`· 오답 수정: ${r.homework.fix.total}개 중 ${Math.min(r.homework.fix.done, r.homework.fix.total)}개 완료${at}`);
      }
    }
    activeTests(r).forEach((t) => {
      const parts = [];
      if (t.v.total > 0) parts.push(`${t.v.total}개 중 ${Math.min(t.v.done, t.v.total)}개 완료`);
      else if (t.v.status) parts.push(labelOf(DONE_UNDONE, t.v.status));
      if (parts.length) L.push(`· ${t.label} 오답 수정: ${parts.join(' · ')}`);
    });
    activeScores(r).forEach(({ cfg, entry }) => {
      const t = scoreTotals(entry, cfg);
      if (!t.total) return;
      if (cfg.groups) {
        L.push(`· ${cfg.label} (평균 ${t.score}점)`);
        cfg.groups.forEach((g) => {
          const gv = entry.groups[g.k];
          const gt = groupTotals(gv);
          if (!gt.total) return;
          const rounds = g.rounds
            .filter((rd) => gv.rounds[rd]?.total)
            .map((rd) => {
              const pv = gv.rounds[rd];
              const when = pv.date && pv.date !== gv.date ? `, ${shortDate(pv.date)} 응시` : '';
              return `${rd} ${Math.min(pv.correct, pv.total)}/${pv.total} (${partScore(pv)}점${when})`;
            })
            .join(', ');
          L.push(`   - ${g.label}${gv.date ? ` ${shortDate(gv.date)}` : ''}: ${rounds} → 평균 ${gt.score}점`);
        });
      } else if (cfg.parts.length > 1) {
        const parts = cfg.parts
          .filter((p) => entry.parts[p.k]?.total)
          .map((p) => {
            const pv = entry.parts[p.k];
            const when = pv.date ? `, ${shortDate(pv.date)} 응시` : '';
            return `${p.label} ${Math.min(pv.correct, pv.total)}/${pv.total} (${partScore(pv)}점${when})`;
          })
          .join(', ');
        L.push(`· ${cfg.label}${entry.date ? ` ${shortDate(entry.date)}` : ''}: ${parts} → 합계 ${t.score}점`);
      } else {
        const res = entry.result === 'pass' ? ' · 통과 ✓' : entry.result === 'retry' ? ' · 재시험' : '';
        L.push(`· ${cfg.label}${entry.date ? ` ${shortDate(entry.date)}` : ''}${entry.difficulty ? ` (난이도 ${entry.difficulty})` : ''}: ${cfg.scoreOnly ? (stageText(entry) || `100점 만점에 ${t.score}점`) : `${t.total}문항 중 ${t.correct}문항 정답 · ${t.score}점`}${res}`);
        if (entry.result === 'pass' && entry.nextScope) L.push(`   📌 다음 ${cfg.label} 범위: ${entry.nextScope}`);
      }
      if ((entry.scope || '').trim()) L.push(`   📝 시험 범위: ${entry.scope.trim()}`);
    });
    if (r.wrongNote || hasPair(r.wrongNoteWrite) || hasPair(r.wrongNoteSolve)) {
      const wn = [];
      if (r.wrongNote) wn.push(labelOf(WRONG_NOTE, r.wrongNote));
      if (hasPair(r.wrongNoteWrite)) wn.push(`작성 ${pairText(r.wrongNoteWrite)}개`);
      if (hasPair(r.wrongNoteSolve)) wn.push(`풀이 ${pairText(r.wrongNoteSolve)}개`);
      L.push(`· 오답노트: ${wn.join(' · ')}`);
    }
    if (r.materialsMissing.length)
      L.push(`· 준비물 미지참: ${MATERIALS.filter((m) => r.materialsMissing.includes(m.k)).map((m) => m.label).join(', ')}`);
    LIVE_NOTES.forEach((n) => {
      const held = r[`${n.k}Held`], scope = (r[`${n.k}Scope`] || '').trim();
      if (held === false) { L.push(`· ${n.label}: 오늘 실시하지 않음`); return; }
      if (r[n.k] || scope || held === true) L.push(`· ${n.label}: ${[scope && `범위 ${scope}`, r[n.k] ? labelOf(DONE_UNDONE, r[n.k]) : '실시'].filter(Boolean).join(' · ')}`);
    });
    const att2 = [];
    if (r.focus != null) att2.push(`몰입도 ${r.focus}/5 (${FOCUS_LABEL[r.focus]})`);
    // ⏱ 횟수 뒤에 누른 시각을 함께 적는다 — 예: 화장실 2회 (14:12, 14:40)
    const withT = (sign) => COUNTERS.filter((x) => x.sign === sign).map((x) => countWithTimes(r, x.k, x.label)).filter(Boolean);
    att2.push(...withT('+'));
    if (att2.length) L.push(`· 수업 태도: ${att2.join(', ')}`);
    if (studyMs(r) > 0) L.push(`· 집중 학습 시간: ${studyMin(r)}분`);
    { const st = solveStats(r); if (st.totalMs) L.push(`· 문제 풀이 시간: 총 ${fmtSpan(st.totalMs)}${st.count ? ` · ${st.count}문제 · 문제당 평균 ${fmtSpan(st.avgMs)}` : ''}`); }
    const neut = withT('n');
    if (neut.length) L.push(`· 자리 비움: ${neut.join(', ')}`);
    const neg = withT('-');
    if (neg.length) L.push(`· 지도 사항: ${neg.join(', ')}`);
    const pct = accuracyPct(r);
    if (pct != null) L.push(`· 문제풀이: ${r.accuracy.solved}문항 중 ${Math.min(r.accuracy.correct, r.accuracy.solved)}문항 정답 (${pct}%)`);
    { const ls = lessonText(r); if (ls) L.push(`· 오늘 수업: ${ls}`); }
    if (r.blankTest) L.push(`· 백지 테스트: ${labelOf(BLANK_TEST, r.blankTest)}`);
    if (r.understanding) L.push(`· 오늘 단원 이해도: ${labelOf(UNDERSTANDING, r.understanding)}`);
    if (penaltyMin(r)) {
      const why = penaltyReasons(r).map((x) => `${x.label} ${x.min}분`).join(', ');
      L.push(`· 보충: ${fmtMin(penaltyMin(r))} (${why})`);
    }
  }
  const chips = COMMENT_CHIPS.filter((c) => r.chips.includes(c.k)).map((c) => c.label);
  const comment = [chips.join(' '), r.comment].filter(Boolean).join(' ');
  if (comment) { L.push(''); L.push(`선생님 한마디: ${comment}`); }
  if (r.nextHomeworkExempt) { L.push(''); L.push(r.nextHomeworkGift ? '다음 숙제: 🎁 선생님 선물 면제로 없음' : '다음 숙제: 🎫 숙제 면제권 사용으로 없음'); }
  else if (homeworkText(r)) { L.push(''); L.push('다음 숙제'); homeworkLines(r).forEach((x) => L.push(`  ${x}`)); }
  if (r.nextWrongNoteExempt) L.push('다음 오답노트: 🎫 오답노트 면제권 사용으로 없음');
  if (r.nextSkip?.wrongNote || r.nextSkip?.essay) L.push(`다음 ${[r.nextSkip?.wrongNote && '오답노트', r.nextSkip?.essay && '논서술형'].filter(Boolean).join('·')} 숙제: 이번에는 내지 않았습니다`);
  // 📌 오늘 예정이었던 것 · 다음 수업 예고
  { const tp = todayPlanStatus(r, date); if (tp.length) L.push(`오늘 예정: ${tp.map((x) => `${x.label}${x.scope ? `(${x.scope})` : ''} ${x.done ? '실시 ✓' : '미실시'}`).join(' · ')}`); }
  upcomingPlan(r, date).forEach((g) => L.push(`${shortDate(g.date)} 예정: ${g.text}`));
  if (className) { L.push(''); L.push(`(${className})`); }
  return L.join('\n');
}

// 요일·시간을 "월·수·금 17:00~19:00" 형태로
export function formatSchedule({ days = [], startTime = '', endTime = '' } = {}) {
  const d = WEEKDAYS.filter((w) => days.includes(w.k)).map((w) => w.label).join('·');
  const t = startTime ? `${startTime}${endTime ? `~${endTime}` : ''}` : '';
  return [d, t].filter(Boolean).join(' ');
}

export function todayStr(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function prettyDate(s) {
  const d = new Date(s + 'T00:00:00');
  const w = '일월화수목금토'[d.getDay()];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w})`;
}
