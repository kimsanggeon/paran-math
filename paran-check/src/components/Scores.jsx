import React, { useState } from 'react';
import { SCORE_TESTS, DIFFICULTY, TEST_RESULT, emptyScoreEntry } from '../config/checkItems.js';
import {
  scoreCfg, partScore, perPoint, scoreTotals, groupTotals, isClassDay, BLANK_STAGES, stageSum, setBlankStage,
} from '../lib/logic.js';
import { Row, Toggle, Pill, Seg } from './ui.jsx';

// 응시 날짜 — 오늘(수업일) 한 번에 넣거나, 다른 날을 직접 고릅니다.
// 반의 수업 요일을 알고 있으면 '수업일 / 수업 없는 날'을 자동으로 표시합니다.
function DateField({ value, onChange, ctx, label = '응시일', compact }) {
  const classDay = isClassDay(value, ctx?.classDays);
  const isLesson = value && ctx?.lessonDate === value;
  return (
    <span className={`sc-date-wrap ${compact ? 'compact' : ''}`}>
      <span className="mute sc-date-label">{label}</span>
      {/* 네이티브 날짜 입력을 그대로 보여 줍니다 (숨기면 태블릿에서 달력이 열리지 않습니다) */}
      <input className="inp sc-date-input" type="date" value={value || ''} aria-label={label}
        onChange={(e) => onChange(e.target.value)} />
      {!isLesson && ctx?.lessonDate && (
        <button type="button" className="sc-today" onClick={() => onChange(ctx.lessonDate)}>오늘</button>
      )}
      {value && (isLesson || classDay != null) && (
        <span className={`sc-daytag ${isLesson || classDay ? 'in' : 'out'}`}>
          {isLesson ? '오늘 수업' : classDay ? '수업일' : '수업 없는 날'}
        </span>
      )}
      {value && <button type="button" className="sc-clear" aria-label={`${label} 지우기`} onClick={() => onChange('')}>✕</button>}
    </span>
  );
}

