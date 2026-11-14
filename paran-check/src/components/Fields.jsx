import React, { useEffect, useState } from 'react';
import {
  ATTENDANCE, HOMEWORK_PERCENTS, HOMEWORK_PARTIAL, HOMEWORK_PROCESS, homeworkPercentTone,
  HOMEWORK_QUALITY, ESSAY_PROCESS, WRONG_NOTE, MATERIALS, DONE_UNDONE, LIVE_NOTES, TEST_TYPES, emptyTest,
  START_SPEED, COUNTERS, FOCUS_LABEL, BLANK_TEST, UNDERSTANDING, COMMENT_CHIPS, PLAN_ITEMS,
  WN_BACKLOG_LIMIT, WN_BACKLOG_PENALTY, WN_BACKLOG_WARN,
} from '../config/checkItems.js';
import {
  accuracyPct, accuracyZone, penaltyMin, fixLeft, hasFix, nowHM, activeTests, testLeft, testDone, eventTimes, suggestedChips,
  studyMin, solveStats, fmtSpan, fmtDur, askDur, askHM, nextClassDate, fixElapsedMs, penaltyMinAuto, penaltyReasons, // fixElapsedMs: 10/6 '✎ 시간'에 쓰면서 import 를 빠뜨려 버튼이 죽어 있었다 (2026-10-13)
  homeworkPercentOf, homeworkTone, homeworkPenalty,
} from '../lib/logic.js';
import { Seg, Toggle, Counter, Stepper, FocusDots, Row, Pill, CountPair, TimerControl } from './ui.jsx';
import ScoreFields from './Scores.jsx';
import RetestPanel from './RetestPanel.jsx';
import { requestExemption, releaseExemption } from '../lib/exempt.js';
import { TEXTBOOK_GROUPS, GRADES, SEMESTERS } from '../config/textbooks.js';
import { genId } from '../lib/content.js';
import { askText, notify } from '../lib/dialog.js';

