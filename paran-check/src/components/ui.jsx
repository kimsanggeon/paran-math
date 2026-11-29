import React, { useEffect, useState } from 'react';
import { COUNT_BUTTON_MAX } from '../config/checkItems.js';
import { timerMs, isRunning, fmtDur } from '../lib/logic.js';

// 단일 선택 세그먼트 — 같은 값을 다시 누르면 선택 해제
export function Seg({ options, value, onChange, size = 'md', ariaLabel }) {
  return (
    <div className={`seg seg-${size}`} role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button
            key={String(o.v)}
            type="button"
            role="radio"
            aria-checked={on}
            className={`seg-btn ${on ? `on tone-${o.tone || 'ink'}` : ''}`}
            onClick={() => onChange(on ? null : o.v)}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ on, onClick, children, tone = 'ink', title }) {
  return (
    <button type="button" aria-pressed={!!on} title={title} className={`tog ${on ? `on tone-${tone}` : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}

export function Counter({ label, value = 0, sign, onInc, onDec, compact }) {
  const tone = sign === '-' ? 'neg' : sign === 'n' ? 'neu' : 'pos';
  return (
    <div className={`ctr ${tone} ${value ? 'has' : ''} ${compact ? 'compact' : ''}`}>
      <button type="button" className="ctr-main" onClick={onInc} aria-label={`${label} 1회 추가`}>
        <span className="ctr-label">{label}</span>
        <span className="ctr-val num">{value}</span>
      </button>
      {onDec && value > 0 && (
        <button type="button" className="ctr-dec" onClick={onDec} aria-label={`${label} 1회 빼기`}>−</button>
      )}
    </div>
  );
}

export function Stepper({ label, value, onChange, min = 0, max = 99 }) {
  return (
    <div className="stp">
      <span className="stp-label">{label}</span>
      <button type="button" className="stp-btn" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`${label} 줄이기`}>−</button>
      <span className="stp-val num">{value}</span>
      <button type="button" className="stp-btn" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`${label} 늘리기`}>+</button>
    </div>
  );
}

export function Pill({ tone = 'ink', children }) {
  return <span className={`pill tone-${tone}`}>{children}</span>;
}

export function FocusDots({ value, onChange, labels }) {
  return (
    <div className="focus" role="radiogroup" aria-label="몰입도">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          className={`focus-dot ${value != null && n <= value ? 'fill' : ''} ${value === n ? 'cur' : ''} lv${value ?? 0}`}
          onClick={() => onChange(value === n ? null : n)}
          title={labels?.[n]}
        >
          <span className="num">{n}</span>
        </button>
      ))}
      <span className="focus-label">{value ? labels?.[value] : '몰입도'}</span>
    </div>
  );
}

// "총 n개 중 m개 완료" — 총 개수는 ± 버튼, 완료 개수는 숫자 버튼으로 체크
// overMax: 완료 개수가 총 개수를 넘을 수 있게 (📓 오답노트 풀이 — 지난날 밀린 것까지 푼 경우). 넘은 만큼 '밀린 것 n개 더 풀었음'으로 표시
export function CountPair({ pair, onTotal, onDone, totalLabel = '총', doneLabel = '완료', overMax = 0 }) {
  const total = pair?.total || 0;
  const raw = pair?.done || 0;
  const done = overMax ? raw : Math.min(raw, total || Infinity);
  const left = total ? Math.max(0, total - done) : null;
  const over = overMax ? Math.max(0, raw - total) : 0;
  const btnCount = total > 0 ? Math.min(total, COUNT_BUTTON_MAX) : COUNT_BUTTON_MAX;
  const tooMany = total > COUNT_BUTTON_MAX || over > 0;
  return (
    <div className="pair">
      <div className="pair-top">
        <Stepper label={totalLabel} value={total} max={99} onChange={onTotal} />
        {total > 0 && (
          over > 0 ? <Pill tone="good">전부 완료 · 밀린 것 {over}개 더 풂</Pill>
            : left === 0
              ? <Pill tone="good">전부 완료</Pill>
              : <Pill tone="warn">{left}개 남음</Pill>
        )}
      </div>
      {tooMany ? (
        <Stepper label={doneLabel} value={done} max={total + overMax} onChange={onDone} />
      ) : (
        <div className="nums" role="group" aria-label={`${doneLabel} 개수`}>
          {Array.from({ length: btnCount }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" aria-pressed={done === n}
              className={`numbtn num ${done >= n ? 'fill' : ''} ${done === n ? 'on' : ''}`}
              onClick={() => onDone(done === n ? 0 : n)}>{n}</button>
          ))}
          {overMax > 0 && total > 0 && done >= total && (
            <button type="button" className="numbtn num" title="지난날 밀린 오답노트를 1개 더 풀었음" onClick={() => onDone(done + 1)}>+밀린 것</button>
          )}
        </div>
      )}
    </div>
  );
}

// 스톱워치 — 시작 / 멈춤 / 완료 (오답 수정 시간, 집중 학습 시간에 함께 사용)
export function TimerControl({ timer, doneAt, onStart, onPause, onDone, onReset, onEdit, onEditDoneAt, doneLabel = '완료' }) {
  const running = isRunning(timer);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  const ms = timerMs(timer);
  const started = running || ms > 0;

  return (
    <div className="timer">
      <span className={`timer-val num ${running ? 'run' : ''} ${doneAt ? 'fin' : ''}`}>
        {fmtDur(ms)}
        {doneAt && <small>{doneAt} {doneLabel}</small>}
      </span>
      {!running && !doneAt && (
        <button type="button" className="btn-timer go" onClick={onStart}>{started ? '계속' : '시작'}</button>
      )}
      {running && <button type="button" className="btn-timer stop" onClick={onPause}>멈춤</button>}
      {started && !doneAt && <button type="button" className="btn-timer done" onClick={onDone}>{doneLabel}</button>}
      {(doneAt || started) && (
        <button type="button" className="btn-ghost sm" onClick={onReset}>{doneAt ? '다시' : '초기화'}</button>
      )}
      {onEdit && !running && <button type="button" className="btn-ghost sm" title="걸린 시간을 직접 적습니다" onClick={onEdit}>✎ 시간</button>}
      {onEditDoneAt && doneAt && <button type="button" className="btn-ghost sm" title="완료 시각을 직접 적습니다" onClick={onEditDoneAt}>✎ 시각</button>}
    </div>
  );
}

export function Row({ label, children, sub }) {
  return (
    <div className="row">
      <div className="row-label">{label}{sub && <small>{sub}</small>}</div>
      <div className="row-body">{children}</div>
    </div>
  );
}