// 문항 수 / 정답 수 → 100점 만점 균등 배점 점수 (+ 회차별 응시 날짜)
function ScoreRow({ label, v, onChange, ctx, withDate, scoreOnly = false }) {
  const score = partScore(v);
  const per = perPoint(v.total);
  const num = (x) => Math.max(0, Math.min(200, Number(x) || 0));
  if (scoreOnly) {
    // 📝 점수/100 직접 입력 (백지테스트). 예전에 문항·정답으로 적은 값(total≠100)은 환산 점수로 보여 준다
    const shown = v.total === 100 ? v.correct : (v.total ? Math.round((v.correct / v.total) * 100) : 0);
    return (
      <div className="sc-row">
        <span className="sc-name">{label}</span>
        <input className="inp sc-in num" type="number" min="0" max="100" inputMode="numeric" placeholder="점수"
          aria-label={`${label} 점수`} value={shown || ''}
          onChange={(e) => onChange({ ...v, total: 100, correct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
        <span className="mute sc-sep">/ 100점</span>
        {withDate && <DateField compact label="응시" value={v.date} ctx={ctx} onChange={(d) => onChange({ ...v, date: d })} />}
      </div>
    );
  }
  return (
    <div className="sc-row">
      <span className="sc-name">{label}</span>
      <input className="inp sc-in num" type="number" min="0" max="200" inputMode="numeric" placeholder="문항"
        aria-label={`${label} 문항 수`} value={v.total || ''}
        onChange={(e) => { const t = num(e.target.value); onChange({ ...v, total: t, correct: Math.min(v.correct, t) }); }} />
      <span className="mute sc-sep">중</span>
      <input className="inp sc-in num" type="number" min="0" max={v.total || 200} inputMode="numeric" placeholder="정답"
        aria-label={`${label} 정답 수`} value={v.correct || ''}
        onChange={(e) => onChange({ ...v, correct: Math.min(num(e.target.value), v.total || 200) })} />
      <span className={`sc-score num ${score == null ? 'off' : ''}`}>{score == null ? '—' : `${score}점`}</span>
      {per != null && <small className="mute sc-per">문항당 {per}점</small>}
      {withDate && (
        <DateField compact label="응시" value={v.date} ctx={ctx} onChange={(d) => onChange({ ...v, date: d })} />
      )}
    </div>
  );
}

// 📝 백지테스트 1단계·2단계 점수 — 각각 적으면 합계가 자동으로 나온다. 만점은 시험지에 맞게 고칠 수 있다 (기본 50 · 100)
function StageRows({ cfg, entry, update }) {
  const sum = stageSum(entry);
  const legacy = !entry.stages && entry.parts?.main?.total > 0; // 예전 방식(점수 하나)으로 적은 기록
  const old = legacy ? partScore(entry.parts.main) : null;
  return (
    <>
      {BLANK_STAGES.map((s) => {
        const v = entry.stages?.[s.k] || {};
        const max = Number(v.max) || s.max;
        return (
          <div className="sc-row" key={s.k}>
            <span className="sc-name">{s.label} <small className="mute">{s.hint}</small></span>
            <input className="inp sc-in num" type="number" min="0" max={max} step="0.5" inputMode="decimal" placeholder="점수"
              aria-label={`${cfg.label} ${s.label} 점수`} value={v.score ?? ''}
              onChange={(e) => update((x) => setBlankStage(x.scores[cfg.k], s.k, { score: e.target.value === '' ? null : e.target.value }))} />
            <span className="mute sc-sep">/</span>
            <input className="inp sc-in num" type="number" min="1" max="1000" inputMode="numeric"
              aria-label={`${cfg.label} ${s.label} 만점`} value={max}
              onChange={(e) => update((x) => setBlankStage(x.scores[cfg.k], s.k, { max: e.target.value }))} />
            <span className="mute sc-sep">점 만점</span>
          </div>
        );
      })}
      <div className="sc-row sc-sum">
        <span className="sc-name"><b>합계</b> <small className="mute">자동 계산</small></span>
        {sum ? (
          <>
            <span className="sc-score num">100점 중 <b>{sum.score100}</b>점</span>
            <small className="mute sc-per">{sum.parts.length < BLANK_STAGES.length ? `${sum.parts[0].label}만 입력 · ` : ''}{sum.parts.map((p) => `${p.score}`).join(' + ')}{sum.parts.length > 1 ? ` = ${sum.sum}` : ''} / {sum.max}점</small>
          </>
        ) : legacy ? (
          <span className="mute">예전 방식으로 적은 점수 {old}점 — 단계 점수를 적으면 합계로 바뀝니다</span>
        ) : (
          <span className="sc-score num off">—</span>
        )}
      </div>
    </>
  );
}

function ScoreCard({ cfg, entry, update, onRemove, ctx }) {
  const t = scoreTotals(entry, cfg);
  // 📋 몰입관 웹앱 보고서에서 넘어온 시험 — 여기서는 보기만 (보고서에서 고치면 저장 때 다시 넘어온다)
  if (entry.fromReport) {
    return (
      <div className="sc-card sc-locked">
        <div className="sc-head">
          <b>{cfg.label}</b>
          <Pill tone="ink">📋 보고서{entry.graded ? ' 채점판' : ''}에서 입력</Pill>
          {entry.difficulty && <Pill tone="warn">난이도 {entry.difficulty}</Pill>}
          {t.score != null && <Pill tone={t.score >= 80 ? 'good' : t.score >= 60 ? 'warn' : 'bad'}>{t.score}점</Pill>}
          {t.total > 0 && !cfg.scoreOnly && <small className="mute">{t.correct}/{t.total}문항</small>}
        </div>
        {entry.scope && <div className="sc-next"><span className="sc-next-label">📝 시험 범위</span><span>{entry.scope}</span></div>}
        <small className="mute">몰입관 웹앱 학습 보고서에서 입력한 시험입니다. 고치려면 보고서에서 고쳐 저장하세요.</small>
      </div>
    );
  }
  const tone = (n) => (n >= 80 ? 'good' : n >= 60 ? 'warn' : 'bad');
  const perDate = !!cfg.groups || cfg.parts?.length > 1; // 파트·회차마다 날짜가 다를 수 있는 테스트
  return (
    <div className="sc-card">
      <div className="sc-head">
        <b>{cfg.label}</b>
        {cfg.sourceDate && (
          <DateField label="실제 시험일" value={entry.sourceDate} ctx={ctx} onChange={(d) => update((x) => { x.scores[cfg.k].sourceDate = d; })} />
        )}
        {!cfg.groups && !perDate && (
          <DateField label={cfg.sourceDate ? '응시일' : '응시일'} value={entry.date} ctx={ctx} onChange={(d) => update((x) => { x.scores[cfg.k].date = d; })} />
        )}
        {cfg.difficulty === 'choose' && (
          <span className="sc-diff">
            <span className="mute sc-date-label">난이도</span>
            <Seg size="sm" ariaLabel={`${cfg.label} 난이도`} options={DIFFICULTY} value={entry.difficulty || null}
              onChange={(v) => update((x) => { x.scores[cfg.k].difficulty = v; })} />
          </span>
        )}
        {cfg.difficulty && cfg.difficulty !== 'choose' && <Pill tone="bad">난이도 {cfg.difficulty} 고정</Pill>}
        {cfg.result && (
          <span className="sc-diff">
            <span className="mute sc-date-label">결과</span>
            <Seg size="sm" ariaLabel={`${cfg.label} 결과`} options={TEST_RESULT} value={entry.result || null}
              onChange={(v) => update((x) => { x.scores[cfg.k].result = v; })} />
          </span>
        )}
        {t.score != null && <Pill tone={tone(t.score)}>{t.score}점</Pill>}
        {t.total > 0 && !cfg.scoreOnly && <small className="mute">{t.correct}/{t.total}문항</small>}
        {cfg.scoreOnly && t.score != null && <small className="mute">{stageSum(entry) ? '1·2단계 합산 · ' : ''}100점 만점</small>}
        <button type="button" className="test-x" aria-label={`${cfg.label} 빼기`} onClick={onRemove}>✕</button>
      </div>

      <div className="sc-next">
        <span className="sc-next-label">📝 시험 범위</span>
        <input className="inp" type="text" value={entry.scope || ''} placeholder="예: 2단원 문자와 식 p.40~58"
          aria-label={`${cfg.label} 시험 범위`} onChange={(e) => update((x) => { x.scores[cfg.k].scope = e.target.value; })} />
      </div>
      {cfg.result && entry.result === 'pass' && (
        <div className="sc-next">
          <span className="sc-next-label">📌 다음 시험 범위</span>
          <input className="inp" type="text" value={entry.nextScope || ''} placeholder="예: 3단원 일차방정식 p.52~60 — 학부모 안내에 그대로 들어갑니다"
            aria-label={`다음 ${cfg.label} 범위`} onChange={(e) => update((x) => { x.scores[cfg.k].nextScope = e.target.value; })} />
        </div>
      )}
      {cfg.result && entry.result === 'retry' && <div className="sc-next mute small">재시험 대상 — 오답은 아래 🔁 오답 테스트 채점판에서 다시 풉니다</div>}
      {cfg.groups ? (
        cfg.groups.map((g) => {
          const gv = entry.groups[g.k];
          const gt = groupTotals(gv);
          return (
            <div className="sc-group" key={g.k}>
              <div className="sc-group-head">
                <span className="sc-group-name">{g.label}</span>
                <DateField label="구간 응시일" value={gv.date} ctx={ctx}
                  onChange={(d) => update((x) => { x.scores[cfg.k].groups[g.k].date = d; })} />
                {gv.date && (
                  <button type="button" className="btn-ghost sm"
                    onClick={() => update((x) => {
                      const grp = x.scores[cfg.k].groups[g.k];
                      g.rounds.forEach((rd) => { grp.rounds[rd].date = grp.date; });
                    })}>회차에 일괄 적용</button>
                )}
                {gt.score != null && <Pill tone={tone(gt.score)}>평균 {gt.score}점</Pill>}
              </div>
              {g.rounds.map((rd) => (
                <ScoreRow key={rd} label={rd} v={gv.rounds[rd]} ctx={ctx} withDate
                  onChange={(nv) => update((x) => { x.scores[cfg.k].groups[g.k].rounds[rd] = nv; })} />
              ))}
            </div>
          );
        })
      ) : cfg.stages ? (
        <StageRows cfg={cfg} entry={entry} update={update} />
      ) : (
        cfg.parts.map((p) => (
          <ScoreRow key={p.k} label={cfg.parts.length > 1 ? p.label : (cfg.scoreOnly ? '점수' : '문항')} v={entry.parts[p.k]}
            ctx={ctx} withDate={perDate} scoreOnly={!!cfg.scoreOnly}
            onChange={(nv) => update((x) => { x.scores[cfg.k].parts[p.k] = nv; })} />
        ))
      )}
    </div>
  );
}

function ScorePicker({ rest, onAdd }) {
  const [open, setOpen] = useState(false);
  if (!rest.length) return <span className="mute small">{rest.length === 0 && onAdd ? '추가했습니다 — 아래에서 점수를 적으세요' : '모든 테스트를 추가했습니다'}</span>;
  if (!open) return <Toggle onClick={() => setOpen(true)}>+ 테스트 점수</Toggle>;
  return (
    <div className="quick">
      {rest.map((t) => (
        <Toggle key={t.k} onClick={() => { onAdd(t.k); setOpen(false); }}>{t.label}</Toggle>
      ))}
      <Toggle onClick={() => setOpen(false)}>닫기</Toggle>
    </div>
  );
}

// 수업 중 단계의 "테스트 점수" 블록
// ctx: { lessonDate, classDays } — '오늘' 버튼과 수업일 표시에 사용
// only: 이 종류만 (예: 마무리의 누적체킹테스트 칸) · label: 줄 이름
export default function ScoreFields({ r, update, ctx, only = null, label = '테스트 점수' }) {
  const pool = only ? SCORE_TESTS.filter((t) => only.includes(t.k)) : SCORE_TESTS;
  const active = pool.filter((t) => r.scores[t.k]);
  const rest = pool.filter((t) => !r.scores[t.k]);
  return (
    <>
      <Row label={label} sub="자동 환산">
        <ScorePicker rest={rest} onAdd={(k) => update((d) => { d.scores[k] = emptyScoreEntry(scoreCfg(k)); })} />
      </Row>
      {active.map((cfg) => (
        <ScoreCard key={cfg.k} cfg={cfg} entry={r.scores[cfg.k]} update={update} ctx={ctx}
          onRemove={() => update((d) => { delete d.scores[cfg.k]; })} />
      ))}
    </>
  );
}
