import { askText, notify } from '../lib/dialog.js';
import React, { useState } from 'react';
import {
  ATTENDANCE, HOMEWORK, HOMEWORK_PROCESS, WRONG_NOTE, BLANK_TEST, FOCUS_LABEL, DONE_UNDONE, LIVE_NOTES,
  WN_BACKLOG_START, WN_BACKLOG_LIMIT, WN_BACKLOG_PENALTY, WN_BACKLOG_WARN,
} from '../config/checkItems.js';
import {
  withDefaults, flagsOf, labelOf, accuracyPct, accuracyZone, classSummary, positiveCount, negativeCount,
  penaltyMin, fixLeft, hasFix, hasPair, pairText, pairLeft, fixElapsedMs, fmtDur, studyMs, studyMin, neutralCount,
  fmtMin, isMakeupConfirmed, penaltyReasons, MAKEUP_CONFIRM_MIN, activeTests, testDone, testLeft,
  activeScores, scoreTotals, homeworkLabel, homeworkTone,
} from '../lib/logic.js';
import { Pill } from './ui.jsx';

const toneOf = (list, v) => list.find((o) => o.v === v)?.tone || 'mute';

function Stat({ label, value, sub, tone }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value num">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export default function Report({
  students, records, onOpen, onMessage, makeupLeft = () => 0, totalsOf = () => ({}), onClearMakeup, wnMakeupLeft = () => 0, date,
}) {
  const [confirmId, setConfirmId] = useState(null);
  const s = classSummary(students, records);
  const classPct = s.solved ? Math.round((s.correct / s.solved) * 100) : null;
  const zone = accuracyZone(classPct);
  const makeupRows = students
    .map((st) => ({ st, min: makeupLeft(st.id) }))
    .filter((x) => x.min > 0)
    .sort((a, b) => b.min - a.min);
  const confirmedRows = makeupRows.filter((x) => isMakeupConfirmed(x.min));

  const solveSum = students.reduce((sum, st) => sum + (totalsOf(st.id).solveDone || 0), 0);
  const solveToday = students.reduce((sum, st) => {
    const w = withDefaults(records[st.id]).wrongNoteSolve;
    return sum + Math.min(w.done || 0, w.total || w.done || 0);
  }, 0);

  const testPending = students.filter((st) => activeTests(withDefaults(records[st.id])).some((t) => !testDone(t.v))).length;

  const flagged = students
    .map((st) => ({ st, r: withDefaults(records[st.id]) }))
    .map((x) => ({ ...x, flags: flagsOf(x.r) }))
    .filter((x) => x.flags.length);

  return (
    <div className="report">
      <div className="stats">
        <Stat label="출석" value={`${s.present}/${s.total}`} />
        <Stat label="숙제 완료" value={`${s.hwDone}/${s.hwChecked || 0}`} sub="확인한 학생 기준" />
        <Stat label="오늘 보충" value={`${s.penaltyTotal}분`} tone={s.penaltyTotal ? 'bad' : undefined} sub={`${s.penaltyStudents}명 · 숙제·풀이과정`} />
        <Stat label="보충 확정" value={`${confirmedRows.length}`} tone={confirmedRows.length ? 'bad' : undefined} sub={`누적 ${MAKEUP_CONFIRM_MIN}분 이상`} />
        <Stat label="평균 집중 시간" value={s.studyAvgMin == null ? '—' : `${s.studyAvgMin}분`} sub={`${s.studyCount}명 기록`} />
        <Stat label="평균 몰입도" value={s.focusAvg == null ? '—' : s.focusAvg.toFixed(1)} sub="5점 만점" />
        <Stat label="반 정답률" value={classPct == null ? '—' : `${classPct}%`} sub={zone ? zone.label : `${s.solved}문항`} />
        <Stat label="오답 다시 풀기" value={`${solveSum}개`} sub={`오늘 ${solveToday}개 · 최근 8주 누적`} />
        <Stat label="테스트 수정 미완" value={`${testPending}`} tone={testPending ? 'bad' : undefined} sub="체크한 테스트 기준" />
        <Stat label="백지 통과" value={`${s.blankPass}`} sub={`${s.present}명 중`} />
        <Stat label="주의 필요" value={`${s.flagged}`} tone={s.flagged ? 'bad' : undefined} sub="빨간 플래그 1개 이상" />
      </div>

      {makeupRows.length > 0 && (
        <section className={`makeup ${confirmedRows.length ? 'hot' : ''}`}>
          <h3>
            누적 보충 시간
            {confirmedRows.length > 0 && <span className="makeup-fixed">보충 확정 {confirmedRows.length}명</span>}
          </h3>
          <ul>
            {makeupRows.map(({ st, min }) => {
              const r = withDefaults(records[st.id]);
              const today = penaltyMin(r);
              return (
                <li key={st.id} className={isMakeupConfirmed(min) ? 'on' : ''}>
                  <button type="button" className="link" onClick={() => onOpen(st.id)}>{st.name}</button>
                  <span className={`makeup-min num ${isMakeupConfirmed(min) ? 'hot' : ''}`}>{fmtMin(min)}</span>
                  <span className="mute small">
                    {today ? `오늘 +${today}분 (${penaltyReasons(r).map((x) => x.label).join(', ')})` : '오늘 추가 없음'}
                    {wnMakeupLeft(st.id) > 0 && <> · <span className="tone-text-bad">📓 오답노트 보충 {wnMakeupLeft(st.id)}분 남음</span></>}
                  </span>
                  {onClearMakeup && (
                    confirmId === st.id ? (
                      <span className="makeup-acts">
                        <button type="button" className="btn-danger sm" onClick={() => { onClearMakeup(st.id, min); setConfirmId(null); }}>전부 완료</button>
                        <button type="button" className="btn-ghost sm" onClick={() => { onClearMakeup(st.id, Math.min(min, 60)); setConfirmId(null); }}>60분만</button>
                        {wnMakeupLeft(st.id) > 0 && (
                          <button type="button" className="btn-ghost sm" title="오답노트 누적으로 붙은 보충을 실시했을 때 — 오답노트 보충 남은 시간이 줄어듭니다"
                            onClick={() => { onClearMakeup(st.id, Math.min(min, wnMakeupLeft(st.id)), 'done', '오답노트 누적 보충 실시', 'wrongnote'); setConfirmId(null); }}>📓 오답노트 보충 {Math.min(min, wnMakeupLeft(st.id))}분 완료</button>
                        )}
                        <button type="button" className="btn-ghost sm" onClick={async () => {
                          // ✂️ 특별한 사정으로 보충 시간 감면 — 분·사유를 남긴다 (몰입관 웹앱·학부모 화면에 '감면'으로 표시)
                          const v = await askText({ title: `${st.name} 보충 감면`, message: `감면할 보충 시간(분)을 입력하세요 (남은 ${min}분)`, value: String(Math.min(min, 10)), inputMode: 'numeric' });
                          const n = Math.min(min, Math.max(0, Math.round(Number(v) || 0)));
                          if (!n) return;
                          const why = await askText({ title: '감면 사유', message: '예: 병결 확인, 학교 행사 — 기록에 남습니다', value: '' });
                          if (why == null || !why.trim()) { await notify('감면 사유를 입력해야 처리됩니다.'); return; }
                          onClearMakeup(st.id, n, 'waive', why.trim()); setConfirmId(null);
                        }}>감면…</button>
                        <button type="button" className="btn-ghost sm" onClick={() => setConfirmId(null)}>취소</button>
                      </span>
                    ) : (
                      <button type="button" className="btn-ghost sm" onClick={() => setConfirmId(st.id)}>보충 완료·감면</button>
                    )
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mute small">최근 8주 기록 합계에서 이미 보충한 시간을 뺀 값입니다. 누적 {MAKEUP_CONFIRM_MIN}분을 넘으면 보충 확정으로 표시됩니다.</p>
        </section>
      )}

      {(() => {
        // 📓 오답노트 밀림 — 지난 수업까지 밀린 개수 + 오늘, 많은 순
        const rows = students.map((st) => { const r = withDefaults(records[st.id]); const t = totalsOf(st.id); const todayN = r.attendance.status && r.attendance.status !== 'absent' ? (r.wrongNoteSolve.total - r.wrongNoteSolve.done - (Number(r.wrongNoteBacklogAdjust?.n) || 0)) : 0; return { st, n: Math.max(0, (t.wnBacklog || 0) + todayN), pen: r.wrongNoteBacklog?.min || 0 }; })
          .filter((x) => x.n > 0 || x.pen > 0).sort((a, b) => b.n - a.n);
        if (!rows.length) return null;
        return (
          <section className="makeup">
            <h3>📓 오답노트 밀림 (안 푼 개수 누적)</h3>
            <ul>
              {rows.map(({ st, n, pen }) => (
                <li key={st.id} className={n >= WN_BACKLOG_LIMIT ? 'on' : ''}>
                  <button type="button" className="link" onClick={() => onOpen(st.id)}>{st.name}</button>
                  <span className={`makeup-min num ${n >= WN_BACKLOG_LIMIT ? 'hot' : ''}`}>{n}개</span>
                  <span className="mute small">{pen ? `오늘 보충 +${pen}분 부과 · 누적 0부터 다시` : n >= WN_BACKLOG_WARN ? `${WN_BACKLOG_LIMIT}개가 되면 보충 ${WN_BACKLOG_PENALTY}분` : ''}</span>
                </li>
              ))}
            </ul>
            <p className="mute small">{WN_BACKLOG_START.slice(5).replace('-', '/')}부터 '풀어야 할 개수 − 푼 개수'를 누적합니다. {WN_BACKLOG_LIMIT}개마다 보충 {WN_BACKLOG_PENALTY}분이 그날 기록에 붙고 누적은 0부터 다시 셉니다. 학생 이름을 누르면 날짜별 현황표가 보입니다.</p>
          </section>
        );
      })()}

      {flagged.length > 0 && (
        <section className="attention">
          <h3>수업 후 챙길 학생</h3>
          <ul>
            {flagged.map(({ st, flags }) => (
              <li key={st.id}>
                <button type="button" className="link" onClick={() => onOpen(st.id)}>{st.name}</button>
                <span className="flags">{flags.map((f) => <Pill key={f.k} tone={f.tone}>{f.label}</Pill>)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>학생</th><th>출결</th><th>숙제</th><th className="r">오답수정</th><th className="r">수정완료</th><th>풀이과정</th><th className="r">보충</th><th>오답노트</th><th className="r">작성</th><th className="r">풀이</th><th className="r">누적 풀이</th><th>테스트 점수</th><th>테스트 수정</th><th>개념노트</th><th>백지테스트</th><th>몰입도</th><th className="r">집중시간</th>
              <th className="r">＋ / −</th><th className="r">물·화장실</th><th className="r">정답률</th><th>백지</th><th>안내문</th>
            </tr>
          </thead>
          <tbody>
            {students.map((st) => {
              const r = withDefaults(records[st.id]);
              const pct = accuracyPct(r);
              const z = accuracyZone(pct);
              const absent = r.attendance.status === 'absent';
              return (
                <tr key={st.id} className={absent ? 'dim' : ''}>
                  <td><button type="button" className="link" onClick={() => onOpen(st.id)}>{st.name}</button></td>
                  <td>{r.attendance.status ? <Pill tone={toneOf(ATTENDANCE, r.attendance.status)}>{labelOf(ATTENDANCE, r.attendance.status)}{r.attendance.lateMin ? ` ${r.attendance.lateMin}분` : ''}</Pill> : <span className="mute">—</span>}</td>
                  <td>{r.homework.status ? <Pill tone={homeworkTone(r.homework)}>{homeworkLabel(r.homework)}</Pill> : <span className="mute">—</span>}</td>
                  <td className="r num">{hasFix(r) ? <span className={fixLeft(r) ? 'tone-text-warn' : 'tone-text-good'}>{Math.min(r.homework.fix.done, r.homework.fix.total)}/{r.homework.fix.total}</span> : <span className="mute">—</span>}</td>
                  <td className="r num">
                    {r.homework.fix.doneAt || fixElapsedMs(r) > 0 ? (
                      <span className={r.homework.fix.doneAt ? 'tone-text-good' : 'tone-text-warn'}>
                        {r.homework.fix.doneAt || '진행'}
                        {fixElapsedMs(r) > 0 && <small className="mute"> {fmtDur(fixElapsedMs(r))}</small>}
                      </span>
                    ) : <span className="mute">—</span>}
                  </td>
                  <td>{r.homework.process ? <Pill tone={toneOf(HOMEWORK_PROCESS, r.homework.process)}>{labelOf(HOMEWORK_PROCESS, r.homework.process)}</Pill> : <span className="mute">—</span>}</td>
                  <td className="r num">{penaltyMin(r) ? <span className="pen">+{penaltyMin(r)}분</span> : <span className="mute">—</span>}</td>
                  <td>{r.wrongNote ? <Pill tone={toneOf(WRONG_NOTE, r.wrongNote)}>{labelOf(WRONG_NOTE, r.wrongNote)}</Pill> : <span className="mute">—</span>}</td>
                  <td className="r num">{hasPair(r.wrongNoteWrite) ? <span className={pairLeft(r.wrongNoteWrite) ? 'tone-text-warn' : 'tone-text-good'}>{pairText(r.wrongNoteWrite)}</span> : <span className="mute">—</span>}</td>
                  <td className="r num">{hasPair(r.wrongNoteSolve) ? <span className={pairLeft(r.wrongNoteSolve) ? 'tone-text-warn' : 'tone-text-good'}>{pairText(r.wrongNoteSolve)}</span> : <span className="mute">—</span>}</td>
                  <td className="r num">{totalsOf(st.id).solveDone ? <b>{totalsOf(st.id).solveDone}</b> : <span className="mute">—</span>}</td>
                  <td>
                    {activeScores(r).filter(({ cfg, entry }) => scoreTotals(entry, cfg).total).length ? (
                      <span className="tests-cell">
                        {activeScores(r).map(({ cfg, entry }) => {
                          const t = scoreTotals(entry, cfg);
                          if (!t.total) return null;
                          return (
                            <Pill key={cfg.k} tone={t.score >= 80 ? 'good' : t.score >= 60 ? 'warn' : 'bad'}>
                              {cfg.short} {t.score}
                            </Pill>
                          );
                        })}
                      </span>
                    ) : <span className="mute">—</span>}
                  </td>
                  <td>
                    {activeTests(r).length ? (
                      <span className="tests-cell" title={activeTests(r).map((t) => `${t.label} ${t.v.total ? `${Math.min(t.v.done, t.v.total)}/${t.v.total}` : (t.v.status || '-')}`).join(', ')}>
                        {activeTests(r).map((t) => (
                          <Pill key={t.k} tone={testDone(t.v) ? 'good' : 'warn'}>
                            {t.short}{t.v.total ? ` ${Math.min(t.v.done, t.v.total)}/${t.v.total}` : ''}
                          </Pill>
                        ))}
                      </span>
                    ) : <span className="mute">—</span>}
                  </td>
                  {LIVE_NOTES.map((n) => (
                    <td key={n.k}>{r[n.k] ? <Pill tone={(DONE_UNDONE.find((o) => o.v === r[n.k]) || {}).tone}>{labelOf(DONE_UNDONE, r[n.k])}</Pill> : <span className="mute">—</span>}</td>
                  ))}
                  <td>{r.focus ? <span className="num">{r.focus} <small className="mute">{FOCUS_LABEL[r.focus]}</small></span> : <span className="mute">—</span>}</td>
                  <td className="r num">{studyMs(r) > 0 ? `${studyMin(r)}분` : <span className="mute">—</span>}</td>
                  <td className="r num"><span className="pos-t">+{positiveCount(r)}</span> / <span className="neg-t">−{negativeCount(r)}</span></td>
                  <td className="r num" title={(r.events || []).filter((e) => e.k === 'water' || e.k === 'toilet').map((e) => `${e.k === 'water' ? '물' : '화장실'} ${e.at}`).join('\n') || undefined}>
                    {neutralCount(r) ? <span className="tone-text-info">{r.counts.water || 0}·{r.counts.toilet || 0}</span> : <span className="mute">—</span>}
                    {(r.events || []).some((e) => e.k === 'toilet') && (
                      <div className="mute" style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>{(r.events || []).filter((e) => e.k === 'toilet').map((e) => e.at).join(' ')}</div>
                    )}
                  </td>
                  <td className="r num">{pct == null ? <span className="mute">—</span> : <span className={`tone-text-${z.tone}`}>{pct}%</span>}</td>
                  <td>{r.blankTest ? <Pill tone={toneOf(BLANK_TEST, r.blankTest)}>{labelOf(BLANK_TEST, r.blankTest)}</Pill> : <span className="mute">—</span>}</td>
                  <td><button type="button" className="btn-ghost sm" onClick={() => onMessage(st.id)}>보기</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
