import React from 'react';
import { WN_BACKLOG_START, WN_BACKLOG_LIMIT, WN_BACKLOG_PENALTY, WN_BACKLOG_WARN, WRONG_NOTE } from '../config/checkItems.js';
import { labelOf } from '../lib/logic.js';

// 📓 오답노트 날짜별 현황 — 오늘부터 거꾸로: 풀어야 할 / 푼 / 밀림(누적) / 보충
//    rows: 다른 날 기록 [{ date, writeTotal, writeDone, solveTotal, solveDone, backlogMin, backlogCount, wrongNote }]
//    r: 오늘 기록(화면 최신값) · date: 오늘
//    밀림 누적은 시행일(WN_BACKLOG_START)부터 세고, 보충이 붙은 날 다음부터 0에서 다시 센다.
export function buildWrongNoteRows(rows, r, date) {
  const list = (rows || []).filter((x) => x && x.date && x.date !== date).map((x) => ({ ...x }));
  if (r && r.attendance?.status && r.attendance.status !== 'absent') {
    list.push({ date, writeTotal: r.wrongNoteWrite?.total || 0, writeDone: r.wrongNoteWrite?.done || 0, solveTotal: r.wrongNoteSolve?.total || 0, solveDone: r.wrongNoteSolve?.done || 0,
      backlogMin: r.wrongNoteBacklog?.min || 0, backlogCount: r.wrongNoteBacklog?.count || 0, adjust: Number(r.wrongNoteBacklogAdjust?.n) || 0, wrongNote: r.wrongNote || null, today: true });
  }
  list.sort((a, b) => a.date.localeCompare(b.date));
  let run = 0;
  list.forEach((x) => {
    if (x.date < WN_BACKLOG_START) { x.backlog = null; return; }
    run = Math.max(0, run + (x.solveTotal - x.solveDone) - (x.adjust || 0));
    x.backlog = x.backlogMin > 0 ? (x.backlogCount || run) : run;
    if (x.backlogMin > 0) run = 0; // 보충이 붙은 날 → 다음 날부터 0
  });
  return list.reverse();
}

export default function WrongNoteTable({ rows, r, date, compact = false }) {
  const list = buildWrongNoteRows(rows, r, date);
  if (!list.length) return <p className="mute small">아직 오답노트 기록이 없습니다.</p>;
  const cur = list.find((x) => x.backlog != null);
  const curN = cur ? cur.backlog : 0;
  const tone = curN >= WN_BACKLOG_LIMIT ? 'bad' : curN >= WN_BACKLOG_WARN ? 'warn' : 'good';
  return (
    <div className="wn-table">
      <div className={`wn-now tone-text-${tone}`}>
        지금 밀려 있는 오답노트 <b className="num">{curN}</b>개
        <small className="mute"> · {WN_BACKLOG_LIMIT}개가 되면 보충 {WN_BACKLOG_PENALTY}분 (시행 {WN_BACKLOG_START.slice(5).replace('-', '/')}부터)</small>
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>날짜</th><th>작성</th><th className="r">풀어야 할</th><th className="r">푼</th><th className="r">안 푼</th><th className="r">밀림 누적</th><th className="r">보충</th></tr></thead>
          <tbody>
            {list.slice(0, compact ? 6 : 60).map((x) => {
              const left = x.solveTotal - x.solveDone;
              return (
                <tr key={x.date} className={x.today ? 'today' : ''}>
                  <td>{x.date.slice(5).replace('-', '/')}{x.today ? ' (오늘)' : ''}</td>
                  <td>{x.wrongNote ? labelOf(WRONG_NOTE, x.wrongNote) : <span className="mute">—</span>}{x.writeTotal ? <small className="mute"> {Math.min(x.writeDone, x.writeTotal)}/{x.writeTotal}</small> : null}</td>
                  <td className="r num">{x.solveTotal || <span className="mute">—</span>}</td>
                  <td className="r num">{x.solveDone || <span className="mute">—</span>}</td>
                  <td className={`r num ${left > 0 ? 'tone-text-warn' : left < 0 ? 'tone-text-good' : ''}`}>{left > 0 ? left : left < 0 ? `밀린 것 ${-left}개 더 풂` : <span className="mute">0</span>}{x.adjust ? <small className="tone-text-good"> ✂ −{x.adjust}</small> : null}</td>
                  <td className={`r num ${x.backlog == null ? 'mute' : x.backlog >= WN_BACKLOG_LIMIT ? 'tone-text-bad' : x.backlog >= WN_BACKLOG_WARN ? 'tone-text-warn' : ''}`}>{x.backlog == null ? '—' : x.backlog}</td>
                  <td className="r num">{x.backlogMin ? <span className="pen">+{x.backlogMin}분 · 누적 0부터</span> : <span className="mute">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
