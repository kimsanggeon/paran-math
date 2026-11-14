// 🔁 오답 테스트 — 몰입관 웹앱 '오답 정복'과 연동.
//    학생의 학습 보고서에서 아직 정복 못 한 오답(최근 4주)을 가져와 O/X로 채점하고,
//    저장하면 보고서의 conquests[]에 그대로 기록된다 (몰입관 웹앱 오답 정복 화면과 같은 규칙).
//    채점한 개수/정답 수는 수업체크의 '오답 테스트' 점수(r.scores.retest)에도 자동으로 들어간다.
import React, { useEffect, useMemo, useState } from 'react';
import { buildConquestCards, appendConquestAttempts, groupCards, kstDateStr } from '../lib/conquest.js';
import { Pill } from './ui.jsx';

const ET = ['개념', '계산', '해석', '전략', '조건', '시간', '단위', '기타'];

export default function RetestPanel({ store, student, date, r, update }) {
  const [report, setReport] = useState(undefined); // undefined=로딩, null=없음
  const [pending, setPending] = useState({}); // key → 'right' | 'wrong' | ''
  const [etOf, setEtOf] = useState({}); // key → 오답 유형
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [showAll, setShowAll] = useState(false);
  const today = date || kstDateStr();

  useEffect(() => {
    if (!store?.subscribeReport) { setReport(null); return undefined; }
    return store.subscribeReport(student.name, (rd) => setReport(rd));
  }, [store, student.name]);

  const cards = useMemo(() => (report ? buildConquestCards(report, today) : []), [report, today]);
  const cutoff = useMemo(() => kstDateStr(new Date(today + 'T03:00:00Z').getTime() - 28 * 86400000), [today]);
  // 아직 정복 못 한 오답 전체 (오늘 본 시험 포함 — 같은 날 바로 다시 풀 수도 있다)
  const openAll = useMemo(() => cards.filter((c) => (c.status === 'open' || c.status === 'verify') && c.date <= today), [cards, today]);
  // 기본 목록은 최근 4주. 실제 시험일을 고르면 기간과 상관없이 그 날짜 시험을 보여 준다.
  const todo = useMemo(() => openAll.filter((c) => c.date >= cutoff), [openAll, cutoff]);
  const allGroups = useMemo(() => groupCards(todo), [todo]);
  const srcDate = r?.scores?.retest?.sourceDate || '';
  const groups = useMemo(() => (srcDate ? groupCards(openAll.filter((c) => c.date === srcDate)) : allGroups), [allGroups, openAll, srcDate]);
  const shown = srcDate || showAll ? groups : groups.slice(0, 1);
  const dates = useMemo(() => [...new Set(openAll.map((c) => c.date))].sort().reverse().slice(0, 10), [openAll]);
  const setSrc = (d) => update((x) => {
    x.scores.retest = x.scores.retest || { date: today, sourceDate: '', parts: { main: { total: 0, correct: 0, date: '' } } };
    x.scores.retest.sourceDate = d;
  });

  const markOf = (c) => (pending[c.key] !== undefined ? pending[c.key] : (c.todayResult || ''));
  const cycle = (c) => setPending((p) => {
    const cur = p[c.key] !== undefined ? p[c.key] : (c.todayResult || '');
    const next = cur === '' ? 'right' : cur === 'right' ? 'wrong' : '';
    const out = { ...p };
    if (next === (c.todayResult || '')) delete out[c.key]; else out[c.key] = next;
    return out;
  });
  const pendingN = Object.keys(pending).length;

  const save = async () => {
    const filled = Object.entries(pending).filter(([, v]) => v === 'right' || v === 'wrong')
      .map(([key, result]) => ({ key, result, errorType: result === 'wrong' ? (etOf[key] || '') : '' }));
    if (!filled.length) return;
    setBusy(true);
    try {
      await store.saveConquestResults(student.name, (fresh) => appendConquestAttempts(fresh, filled, today));
      // 오늘 채점한 전체(저장된 것 포함)로 '오답 테스트' 점수를 맞춘다
      const graded = groups.flatMap((g) => g.items).map((c) => (pending[c.key] !== undefined ? pending[c.key] : c.todayResult)).filter((v) => v === 'right' || v === 'wrong');
      const correct = graded.filter((v) => v === 'right').length;
      update((d) => {
        d.scores.retest = d.scores.retest || { date: today, sourceDate: '', parts: { main: { total: 0, correct: 0, date: '' } } };
        d.scores.retest.date = today; // 응시일
        if (groups[0]?.date) d.scores.retest.sourceDate = groups[0].date; // 실제 시험일 = 채점한 원시험 날짜
        d.scores.retest.parts.main = { total: graded.length, correct, date: today };
      });
      setPending({});
      setMsg(`저장 ✓ 정답 ${correct} / ${graded.length} — 몰입관 웹앱 오답 정복에 반영됨`);
    } catch (e) { setMsg(e?.message || '저장하지 못했습니다'); }
    setBusy(false);
  };

  if (report === undefined) return <div className="hw-panel hw-muted">🔁 오답 정복 목록 불러오는 중…</div>;
  if (!report) return <div className="hw-panel hw-muted">🔁 몰입관 웹앱 학습 보고서가 없어 오답 테스트를 만들 수 없습니다.</div>;
  if (!todo.length && !groups.length) return (
    <div className="hw-panel hw-muted">🔁 최근 4주에 재시험할 오답이 없습니다. {cards.length ? `(누적 ${cards.length}문제 중 정복 ${cards.filter((c) => c.status === 'conquered').length})` : ''}
      {openAll.length > 0 && <div className="rt-dates" style={{ marginTop: 6 }}><span className="mute small">이전 시험일</span>
        {[...new Set(openAll.map((c) => c.date))].sort().reverse().slice(0, 8).map((d) => (
          <button key={d} type="button" className="seg-btn" onClick={() => setSrc(d)}>{d.slice(5).replace('-', '/')}</button>
        ))}</div>}
    </div>
  );

  return (
    <div className="hw-panel">
      <div className="hw-head"><b>🔁 오답 테스트</b><small>몰입관 웹앱 오답 정복과 연동 · 탭: 미채점 → O → X · 연속 2회 정답이면 정복</small></div>
      <div className="rt-dates">
        <span className="mute small">실제 시험일</span>
        {dates.map((d) => (
          <button key={d} type="button" className={`seg-btn ${srcDate === d ? 'on tone-ink' : ''}`} onClick={() => setSrc(srcDate === d ? '' : d)}>
            {d.slice(5).replace('-', '/')} <small>({openAll.filter((c) => c.date === d).length})</small>
          </button>
        ))}
      </div>
      {srcDate && !groups.length && <div className="hw-err">{srcDate}에 본 시험의 미정복 오답이 몰입관 웹앱 보고서에 없습니다. (오답 정복 대상은 일일·주간·월말테스트의 ✗ 문제입니다) 위 날짜 중에서 골라 주세요.</div>}
      {shown.map((g) => (
        <div key={g.key} className="hw-group">
          <div className="hw-session">{g.date} · {g.testName}{g.scope ? ` · ${g.scope}` : ''} <span className="mute">({g.items.length}문제)</span></div>
          <div className="rt-grid">
            {g.items.map((c) => {
              const m = markOf(c);
              return (
                <div key={c.key} className={`rt-cell ${m}`}>
                  <button type="button" className={`rt-btn ${m}`} onClick={() => cycle(c)} disabled={busy}
                    title={`${c.no}번 · ${c.rounds}회차${c.status === 'verify' ? ' · 확인' : ''}`}>
                    <span className="rt-no">{c.no}</span>
                    <span className="rt-mark">{m === 'right' ? '○' : m === 'wrong' ? '✗' : '—'}</span>
                    <span className="rt-round">{c.rounds}회{c.status === 'verify' ? '·확인' : ''}</span>
                  </button>
                  {m === 'wrong' && (
                    <select className="rt-et" value={etOf[c.key] || c.currentErrorType || ''} onChange={(e) => setEtOf({ ...etOf, [c.key]: e.target.value })}>
                      <option value="">유형</option>
                      {ET.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {!srcDate && groups.length > 1 && (
        <button type="button" className="hw-link" onClick={() => setShowAll(!showAll)}>
          {showAll ? '최근 시험만 보기' : `이전 시험 ${groups.length - 1}개 더 보기 (${groups.slice(1).reduce((n, g) => n + g.items.length, 0)}문제)`}
        </button>
      )}
      <div className="rt-foot">
        {pendingN > 0 ? <Pill tone="warn">{pendingN}문제 채점 중 — 저장 필요</Pill> : <span className="mute small">{msg || '채점 후 저장을 누르세요'}</span>}
        <button type="button" className="seg-btn on tone-good" disabled={busy || !pendingN} onClick={save}>{busy ? '저장 중…' : '채점 저장'}</button>
      </div>
    </div>
  );
}