// 📚 교재 · 학년 · 학기 — 몰입관 웹앱 학습 보고서와 같은 교재 이름을 쓴다 (그대로 연동된다)
//   value: { textbook, custom, grade, semester } · defaultGrade: 교재를 처음 고를 때 채울 학년(학생 학년)
export function BookFields({ value, onChange, label, disabled, defaultGrade }) {
  const b = value || {};
  const pickBook = (tb) => onChange({ textbook: tb, ...(tb !== '기타' ? { custom: '' } : {}), ...(tb && !b.grade && GRADES.includes(defaultGrade) ? { grade: defaultGrade } : {}) });
  return (
    <div className="book-fields">
      <select className="inp book-sel" value={b.textbook || ''} disabled={disabled} aria-label={`${label} 교재`} onChange={(e) => pickBook(e.target.value)}>
        <option value="">교재 선택</option>
        {TEXTBOOK_GROUPS.map((g) => (
          <optgroup key={g.group} label={g.group}>{g.books.map((x) => <option key={x} value={x}>{x}</option>)}</optgroup>
        ))}
        <option value="기타">✏️ 기타 (직접 입력)</option>
      </select>
      {b.textbook === '기타' && (
        <input className="inp book-custom" value={b.custom || ''} disabled={disabled} placeholder="교재명" aria-label={`${label} 교재명`}
          onChange={(e) => onChange({ custom: e.target.value })} />
      )}
      <select className="inp book-grade" value={b.grade || ''} disabled={disabled} aria-label={`${label} 학년`} onChange={(e) => onChange({ grade: e.target.value })}>
        <option value="">학년</option>
        {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
      </select>
      {SEMESTERS.map((s) => (
        <Toggle key={s} on={b.semester === s} onClick={() => { if (!disabled) onChange({ semester: b.semester === s ? '' : s }); }}>{s}</Toggle>
      ))}
    </div>
  );
}

// 각 필드 묶음은 카드(간단)와 상세 시트(전체)에서 함께 씁니다.
// update(mutator) : mutator(draft) 로 기록을 수정

// 테스트 추가 버튼 — 눌러야 8종 목록이 펼쳐져 카드가 길어지지 않습니다
function TestPicker({ r, update }) {
  const [open, setOpen] = useState(false);
  const rest = TEST_TYPES.filter((t) => !r.tests[t.k]);
  if (!rest.length) return <span className="mute small">모든 테스트를 추가했습니다</span>;
  if (!open) return <Toggle onClick={() => setOpen(true)}>+ 테스트 추가</Toggle>;
  return (
    <div className="quick">
      {rest.map((t) => (
        <Toggle key={t.k} onClick={() => { update((d) => { d.tests[t.k] = emptyTest(); }); setOpen(false); }}>
          {t.label}
        </Toggle>
      ))}
      <Toggle onClick={() => setOpen(false)}>닫기</Toggle>
    </div>
  );
}

// 🎫 면제권 사용/취소 — 조건 확인·선생님 선물 처리는 lib/exempt.js
//   반환 { ok, gift } — on=false(취소)는 { ok }
async function toggleExemption({ ctx, type, on, date, scope, gift = false }) {
  const store = ctx?.store; const student = ctx?.student;
  if (on) return requestExemption({ store, student, type, date, scope, lessonDate: ctx?.lessonDate, gift });
  return { ok: await releaseExemption({ store, student, type, date }) };
}

export function ArrivalFields({ r, update, full, ctx, cum }) {
  // 지난 숙제에 쓰는 면제권의 기준 날짜 — 지난 수업 날짜(있으면), 없으면 '오늘 이전'
  const prevKey = cum?.carry?.from || `before-${ctx?.lessonDate || ''}`;
  return (
    <>
      <Row label="출결">
        <Seg size="sm" ariaLabel="출결" options={ATTENDANCE} value={r.attendance.status}
          onChange={(v) => update((d) => { d.attendance.status = v; if (v !== 'late') d.attendance.lateMin = 0; })} />
      </Row>
      {r.attendance.status === 'late' && (
        <Row label="지각">
          <Stepper label="분" value={r.attendance.lateMin || 0} max={120}
            onChange={(n) => update((d) => { d.attendance.lateMin = n; })} />
          <div className="quick">
            {[5, 10, 20, 30].map((m) => (
              <Toggle key={m} on={r.attendance.lateMin === m} onClick={() => update((d) => { d.attendance.lateMin = m; })}>{m}분</Toggle>
            ))}
          </div>
        </Row>
      )}
      {r.attendance.status !== 'absent' && (
        <>
          <Row label="숙제" sub="해 온 비율 · 안 한 10%당 보충 1분">
            {/* 📘 내림차순 한 줄: 완료 · 90% … 30% · 미완료 · 미지참 (2026-10-21). 비율을 누르면 status 'partial' + percent 로 저장 */}
            {(() => {
              const h = r.homework; const ex = !!h.exempt;
              const curP = !ex && HOMEWORK_PARTIAL.includes(h.status) ? homeworkPercentOf(h) : null;
              const setHw = (status, percent) => update((d) => {
                const same = d.homework.status === status && (status !== 'partial' || d.homework.percent === percent);
                d.homework.status = same ? null : status;
                d.homework.percent = same || status !== 'partial' ? null : percent;
                if (!same && d.homework.exempt) { d.homework.exempt = false; toggleExemption({ ctx, type: 'homework', on: false, date: prevKey, scope: 'prev' }); } // 숙제 상태를 누르면 면제권 체크는 풀린다 (미차감이면 사용 기록도 취소)
                if (same || status === 'undone' || status === 'missing') { d.homework.process = null; d.homework.quality = {}; }
              });
              return (
                <div className="seg seg-sm hw-seg" role="radiogroup" aria-label="숙제">
                  <button type="button" role="radio" aria-checked={!ex && h.status === 'done'} className={`seg-btn ${!ex && h.status === 'done' ? 'on tone-good' : ''}`} onClick={() => setHw('done')}>완료</button>
                  {HOMEWORK_PERCENTS.map((p) => (
                    <button key={p} type="button" role="radio" aria-checked={curP === p} title={`숙제의 ${p}%를 해 왔고 ${100 - p}%를 안 함 · 보충 ${Math.round((100 - p) / 10)}분`}
                      className={`seg-btn num ${curP === p ? `on tone-${homeworkPercentTone(p)}` : ''}`} onClick={() => setHw('partial', p)}>{p}%</button>
                  ))}
                  <button type="button" role="radio" aria-checked={!ex && h.status === 'undone'} className={`seg-btn ${!ex && h.status === 'undone' ? 'on tone-bad' : ''}`} onClick={() => setHw('undone')}>미완료</button>
                  <button type="button" role="radio" aria-checked={!ex && h.status === 'missing'} className={`seg-btn ${!ex && h.status === 'missing' ? 'on tone-bad' : ''}`} onClick={() => setHw('missing')}>미지참</button>
                </div>
              );
            })()}
            {/* 🎫 면제권 — 누르면 숙제 상태·보충이 비워지고 '면제권 사용'으로 기록된다 */}
            <Toggle tone="good" on={!!r.homework.exempt} title="지난번에 낸 숙제의 검사를 면제합니다 (면제권 1장 사용)"
              onClick={async () => {
                const on = !r.homework.exempt;
                const res = await toggleExemption({ ctx, type: 'homework', on, date: prevKey, scope: 'prev' });
                if (!res.ok) return;
                update((d) => {
                  d.homework.exempt = on; d.homework.exemptGift = on && !!res.gift;
                  if (on) { d.homework.status = null; d.homework.percent = null; d.homework.process = null; }
                });
              }}>
              {r.homework.exempt ? '✓ ' : ''}{r.firstDay && r.homework.exempt ? '🌱 첫 수업 면제' : r.homework.exemptGift ? '🎁 선생님 선물 면제' : '🎫 숙제 면제권'} <small>(지난 숙제)</small>
            </Toggle>
            {!r.homework.exempt && (
              <Toggle title="아주 특별한 경우 — 학생 면제권을 차감하지 않고 선생님이 선물합니다 (사유 기록)"
                onClick={async () => {
                  const res = await toggleExemption({ ctx, type: 'homework', on: true, date: prevKey, scope: 'prev', gift: true });
                  if (!res.ok) return;
                  update((d) => { d.homework.exempt = true; d.homework.exemptGift = !!res.gift; d.homework.status = null; d.homework.percent = null; d.homework.process = null; });
                }}>🎁 선물</Toggle>
            )}
            {/* 🌱 첫 수업 — 처음 등록한 학생(지난 기록 없음)의 첫날: 지난 숙제·오답노트가 없으므로 둘 다 면제. 면제권은 쓰지 않는다 (2026-10-22) */}
            {(r.firstDay || !(cum?.lessons > 0)) && (
              <Toggle tone="good" on={!!r.firstDay} title="처음 등록한 학생의 첫 수업 — 지난 숙제·오답노트 검사를 면제합니다 (면제권 차감 없음, 보충 없음)"
                onClick={() => update((d) => {
                  const on = !d.firstDay; d.firstDay = on; d.firstDayDecided = true;
                  d.homework.exempt = on; d.homework.exemptGift = false; d.wrongNoteExempt = on;
                  if (on) { d.homework.status = null; d.homework.percent = null; d.homework.process = null; d.wrongNote = null; }
                }, { undo: r.firstDay ? '첫 수업 면제 해제' : '첫 수업 면제' })}>
                {r.firstDay ? '✓ ' : ''}🌱 첫 수업 <small>(숙제·오답노트 면제)</small>
              </Toggle>
            )}
          </Row>
          {r.firstDay && <div className="hw-pct-note tone-text-good">🌱 처음 등록한 학생의 첫 수업 — 지난 숙제와 오답노트는 검사하지 않고 보충도 없습니다.</div>}
          {!r.homework.exempt && HOMEWORK_PARTIAL.includes(r.homework.status) && homeworkPercentOf(r.homework) && (
            <div className={`hw-pct-note tone-text-${homeworkTone(r.homework)}`}>
              → {homeworkPercentOf(r.homework)}% 완료 · {100 - homeworkPercentOf(r.homework)}% 안 함 · 보충 {homeworkPenalty(r)}분
            </div>
          )}
          {(full || (r.homework.status && r.homework.status !== 'undone' && r.homework.status !== 'missing')) && (
            <>
              <Row label="풀이과정" sub="미흡→보충">
                <Seg size="sm" ariaLabel="풀이과정" options={HOMEWORK_PROCESS.map((o) => ({
                  ...o, label: o.penalty ? `${o.label} +${o.penalty}분` : o.label,
                }))} value={r.homework.process}
                  onChange={(v) => update((d) => { d.homework.process = v; })} />
                {penaltyMin(r) > 0 && <Pill tone="bad">벌칙 보충 {penaltyMin(r)}분</Pill>}
              </Row>
              <Row label="논서술형" sub="푼 개수 · 풀이">
                {r.skipped?.essay && <Pill tone="ink">🚫 지난 수업에 논서술형 숙제 없음</Pill>}
                <div className="acc-wrap">
                  <div className="stp-row">
                    <Stepper label="전체" value={r.homework.essay?.total || 0} max={50}
                      onChange={(n) => update((d) => { d.homework.essay.total = n; if (d.homework.essay.done > n) d.homework.essay.done = n; })} />
                    <Stepper label="푼 개수" value={r.homework.essay?.done || 0} max={r.homework.essay?.total || 50}
                      onChange={(n) => update((d) => { d.homework.essay.done = n; })} />
                    {r.homework.essay?.total > 0 && (
                      <Pill tone={r.homework.essay.done >= r.homework.essay.total ? 'good' : 'warn'}>{Math.min(r.homework.essay.done, r.homework.essay.total)}/{r.homework.essay.total}</Pill>
                    )}
                  </div>
                  <Seg size="sm" ariaLabel="논서술형 풀이" options={ESSAY_PROCESS} value={r.homework.essay?.process || null}
                    onChange={(v) => update((d) => { d.homework.essay.process = v; })} />
                </div>
              </Row>
              <Row label="숙제 확인">
                <div className="quick">
                  {HOMEWORK_QUALITY.map((q) => (
                    <Toggle key={q.k} tone="good" on={!!r.homework.quality[q.k]}
                      onClick={() => update((d) => { d.homework.quality[q.k] = !d.homework.quality[q.k]; })}>
                      {r.homework.quality[q.k] ? '✓ ' : ''}{q.label}
                    </Toggle>
                  ))}
                </div>
              </Row>
            </>
          )}
          <Row label="오답노트">
            <Seg size="sm" ariaLabel="오답노트" options={WRONG_NOTE} value={r.wrongNoteExempt ? null : r.wrongNote}
              onChange={(v) => update((d) => { d.wrongNote = v; if (v && d.wrongNoteExempt) { d.wrongNoteExempt = false; toggleExemption({ ctx, type: 'wrongnote', on: false, date: prevKey, scope: 'prev' }); } })} />
            <Toggle tone="good" on={!!r.wrongNoteExempt} title="지난번 오답노트 검사를 면제합니다 (탑 보상 오답노트 면제권 1개 사용)"
              onClick={async () => {
                const on = !r.wrongNoteExempt;
                if (!(await toggleExemption({ ctx, type: 'wrongnote', on, date: prevKey, scope: 'prev' })).ok) return;
                update((d) => { d.wrongNoteExempt = on; if (on) d.wrongNote = null; });
              }}>
              {r.wrongNoteExempt ? '✓ ' : ''}{r.firstDay && r.wrongNoteExempt ? '🌱 첫 수업 면제' : r.skipped?.wrongNote && r.wrongNoteExempt ? '🚫 지난 수업에 숙제 없음' : '🎫 오답노트 면제권'} <small>(지난 것)</small>
            </Toggle>
          </Row>
          {(full || (r.wrongNote && r.wrongNote !== 'none')) && (
            <Row label="작성" sub="해야 할 개수">
              <CountPair pair={r.wrongNoteWrite} doneLabel="작성"
                onTotal={(n) => update((d) => { d.wrongNoteWrite.total = n; if (d.wrongNoteWrite.done > n) d.wrongNoteWrite.done = n; })}
                onDone={(n) => update((d) => { d.wrongNoteWrite.done = n; })} />
            </Row>
          )}
          <Row label="테스트 수정" sub="해당 항목만">
            <TestPicker r={r} update={update} />
          </Row>
          {activeTests(r).map((t) => (
            <div className="test-row" key={t.k}>
              <div className="test-head">
                <b>{t.label}</b>
                <Seg size="sm" ariaLabel={`${t.label} 수정 완료 여부`} options={DONE_UNDONE} value={t.v.status}
                  onChange={(v) => update((d) => { d.tests[t.k].status = v; })} />
                {t.v.total > 0 && (
                  <Pill tone={testDone(t.v) ? 'good' : 'warn'}>
                    {testDone(t.v) ? '전부 수정' : `${testLeft(t.v)}개 남음`}
                  </Pill>
                )}
                <button type="button" className="test-x" aria-label={`${t.label} 빼기`}
                  onClick={() => update((d) => { delete d.tests[t.k]; })}>✕</button>
              </div>
              <CountPair pair={t.v} doneLabel="수정"
                onTotal={(n) => update((d) => {
                  const x = d.tests[t.k];
                  x.total = n;
                  if (x.done > n) x.done = n;
                  x.status = n > 0 ? (x.done >= n ? 'done' : x.done > 0 ? 'partial' : 'undone') : x.status;
                })}
                onDone={(n) => update((d) => {
                  const x = d.tests[t.k];
                  x.done = n;
                  if (x.total > 0) x.status = n >= x.total ? 'done' : n > 0 ? 'partial' : 'undone';
                })} />
            </div>
          ))}
          <Row label="준비물" sub="빠진 것만">
            <div className="quick">
              {MATERIALS.map((m) => {
                const miss = r.materialsMissing.includes(m.k);
                return (
                  <Toggle key={m.k} tone="bad" on={miss} title={miss ? '미지참' : '지참'}
                    onClick={() => update((d) => {
                      d.materialsMissing = miss ? d.materialsMissing.filter((x) => x !== m.k) : [...d.materialsMissing, m.k];
                    })}>
                    {miss ? `✕ ${m.label}` : m.label}
                  </Toggle>
                );
              })}
            </div>
          </Row>
        </>
      )}
    </>
  );
}

export function AccuracyBar({ r }) {
  const pct = accuracyPct(r);
  const zone = accuracyZone(pct);
  return (
    <div className="acc">
      <div className="acc-track" aria-hidden="true">
        <span className="acc-sweet" />
        {pct != null && <span className={`acc-fill tone-${zone.tone}`} style={{ width: `${pct}%` }} />}
      </div>
      <div className="acc-meta">
        <span className="num acc-pct">{pct == null ? '—' : `${pct}%`}</span>
        <span className={`acc-zone tone-text-${zone?.tone || 'mute'}`}>{zone ? zone.label : '문항을 입력하세요'}</span>
      </div>
    </div>
  );
}

// ⏱ 문제 풀이 타이머 — 「시작」 후 문제를 푸는 동안 총 시간을 재고, 「멈춤」으로 쉬었다가 「계속」. 문제당 평균 = 총 시간 ÷ 아래 '푼 문항'.
//   (2026-10-13: 문제마다 '다음 문제'를 누르는 방식은 수업 중에 누르기 어려워 총 시간 방식으로 바꿈)
function SolveTimer({ r, update }) {
  const t = r.solveTimer || {};
  const running = !!t.runningSince;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  const st = solveStats(r);
  const started = running || st.totalMs > 0;
  const pause = (d) => { const x = d.solveTimer; if (x.runningSince) { x.elapsedMs = (Number(x.elapsedMs) || 0) + Math.max(0, Date.now() - x.runningSince); x.runningSince = null; } };
  return (
    <div className="solve">
      <div className="solve-top">
        <span className={`timer-val num ${running ? 'run' : ''}`}>{fmtDur(st.totalMs)}<small>총 풀이 시간</small></span>
        {!running && <button type="button" className="btn-timer go" onClick={() => update((d) => { if (!d.solveTimer.elapsedMs && d.solveTimer.laps?.length) { d.solveTimer.elapsedMs = d.solveTimer.laps.reduce((p, q) => p + q, 0); d.solveTimer.laps = []; } d.solveTimer.runningSince = Date.now(); })}>{started ? '계속' : '시작'}</button>}
        {running && <button type="button" className="btn-timer stop" onClick={() => update((d) => pause(d))}>멈춤</button>}
        {!running && <button type="button" className="btn-ghost sm" title="총 풀이 시간을 직접 적습니다" onClick={async () => { const v = await askDur('총 풀이 시간', st.totalMs); if (v == null) return; update((d) => { d.solveTimer = { ...d.solveTimer, elapsedMs: v, runningSince: null, laps: [] }; }, { undo: `풀이 시간 ${fmtDur(v)}로 고침` }); }}>✎ 시간</button>}
        {started && !running && (
          <button type="button" className="btn-ghost sm" onClick={() => update((d) => { d.solveTimer = { elapsedMs: 0, runningSince: null, laps: [], lapStart: null, lapElapsed: 0 }; }, { undo: '풀이 타이머 초기화' })}>초기화</button>
        )}
      </div>
      {st.totalMs > 0 && (
        <div className="solve-sum">
          {st.count > 0 ? (
            <>
              <Pill tone="ink">{st.count}문제</Pill>
              <span>문제당 평균 <b className="num">{fmtSpan(st.avgMs)}</b></span>
              <span className="mute">= 총 {fmtSpan(st.totalMs)} ÷ 푼 문항 {st.count}</span>
            </>
          ) : (
            <span className="mute">아래 '푼 문항'을 넣으면 문제당 평균이 계산됩니다</span>
          )}
        </div>
      )}
    </div>
  );
}

export function LiveFields({ r, update, full, cum, ctx }) {
  // ⏱ 누를 때마다 시각을 함께 남긴다 (+1: 기록 추가, −1: 그 항목의 마지막 기록 제거 → 횟수와 항상 일치)
  const setCount = (k, delta) => update(
    (d) => {
      d.counts[k] = Math.max(0, (d.counts[k] || 0) + delta);
      d.events = Array.isArray(d.events) ? d.events : [];
      if (delta > 0) d.events.push({ k, at: nowHM(), ts: Date.now() });
      else { const i = d.events.map((e) => e.k).lastIndexOf(k); if (i >= 0) d.events.splice(i, 1); }
    },
    { undo: delta > 0 ? `${COUNTERS.find((c) => c.k === k).label} +1 (${nowHM()})` : `${COUNTERS.find((c) => c.k === k).label} −1` },
  );
  // ✏️ 잘못 누른 기록 고치기 — 시각 칩을 누르면 바로 그 기록 하나만 지운다 (횟수도 함께 −1)
  const removeEvent = (k, at, ts) => update(
    (d) => {
      d.events = Array.isArray(d.events) ? d.events : [];
      const i = d.events.findIndex((e) => e.k === k && e.at === at && (e.ts || 0) === (ts || 0));
      if (i < 0) return;
      d.events.splice(i, 1);
      d.counts[k] = Math.max(0, (d.counts[k] || 0) - 1);
    },
    { undo: `${COUNTERS.find((c) => c.k === k).label} ${at} 기록 지움` },
  );
  const timeGroups = COUNTERS
    .map((c) => ({ c, list: (r.events || []).filter((e) => e?.k === c.k) }))
    .filter((g) => g.list.length);
  return (
    <>
      <Row label="몰입도">
        <FocusDots value={r.focus} labels={FOCUS_LABEL} onChange={(v) => update((d) => { d.focus = v; })} />
      </Row>
      <Row label="집중 시간" sub="분 · 직접 입력">
        <div className="mins">
          <Stepper label="분" value={studyMin(r)} max={300}
            onChange={(n) => update((d) => { d.study = { timer: { runningSince: null, elapsedMs: n * 60000 }, endedAt: null }; })} />
          <div className="quick">
            {[30, 60, 90, 120, 150, 180].map((m) => (
              <Toggle key={m} on={studyMin(r) === m}
                onClick={() => update((d) => { d.study = { timer: { runningSince: null, elapsedMs: (studyMin(r) === m ? 0 : m) * 60000 }, endedAt: null }; })}>{m}분</Toggle>
            ))}
          </div>
        </div>
      </Row>
      <div className="ctr-grid">
        {COUNTERS.map((c) => (
          <Counter key={c.k} label={c.label} sign={c.sign} value={r.counts[c.k] || 0}
            onInc={() => setCount(c.k, 1)} onDec={() => setCount(c.k, -1)} compact={!full} />
        ))}
      </div>
      {full && (
        <div className="ctr-times" aria-label="카운터 효과">
          <span>🏰 질문·설명발표 1회 = 몰입의 탑 +0.3층 · 그날 태도 보충 −1분 (하루 최대 −3분)</span>
          <span>⏳ 휴대폰·딴짓·졸음·자리이탈·착수 지연 1회 = 보충 +2분</span>
        </div>
      )}
      {timeGroups.length > 0 && (
        <div className="ctr-log" aria-label="누른 시각 — 누르면 그 기록을 지웁니다">
          {timeGroups.map(({ c, list }) => (
            <div key={c.k} className="ctr-log-row">
              <span className="ctr-log-label">⏱ {c.label}</span>
              {list.map((e, i) => (
                <span key={`${e.ts || e.at}-${i}`} className={`ctr-chip ${c.sign === '-' ? 'neg' : ''}`}>
                  <button type="button" className="ctr-chip-t num" aria-label={`${c.label} ${e.at} 시각 고치기`}
                    onClick={async () => { const hm = await askHM(`${c.label} 시각`, e.at); if (!hm || hm === e.at) return; update((d) => { d.events = (d.events || []).map((x) => (x.k === c.k && x.at === e.at && (x.ts || 0) === (e.ts || 0) ? { ...x, at: hm } : x)); }); }}>{e.at}</button>
                  <button type="button" className="ctr-chip-x" aria-label={`${c.label} ${e.at} 기록 지우기`} onClick={() => removeEvent(c.k, e.at, e.ts)}>✕</button>
                </span>
              ))}
            </div>
          ))}
          <span className="ctr-log-hint">시각을 누르면 고치고, ✕를 누르면 지웁니다</span>
        </div>
      )}
      <Row label="풀이 시간" sub="문제별 타이머">
        <SolveTimer r={r} update={update} />
      </Row>
      <Row label="문제풀이">
        <div className="acc-wrap">
          <div className="stp-row">
            <Stepper label="푼 문항" value={r.accuracy.solved}
              onChange={(n) => update((d) => { d.accuracy.solved = n; if (d.accuracy.correct > n) d.accuracy.correct = n; })} />
            <Stepper label="정답" value={r.accuracy.correct} max={r.accuracy.solved}
              onChange={(n) => update((d) => { d.accuracy.correct = n; })} />
          </div>
          <AccuracyBar r={r} />
        </div>
      </Row>
      {/* 숙제 오답 수정과 오답노트 다시 풀기는 수업 중에 진행 상황을 기록합니다 */}
      <Row label="오답 수정" sub="총·완료">
        <div className="fix">
          <Stepper label="총" value={r.homework.fix.total}
            onChange={(n) => update((d) => {
              d.homework.fix.total = n;
              if (d.homework.fix.done > n) d.homework.fix.done = n;
              if (d.homework.fix.done < n) d.homework.fix.doneAt = null;
            })} />
          <Stepper label="완료" value={r.homework.fix.done} max={r.homework.fix.total}
            onChange={(n) => update((d) => {
              d.homework.fix.done = n;
              // 전부 수정하면 완료 시각이 자동으로 찍힙니다 (다시 줄이면 지워집니다)
              if (d.homework.fix.total > 0 && n >= d.homework.fix.total) {
                // 전부 수정하면 타이머를 멈추고 완료 시각을 남깁니다
                const t = d.homework.fix.timer;
                if (t.runningSince) { t.elapsedMs = (t.elapsedMs || 0) + Math.max(0, Date.now() - t.runningSince); t.runningSince = null; }
                if (!d.homework.fix.doneAt) d.homework.fix.doneAt = nowHM();
              } else d.homework.fix.doneAt = null;
            })} />
          {hasFix(r) && (
            <Pill tone={fixLeft(r) === 0 ? 'good' : 'warn'}>
              {fixLeft(r) === 0 ? '전부 수정' : `${fixLeft(r)}개 남음`}
            </Pill>
          )}
        </div>
      </Row>
      <Row label="수정 시간" sub="시작·완료">
        <TimerControl timer={r.homework.fix.timer} doneAt={r.homework.fix.doneAt}
          onStart={() => update((d) => { d.homework.fix.timer.runningSince = Date.now(); })}
          onPause={() => update((d) => {
            const t = d.homework.fix.timer;
            if (t.runningSince) { t.elapsedMs = (t.elapsedMs || 0) + Math.max(0, Date.now() - t.runningSince); t.runningSince = null; }
          })}
          onDone={() => update((d) => {
            const t = d.homework.fix.timer;
            if (t.runningSince) { t.elapsedMs = (t.elapsedMs || 0) + Math.max(0, Date.now() - t.runningSince); t.runningSince = null; }
            d.homework.fix.doneAt = nowHM();
          })}
          onEdit={async () => { const ms = await askDur('오답 수정 시간', fixElapsedMs(r)); if (ms == null) return; update((d) => { d.homework.fix.timer = { elapsedMs: ms, runningSince: null }; }, { undo: `수정 시간 ${fmtDur(ms)}로 고침` }); }}
          onEditDoneAt={async () => { const hm = await askHM('오답 수정 완료 시각', r.homework.fix.doneAt); if (!hm) return; update((d) => { d.homework.fix.doneAt = hm; }); }}
          onReset={() => update((d) => {
            d.homework.fix.timer = { runningSince: null, elapsedMs: 0 };
            d.homework.fix.doneAt = null;
          })} />
      </Row>
      {LIVE_NOTES.map((n) => {
        const held = r[`${n.k}Held`]; // true 실시 · false 미실시 · null 미체크
        return (
          <Row key={n.k} label={n.label} sub="실시 · 범위 · 결과">
            <div className="note-fields">
              <div className="quick">
                <Toggle tone="good" on={held === true} onClick={() => update((d) => { d[`${n.k}Held`] = held === true ? null : true; })}>실시</Toggle>
                <Toggle on={held === false} onClick={() => update((d) => { d[`${n.k}Held`] = held === false ? null : false; d[n.k] = null; })}>미실시</Toggle>
              </div>
              {held === true && (
                <>
                  <input className="inp" value={r[`${n.k}Scope`] || ''} placeholder="범위 (예: 2단원 p.40~45)" aria-label={`${n.label} 범위`}
                    onChange={(e) => { const v = e.target.value; update((d) => { d[`${n.k}Scope`] = v; }); }} />
                  <Seg size="sm" ariaLabel={`${n.label} 완료 여부`} options={DONE_UNDONE} value={r[n.k]}
                    onChange={(v) => update((d) => { d[n.k] = v; })} />
                </>
              )}
            </div>
          </Row>
        );
      })}
      <ScoreFields r={r} update={update} ctx={ctx} />
      {full && ctx?.store && ctx?.student && (
        <RetestPanel store={ctx.store} student={ctx.student} date={ctx.lessonDate} r={r} update={update} />
      )}
      {!full && (
        <div className="ctr-times"><span>🔁 오답 테스트 채점판(실제 시험일 선택)은 학생 이름을 눌러 여는 상세 창의 '수업 중'에 있습니다</span></div>
      )}
      <Row label="오답노트 풀이" sub="다시 푼 개수">
        {cum?.solveDone > 0 && (
          <div className="cum">
            누적 <b className="num">{cum.solveDone}</b>개
            <small>최근 8주{cum.lessons ? ` · ${cum.lessons}회 수업` : ''}</small>
          </div>
        )}
        <CountPair pair={r.wrongNoteSolve} doneLabel="풀이" overMax={Math.max(0, cum?.wnBacklog || 0)}
          onTotal={(n) => update((d) => { d.wrongNoteSolve.total = n; })}
          onDone={(n) => update((d) => { d.wrongNoteSolve.done = n; })} />
        {(() => {
          // 📓 안 푼 개수 누적 — 지난 수업까지 밀린 것 + 오늘 − ✂ 수동 감면 (20개마다 보충 30분)
          const prior = cum?.wnBacklog || 0; const adj = Number(r.wrongNoteBacklogAdjust?.n) || 0;
          const today = (r.wrongNoteSolve?.total || 0) - (r.wrongNoteSolve?.done || 0) - adj; const n = Math.max(0, prior + today);
          if (!prior && today <= 0 && !adj) return null;
          const tone = n >= WN_BACKLOG_LIMIT ? 'bad' : n >= WN_BACKLOG_WARN ? 'warn' : 'ink';
          return (
            <div className="quick" style={{ alignItems: 'center' }}>
              <div className={`cum wn-backlog tone-text-${tone}`}>
                📓 안 푼 개수 누적 <b className="num">{n}</b>개
                <small>{n >= WN_BACKLOG_LIMIT ? ` · 보충 +${Math.floor(n / WN_BACKLOG_LIMIT) * WN_BACKLOG_PENALTY}분 (오늘 기록에 붙음)` : ` · ${WN_BACKLOG_LIMIT}개가 되면 보충 ${WN_BACKLOG_PENALTY}분 (지난 수업까지 ${prior}개)`}{adj ? ` · ✂ 감면 ${adj}개` : ''}</small>
              </div>
              {/* ✂ 누적 감면 — 특별한 사정일 때 선생님이 안 푼 개수를 직접 줄인다 (사유 기록 · 학부모 현황표에 표시) 2026-10-28 */}
              {r.wrongNoteBacklogAdjust ? (
                <button type="button" className="btn-ghost sm" onClick={() => update((d) => { d.wrongNoteBacklogAdjust = null; }, { undo: '오답노트 누적 감면 취소' })}>감면 취소</button>
              ) : (prior + today) > 0 && (
                <button type="button" className="btn-ghost sm" title="안 푼 개수 누적을 직접 줄입니다 (사유 기록)" onClick={async () => {
                  const v = await askText({ title: '오답노트 누적 감면', message: `줄일 개수를 적어 주세요. 지금 누적 ${n}개`, value: String(Math.min(n, 5)), inputMode: 'numeric' });
                  if (v == null) return;
                  const k = Math.min(n, Math.max(0, Math.round(Number(v) || 0)));
                  if (!k) { await notify('1개 이상 적어 주세요.'); return; }
                  const reason = await askText({ title: '감면 사유', message: '예: 교재 변경, 병결로 분량 조정 — 기록에 남습니다', value: '' });
                  if (reason == null) return;
                  if (!reason.trim()) { await notify('사유를 적어야 감면됩니다.'); return; }
                  update((d) => { d.wrongNoteBacklogAdjust = { n: k, reason: reason.trim(), by: ctx?.store?.currentUserName || '', at: Date.now() }; }, { undo: `오답노트 누적 ${k}개 감면` });
                }}>✂ 누적 감면</button>
              )}
            </div>
          );
        })()}
      </Row>
    </>
  );
}

// 💬 코멘트 칩 — ✨추천(오늘 체크에 맞는 것)을 먼저, 그다음 자주 쓰는 것, 나머지는 '더 보기'
function CommentChips({ r, update }) {
  const [more, setMore] = useState(false);
  const picked = r.chips || [];
  const sugg = suggestedChips(r);
  const toneOf = (c) => (c.sign === '+' ? 'good' : c.sign === '-' ? 'warn' : 'ink');
  const chip = (c, hint) => {
    const on = picked.includes(c.k);
    return (
      <Toggle key={c.k} tone={toneOf(c)} on={on} title={hint}
        onClick={() => update((d) => { d.chips = on ? d.chips.filter((x) => x !== c.k) : [...d.chips, c.k]; })}>
        {on ? '✓ ' : ''}{c.label}
      </Toggle>
    );
  };
  const byKey = (k) => COMMENT_CHIPS.find((c) => c.k === k);
  const suggList = sugg.map(byKey).filter(Boolean);
  const shownKeys = new Set(suggList.map((c) => c.k));
  // 기본 줄: 자주 쓰는 8개 + 이미 고른 것 (추천 줄에 나온 것은 빼서 두 번 나오지 않게)
  const base = COMMENT_CHIPS.filter((c) => !shownKeys.has(c.k) && (c.core || picked.includes(c.k)));
  base.forEach((c) => shownKeys.add(c.k));
  const rest = COMMENT_CHIPS.filter((c) => !shownKeys.has(c.k));
  const groups = [['칭찬', '+'], ['보완', '-'], ['안내·부탁', 'n']];
  return (
    <Row label="코멘트" sub={picked.length ? `${picked.length}개 선택` : '눌러서 선택'}>
      <div className="chip-wrap">
        {suggList.length > 0 && (
          <div className="chip-sugg">
            <span className="chip-sugg-label">✨ 오늘 체크에 맞는 추천</span>
            <div className="chips">{suggList.map((c) => chip(c, '오늘 기록을 바탕으로 한 추천입니다. 눌러야 안내문에 들어갑니다.'))}</div>
          </div>
        )}
        <div className="chips">{base.map((c) => chip(c))}</div>
        {rest.length > 0 && (
          more ? (
            <div className="chip-more">
              {groups.map(([label, sign]) => {
                const list = rest.filter((c) => c.sign === sign);
                if (!list.length) return null;
                return (
                  <div key={sign} className="chip-group">
                    <span className="chip-group-label">{label}</span>
                    <div className="chips">{list.map((c) => chip(c))}</div>
                  </div>
                );
              })}
              <button type="button" className="hw-link" onClick={() => setMore(false)}>접기 ▲</button>
            </div>
          ) : (
            <button type="button" className="hw-link" onClick={() => setMore(true)}>더 보기 ({rest.length}개) ▼</button>
          )
        )}
      </div>
    </Row>
  );
}

// 📖 수업 내용 / 📋 숙제 — 여러 건을 추가해 적는다 (몰입관 웹앱 학습 보고서의 학습 내용·과제와 항목별로 연동)
//   고칠 때마다 그 항목의 at(고친 시각)을 올리고, 지우면 지운 시각을 남긴다 → 두 앱에서 고쳐도 항목끼리 섞이지 않는다.
function ContentList({ kind, label, items, update, defaultGrade, disabled }) {
  const key = kind === 'lesson' ? 'lessons' : 'homeworks';
  const list = Array.isArray(items) ? items : [];
  const rows = list.length ? list : [null]; // 비어 있으면 빈 줄 하나를 보여 준다 (적기 시작하면 항목이 생긴다)
  const patchItem = (id, p) => update((d) => {
    const cur = Array.isArray(d[key]) ? d[key] : [];
    if (id && cur.some((x) => x.id === id)) d[key] = cur.map((x) => (x.id === id ? { ...x, ...p, at: Date.now() } : x));
    else d[key] = [...cur, { id: id || genId(), textbook: '', custom: '', grade: '', semester: '', ...(kind === 'lesson' ? { unit: '', pages: '' } : { text: '' }), ...p, at: Date.now() }];
  });
  const removeItem = (id) => update((d) => {
    d[key] = (d[key] || []).filter((x) => x.id !== id);
    d.contentDeleted = { ...(d.contentDeleted || {}), [id]: Date.now() };
  }); // 되돌리기 없음 — 지운 시각이 남아 있어 되살릴 수 없다 (다시 추가하면 된다)
  return (
    <div className="content-list">
      {rows.map((x, i) => {
        const id = x?.id || null;
        const n = rows.length > 1 ? ` ${i + 1}` : '';
        return (
          <div className="content-item" key={id || 'new'}>
            {x?.isAssignment && <Pill tone="warn">📋 과제 학습</Pill>}
            <BookFields label={`${label}${n}`} value={x} defaultGrade={defaultGrade} disabled={disabled} onChange={(p) => patchItem(id, p)} />
            {kind === 'lesson' ? (
              <>
                <input className="inp" value={x?.unit || ''} disabled={disabled} placeholder="단원 (예: 3단원 일차방정식)" aria-label={`${label}${n} 단원`}
                  onChange={(e) => patchItem(id, { unit: e.target.value })} />
                <input className="inp" value={x?.pages || ''} disabled={disabled} placeholder="페이지 (예: p.52~60)" aria-label={`${label}${n} 페이지`}
                  onChange={(e) => patchItem(id, { pages: e.target.value })} />
              </>
            ) : (
              <input className="inp" value={x?.text || ''} disabled={disabled} placeholder="범위 (예: p.84~89, B단계)" aria-label={`${label}${n} 범위`}
                onChange={(e) => patchItem(id, { text: e.target.value })} />
            )}
            {id && !disabled && <button type="button" className="content-x" aria-label={`${label}${n} 지우기`} onClick={() => removeItem(id)}>✕</button>}
          </div>
        );
      })}
      {!disabled && list.length > 0 && (
        <button type="button" className="btn-ghost sm content-add" onClick={() => patchItem(null, {})}>+ {label} 추가</button>
      )}
    </div>
  );
}

// 📌 다음 수업 예고 — 날짜 + 항목(개념노트·백지테스트·체킹·월말·정기고사) + 범위. value: { date, items }
export function PlanFields({ value, onChange, defaultDate, label = '다음 수업' }) {
  const v = value || { date: '', items: {} };
  const toggle = (k) => {
    const on = !v.items?.[k]?.on;
    const items = { ...(v.items || {}), [k]: { ...(v.items?.[k] || {}), on } };
    onChange({ date: v.date || (on ? defaultDate || '' : v.date), items });
  };
  const anyOn = PLAN_ITEMS.some((p) => v.items?.[p.k]?.on);
  return (
    <div className="plan-fields">
      <div className="quick">
        {PLAN_ITEMS.map((p) => (
          <Toggle key={p.k} tone="good" on={!!v.items?.[p.k]?.on} onClick={() => toggle(p.k)}>{p.label}</Toggle>
        ))}
      </div>
      {anyOn && (
        <>
          <label className="plan-date"><span className="mute small">날짜</span>
            <input className="inp" type="date" value={v.date || ''} aria-label={`${label} 예고 날짜`} onChange={(e) => onChange({ ...v, date: e.target.value })} />
            {defaultDate && v.date !== defaultDate && <button type="button" className="btn-ghost sm" onClick={() => onChange({ ...v, date: defaultDate })}>다음 수업일</button>}
          </label>
          {PLAN_ITEMS.filter((p) => v.items?.[p.k]?.on).map((p) => (
            <div key={p.k} className="plan-item">
              <input className="inp" value={v.items[p.k].scope || ''} placeholder={`${p.label} 범위 (예: 2단원)`} aria-label={`${label} ${p.label} 범위`}
                onChange={(e) => onChange({ ...v, items: { ...v.items, [p.k]: { ...v.items[p.k], scope: e.target.value } } })} />
              {/* 📅 항목별 날짜 — 비우면 위 날짜와 같은 날 (2026-10-21: 백지테스트와 다른 날 보는 시험을 따로 예고) */}
              <input className="inp plan-item-date" type="date" value={v.items[p.k].date || ''} aria-label={`${p.label} 날짜 (비우면 위 날짜)`} title="이 항목만 다른 날짜에 실시할 때 — 비우면 위 날짜"
                onChange={(e) => onChange({ ...v, items: { ...v.items, [p.k]: { ...v.items[p.k], date: e.target.value } } })} />
              <small className="mute">{v.items[p.k].date && v.items[p.k].date !== v.date ? `${p.label}: ${v.items[p.k].date.slice(5).replace('-', '/')} 실시` : '같은 날'}</small>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function WrapFields({ r, update, full, ctx }) {
  return (
    <>
      <Row label="오늘 수업" sub="교재 · 단원 · 페이지">
        <ContentList kind="lesson" label="오늘 수업" items={r.lessons} update={update} defaultGrade={ctx?.student?.grade} />
      </Row>
      <Row label="숙제 내용" sub="교재 · 범위">
        <ContentList kind="homework" label="숙제" items={r.homeworks} update={update} defaultGrade={ctx?.student?.grade} disabled={!!r.nextHomeworkExempt} />
      </Row>
      <Row label="백지 테스트">
        <Seg size="sm" ariaLabel="백지 테스트" options={BLANK_TEST} value={r.blankTest}
          onChange={(v) => update((d) => { d.blankTest = v; })} />
      </Row>
      <Row label="이해도" sub="교사 판단">
        <Seg size="sm" ariaLabel="이해도" options={UNDERSTANDING} value={r.understanding}
          onChange={(v) => update((d) => { d.understanding = v; })} />
      </Row>
      {/* 🧪 누적체킹테스트 점수 — 마무리에서 바로 입력 (A·B·C 파트, 회차별 날짜). 수업 중 '테스트 점수'와 같은 값 (2026-10-22) */}
      <ScoreFields r={r} update={update} ctx={ctx} only={['cumulative']} label="누적체킹테스트" />
      {/* 📝 백지테스트 점수 — 마무리에서 바로 입력 (문항·정답 → 점수). '백지 테스트' 통과·재시험 버튼과 함께 쓴다 (2026-10-22) */}
      <ScoreFields r={r} update={update} ctx={ctx} only={['blank']} label="백지테스트 점수" />
      <CommentChips r={r} update={update} />
      {/* ✂️ 오늘 보충 — 자동 계산 + 특별한 사정일 때 선생님 감면 */}
      {(penaltyMinAuto(r) > 0 || r.penaltyAdjust) && (
        <Row label="오늘 보충" sub="자동 계산">
          <div className="pen-row">
            <Pill tone={penaltyMin(r) > 0 ? 'bad' : 'good'}>{penaltyMin(r)}분{r.penaltyAdjust && penaltyMinAuto(r) > 0 ? ` (자동 ${penaltyMinAuto(r)}분)` : ''}</Pill>
            <span className="mute small">{penaltyReasons(r).map((x) => `${x.label} ${x.min > 0 ? '+' : ''}${x.min}분`).join(' · ')}</span>
            {r.penaltyAdjust ? (
              <button type="button" className="btn-ghost sm" onClick={() => update((d) => { d.penaltyAdjust = null; }, { undo: '보충 감면 취소' })}>감면 취소</button>
            ) : (
              <button type="button" className="btn-ghost sm" title="특별한 사정일 때 오늘 보충 시간을 줄입니다 (사유 기록 · 학부모 안내에 표시)" onClick={async () => {
                const auto = penaltyMinAuto(r);
                const v = await askText({ title: '오늘 보충 감면', message: `줄일 시간(분)을 적어 주세요. 오늘 자동 보충 ${auto}분 (전부 면제하려면 ${auto})`, value: String(Math.min(auto, 5)), inputMode: 'numeric' });
                if (v == null) return;
                const n = Math.min(auto, Math.max(0, Math.round(Number(v) || 0)));
                if (!n) { await notify('1분 이상 적어 주세요.'); return; }
                const reason = await askText({ title: '감면 사유', message: '예: 병원 진료, 학교 행사 — 기록에 남고 학부모 안내에 표시됩니다', value: '' });
                if (reason == null) return;
                if (!reason.trim()) { await notify('사유를 적어야 감면됩니다.'); return; }
                update((d) => { d.penaltyAdjust = { min: -n, reason: reason.trim(), by: ctx?.store?.currentUserName || '', at: Date.now() }; }, { undo: `보충 ${n}분 감면` });
              }}>✂ 감면</button>
            )}
          </div>
        </Row>
      )}
      <Row label="다음 수업 예고" sub="그날 카드에 표시">
        <PlanFields value={r.nextPlan} defaultDate={nextClassDate(ctx?.lessonDate, ctx?.classDays)}
          onChange={(v) => update((d) => { d.nextPlan = { ...v, at: Date.now() }; })} />
      </Row>
      <Row label="다음 면제" sub="오늘 내는 것">
        <div className="quick">
          <Toggle tone="good" on={!!r.nextHomeworkExempt} title="오늘 내는 숙제를 면제합니다 (면제권 1장 사용). 다음 수업 입실 체크에 자동으로 면제 표시됩니다."
            onClick={async () => {
              const on = !r.nextHomeworkExempt;
              const res = await toggleExemption({ ctx, type: 'homework', on, date: ctx?.lessonDate, scope: 'next' });
              if (!res.ok) return;
              update((d) => { d.nextHomeworkExempt = on; d.nextHomeworkGift = on && !!res.gift; });
            }}>
            {r.nextHomeworkExempt ? '✓ ' : ''}{r.nextHomeworkGift ? '🎁 다음 숙제 선물 면제' : '🎫 다음 숙제 면제'}
          </Toggle>
          {!r.nextHomeworkExempt && (
            <Toggle title="아주 특별한 경우 — 학생 면제권을 차감하지 않고 선생님이 선물합니다 (사유 기록)"
              onClick={async () => {
                const res = await toggleExemption({ ctx, type: 'homework', on: true, date: ctx?.lessonDate, scope: 'next', gift: true });
                if (!res.ok) return;
                update((d) => { d.nextHomeworkExempt = true; d.nextHomeworkGift = !!res.gift; });
              }}>🎁 선물</Toggle>
          )}
          <Toggle tone="good" on={!!r.nextWrongNoteExempt} title="오늘 내는 오답노트를 면제합니다 (탑 보상 오답노트 면제권 1개 사용)"
            onClick={async () => {
              const on = !r.nextWrongNoteExempt;
              if (!(await toggleExemption({ ctx, type: 'wrongnote', on, date: ctx?.lessonDate, scope: 'next' })).ok) return;
              update((d) => { d.nextWrongNoteExempt = on; });
            }}>
            {r.nextWrongNoteExempt ? '✓ ' : ''}🎫 다음 오답노트 면제
          </Toggle>
        </div>
      </Row>
      {/* 🚫 오늘 내지 않는 숙제 — 특별한 경우(진도 전환·시험 직후 등) 오답노트·논서술형을 안 낼 때. 다음 수업 입실 체크에 '지난 수업에 숙제 없음'으로 자동 표시 (2026-10-28) */}
      <Row label="오늘 안 내는 숙제" sub="특별한 경우만">
        <div className="quick">
          <Toggle tone="warn" on={!!r.nextSkip?.wrongNote} title="오늘은 오답노트 숙제를 내지 않습니다. 다음 수업 입실 체크에서 오답노트 검사·보충이 없습니다 (면제권 차감 없음)"
            onClick={() => update((d) => { d.nextSkip = { ...(d.nextSkip || {}), wrongNote: !d.nextSkip?.wrongNote }; })}>
            {r.nextSkip?.wrongNote ? '✓ ' : ''}🚫 오답노트 안 냄
          </Toggle>
          <Toggle tone="warn" on={!!r.nextSkip?.essay} title="오늘은 논서술형 숙제를 내지 않습니다. 다음 수업 입실 체크의 논서술형 칸에 '숙제 없음'으로 표시됩니다"
            onClick={() => update((d) => { d.nextSkip = { ...(d.nextSkip || {}), essay: !d.nextSkip?.essay }; })}>
            {r.nextSkip?.essay ? '✓ ' : ''}🚫 논서술형 안 냄
          </Toggle>
          {(r.nextSkip?.wrongNote || r.nextSkip?.essay) && <small className="mute">학부모 안내에 "다음 {[r.nextSkip?.wrongNote && '오답노트', r.nextSkip?.essay && '논서술형'].filter(Boolean).join('·')} 숙제 없음"으로 나갑니다</small>}
        </div>
      </Row>
      {full && (
        <>
          <Row label="직접 입력">
            <textarea className="ta" rows={2} value={r.comment} placeholder="학부모 안내문에 들어갈 한 줄"
              onChange={(e) => { const v = e.target.value; update((d) => { d.comment = v; }); }} />
          </Row>
        </>
      )}
    </>
  );
}
