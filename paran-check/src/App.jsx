import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PHASES, emptyRecord, PLAN_ITEMS } from './config/checkItems.js';
import { ACADEMY_NAME, LAUNCH_DATE } from './config/integration.js';
import HomeworkPanel from './components/HomeworkPanel.jsx';
import ReportSync from './components/ReportSync.jsx';
import WrongNoteTable from './components/WrongNoteTable.jsx';
import { renderParentCard, renderLinkPreview, PARENT_PAGE_URL, makeShareToken, shareUrl, buildSharePayload } from './lib/shareCard.js';
import { noClassInfo, setClosures, manualDay } from './config/holidays.js';
import {
  withDefaults, phaseDone, flagsOf, todayStr, prettyDate, parentMessage, accuracyPct, classLabel,
  planItems, planText, planByDate, todayPlanStatus, upcomingPlan, nextClassDate, isClassDay,
  positiveCount, negativeCount, neutralCount, penaltyMin, fixElapsedMs, studyMs, wrongNotePenalty, applyBacklog, homeworkPercentOf, homeworkLabel,
  fmtMin, isMakeupConfirmed, lookbackDate, MAKEUP_CONFIRM_MIN, activeScores, scoreTotals, stageText, groupTotals, nowHM, towerFloorBonus, solveStats,
} from './lib/logic.js';

// ⏱ 상세 시트 단계 제목 옆에 '체크한 시각'을 보여준다 — { 'attendance.status': '17:31' } → "출결 17:31"
const STAMP_LABELS = {
  'attendance.status': '출결', 'homework.status': '숙제', 'homework.process': '풀이과정', wrongNote: '오답노트',
  focus: '몰입도', startSpeed: '착수', conceptNote: '개념노트', blankNote: '백지테스트', blankTest: '백지 결과', understanding: '이해도',
};
const PHASE_STAMPS = {
  arrival: ['attendance.status', 'homework.status', 'homework.process', 'wrongNote'],
  live: ['focus', 'conceptNote', 'blankNote'],
  wrap: ['blankTest', 'understanding'],
};
function StampLine({ r, phase }) {
  const s = r?.stamps || {};
  const items = PHASE_STAMPS[phase].filter((k) => s[k]).map((k) => `${STAMP_LABELS[k]} ${s[k]}`);
  if (!items.length) return null;
  return <span className="stamp-line">⏱ {items.join(' · ')}</span>;
}
import { createStore } from './data/index.js';
import { ArrivalFields, LiveFields, WrapFields, BookFields, PlanFields } from './components/Fields.jsx';
import ScoreFields from './components/Scores.jsx';
import { emptyBook } from './config/textbooks.js';
import { genId } from './lib/content.js';
import DialogHost from './components/Dialog.jsx';
import { askText, askConfirm, notify } from './lib/dialog.js';
import Report from './components/Report.jsx';
import Roster from './components/Roster.jsx';
import InstallButton from './components/InstallButton.jsx';
import { Pill } from './components/ui.jsx';

const clone = (o) => JSON.parse(JSON.stringify(o));

// Firestore에 함께 저장되는 요약 — 몰입관 웹앱이 record 해석 없이 바로 쓰도록
function summarize(r, ctx = {}) { // ctx.date: 기록 날짜 (예정·다가올 예정 계산)
  return {
    attendance: r.attendance.status,
    homework: r.homework.status,
    homeworkExempt: !!r.homework.exempt, // 🎫 숙제 면제권 사용
    homeworkExemptGift: !!r.homework.exemptGift, // 🎁 선생님 선물
    firstDay: !!r.firstDay, // 🌱 첫 수업 — 숙제·오답노트 면제 (면제권 차감 없음)
    nextHomeworkGift: !!r.nextHomeworkGift,
    nextHomeworkExempt: !!r.nextHomeworkExempt, // 🎫 오늘 내는 숙제 면제 (다음 수업 입실 체크에 전달)
    nextWrongNoteExempt: !!r.nextWrongNoteExempt,
    nextSkipWrongNote: !!r.nextSkip?.wrongNote, nextSkipEssay: !!r.nextSkip?.essay, // 🚫 오늘 내지 않은 숙제 (다음 수업에 전달)
    skippedWrongNote: !!r.skipped?.wrongNote, skippedEssay: !!r.skipped?.essay, // 🚫 지난 수업에서 내지 않은 숙제 (오늘 검사 없음)
    testOnly: !!r.testOnly, // 🧪 수업 없는 날 시험 결과만 적은 기록
    nextPlan: planItems(r.nextPlan).length ? { date: r.nextPlan.date || planItems(r.nextPlan)[0].date, text: planText(r.nextPlan), items: planItems(r.nextPlan).map((x) => x.k), byDate: planByDate(r.nextPlan).map((g) => ({ date: g.date, text: g.text })) } : null, // 📌 다음 수업 예고 (항목별 날짜)
    todayPlan: (() => { const tp = todayPlanStatus(r, ctx?.date); return tp.length ? tp.map((x) => ({ k: x.k, label: x.label, done: x.done, date: x.date, stale: x.stale })) : null; })(),
    upcoming: (() => { const u = ctx?.date ? upcomingPlan(r, ctx.date) : []; return u.length ? u.map((g) => ({ date: g.date, text: g.text })) : null; })(), // 🗓 다가올 테스트 예정 (학부모 안내)
    wrongNoteExempt: !!r.wrongNoteExempt, // 🎫 오답노트 면제권 사용
    homeworkPercent: homeworkPercentOf(r.homework), // 해 온 비율 (완료 100 · 미완료 0 · 예전 '약간 미완료' 80)
    homeworkLabel: r.homework.exempt ? '' : homeworkLabel(r.homework), // '완료' · '70% 완료' · '미완료' · '미지참'
    process: r.homework.process,
    essay: r.homework.essay || null, // 📝 논서술형 { total, done, process }
    fixTotal: r.homework.fix.total,
    fixDone: Math.min(r.homework.fix.done, r.homework.fix.total),
    fixDoneAt: r.homework.fix.doneAt, // 오답 수정 완료 시각 'HH:MM'
    fixElapsedSec: Math.round(fixElapsedMs(r) / 1000), // 오답 수정 소요 시간(초)
    conceptNote: r.conceptNote,
    blankNote: r.blankNote,
    conceptNoteHeld: r.conceptNoteHeld ?? null, conceptNoteScope: r.conceptNoteScope || '', // 📘 실시 여부 · 범위
    blankNoteHeld: r.blankNoteHeld ?? null, blankNoteScope: r.blankNoteScope || '',
    penaltyMin: penaltyMin(r), // 벌칙 보충 시간(분) — 숙제·풀이과정 + 교정 행동 (참여·선생님 감면 적용 후)
    penaltyAdjust: r.penaltyAdjust || null, // ✂️ 선생님 감면 { min, reason }
    towerFloorBonus: towerFloorBonus(r), // 🏰 질문·설명발표 1회당 0.3층 (몰입관 웹앱 탑에 합산)
    wrongNoteWrite: r.wrongNoteWrite, // { total, done } 작성해야 할 개수 / 작성 완료
    wrongNoteSolve: r.wrongNoteSolve, // { total, done } 다시 풀어야 할 개수 / 풀이 완료 (밀린 것을 풀면 done > total)
    wrongNote: r.wrongNote,
    wrongNotePenalty: wrongNotePenalty(r), // 📓 오답노트 미작성 보충(분)
    wrongNoteBacklog: r.wrongNoteBacklog || null, // 📓 { count, min, at } 안 푼 개수 누적 보충 (이 날 부과)
    wrongNoteAdjust: Number(r.wrongNoteBacklogAdjust?.n) || 0, // ✂ 선생님이 수동으로 줄인 누적 개수 (사유는 record.wrongNoteBacklogAdjust.reason)
    tests: r.tests, // 테스트별 오답 수정 { daily: { status, total, done }, … }
    scores: r.scores, // 테스트 점수 원본 (날짜·파트·회차별 문항/정답)
    scoreSummary: Object.fromEntries( // 테스트별 환산 점수 요약 (📋 보고서에서 넘어온 시험은 뺀다 — 보고서·탑이 이미 그쪽으로 계산한다)
      activeScores(r).filter(({ entry }) => !entry.fromReport).map(({ cfg, entry }) => {
        const t = scoreTotals(entry, cfg);
        const base = { label: cfg.label, total: t.total, correct: t.correct, score: t.score, ...(cfg.scoreOnly ? { scoreOnly: true } : {}), ...(stageText(entry) ? { stageText: stageText(entry) } : {}) }; // scoreOnly: 점수/100 직접 입력 (문항 수 아님)
        if (cfg.groups) {
          return [cfg.k, {
            ...base,
            scope: entry.scope || '',
            groups: Object.fromEntries(cfg.groups.map((g) => {
              const gv = entry.groups[g.k];
              const gt = groupTotals(gv);
              return [g.k, {
                label: g.label,
                date: gv.date || null,
                total: gt.total,
                correct: gt.correct,
                score: gt.score,
                // 회차별 응시 날짜·점수
                rounds: Object.fromEntries(g.rounds.map((rd) => {
                  const pv = gv.rounds[rd];
                  return [rd, { total: pv.total, correct: Math.min(pv.correct, pv.total), date: pv.date || gv.date || null }];
                })),
              }];
            })),
          }];
        }
        return [cfg.k, {
          ...base,
          date: entry.date || null,
          scope: entry.scope || '', // 📝 시험 범위
          ...(cfg.difficulty ? { difficulty: entry.difficulty || null } : {}), // 최상·상·중·중하 (월말·정기고사는 최상 고정)
          ...(cfg.sourceDate ? { sourceDate: entry.sourceDate || null } : {}), // 오답 테스트: 실제 시험일
          ...(cfg.result ? { result: entry.result || null, nextScope: entry.nextScope || '' } : {}), // 통과/재시험 · 다음 시험 범위
          parts: Object.fromEntries(cfg.parts.map((pt) => {
            const pv = entry.parts[pt.k];
            return [pt.k, { label: pt.label, total: pv.total, correct: Math.min(pv.correct, pv.total), date: pv.date || entry.date || null }];
          })),
        }];
      }),
    ),
    focus: r.focus,
    accuracyPct: accuracyPct(r),
    blankTest: r.blankTest,
    positive: positiveCount(r),
    negative: negativeCount(r),
    lessonUnit: r.lessonUnit || '', lessonPages: r.lessonPages || '', // 📖 오늘 수업한 단원·페이지 (교재·학년·학기는 record.lessonBook / hwBook)
    understanding: r.understanding || null, // 마무리 이해도 (high|mid|low) — 몰입관 웹앱 학습 평가 연동
    neutral: neutralCount(r), // 물 마시기·화장실 합계
    studySec: Math.round(studyMs(r) / 1000), // 집중 학습 시간(초) — 선생님이 분 단위로 입력
    solveTimer: (() => { const x = solveStats(r); return x.totalMs ? { count: x.count, totalSec: Math.round(x.totalMs / 1000), avgSec: Math.round(x.avgMs / 1000), maxSec: 0, maxNo: 0, laps: [] } : null; })(), // ⏱ 문제 풀이 총 시간 · 문제당 평균(총 ÷ 푼 문항)
    studyEndedAt: r.study.endedAt,
    counts: r.counts, // 항목별 횟수 (question, phone, water, toilet …)
    events: r.events || [], // ⏱ 카운터 누른 시각 [{ k, at:'HH:MM' }]
    stamps: r.stamps || {}, // ⏱ 항목별 체크 시각 { 'attendance.status': '17:31', … }
  };
}

// 로그인 — 몰입관 웹앱과 '같은' 선생님 계정(이름 + 비밀번호)을 쓴다.
// 비밀번호는 몰입관 서버가 확인하고 Firebase 로그인 토큰을 준다 (store.signIn).
function Login({ store }) {
  const [teachers, setTeachers] = useState([]);
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!store.listTeachers) return undefined;
    store.listTeachers()
      .then((list) => { if (!alive) return; setTeachers(list); setName((n) => n || list[0]?.name || ''); })
      .catch(() => { if (alive) setErr('선생님 목록을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'); });
    return () => { alive = false; };
  }, [store]);

  return (
    <div className="login">
      <form className="login-card" onSubmit={async (e) => {
        e.preventDefault(); setErr(''); setBusy(true);
        try { await store.signIn(name, pw); } catch (x) { setErr(x?.message || '비밀번호가 맞지 않습니다. 몰입관 웹앱의 선생님 비밀번호를 입력하세요.'); }
        finally { setBusy(false); }
      }}>
        <div className="brand"><span className="brand-mark" aria-hidden="true" /> 몰입관 수업체크</div>
        <label htmlFor="tn">선생님</label>
        {teachers.length > 0 ? (
          <select id="tn" className="inp" value={name} onChange={(e) => setName(e.target.value)}>
            {teachers.map((t) => <option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
        ) : (
          <input id="tn" className="inp" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" autoComplete="username" />
        )}
        <label htmlFor="pw">비밀번호</label>
        <input id="pw" className="inp" type="password" inputMode="numeric" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
        {err && <p className="err">{err}</p>}
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? '확인 중…' : '로그인'}</button>
      </form>
    </div>
  );
}

function MakeupBadge({ min, compact }) {
  if (!min) return null;
  const confirmed = isMakeupConfirmed(min);
  if (!confirmed && compact) return <span className="makeup-small">누적 보충 {fmtMin(min)}</span>;
  if (!confirmed) return <Pill tone="warn">누적 보충 {fmtMin(min)}</Pill>;
  return <span className="makeup-fixed">보충 확정 · {fmtMin(min)}</span>;
}

function StudentCard({ student, r, phase, onOpen, update, makeupMin, cum, ctx, store, date }) {
  const flags = flagsOf(r);
  const done = phaseDone(phase, r);
  const absent = r.attendance.status === 'absent';
  const bad = flags.filter((f) => f.tone === 'bad');
  return (
    <article className={`card ${absent && phase !== 'arrival' ? 'absent' : ''} ${done ? 'done' : ''}`}>
      <header className="card-head">
        <button type="button" className="card-name" onClick={onOpen} aria-label={`${student.name} 상세 기록 열기`}>
          <span className={`tick ${done ? 'on' : ''}`} aria-hidden="true" />
          {student.name}
        </button>
        <div className="card-flags">
          <MakeupBadge min={makeupMin} compact />
          {bad.slice(0, 2).map((f) => <Pill key={f.k} tone="bad">{f.label}</Pill>)}
          {flags.length > bad.slice(0, 2).length && <span className="more">+{flags.length - Math.min(bad.length, 2)}</span>}
        </div>
      </header>
      {r.todayPlan && todayPlanStatus(r, date).length > 0 && !absent && (() => {
        const tp = todayPlanStatus(r, date); const stale = tp.some((x) => x.stale && !x.done);
        return (
          <div className={`plan-banner ${stale ? 'stale' : ''}`} aria-label="오늘 예정">
            <b>📌 {stale ? '지난 예고 · 오늘 예정' : '오늘 예정'}</b>
            {tp.map((x) => <span key={x.k} className={x.done ? 'ok' : ''}>{x.done ? '✓' : '○'} {x.label}{x.scope ? `(${x.scope})` : ''}{x.stale ? ` (${x.date.slice(5).replace('-', '/')} 예고)` : ''}</span>)}
          </div>
        );
      })()}
      {!absent && upcomingPlan(r, date).length > 0 && (
        <div className="plan-banner soon" aria-label="다가올 예정">
          <b>🗓 예정</b>
          {upcomingPlan(r, date).map((g) => <span key={g.date}>{g.date.slice(5).replace('-', '/')} {g.text}</span>)}
        </div>
      )}
      <div className="card-body">
        {absent && phase !== 'arrival' ? (
          <p className="absent-note">결석 — 기록 없음</p>
        ) : phase === 'arrival' ? (
          <>
            <ArrivalFields r={r} update={update} ctx={{ ...ctx, student }} cum={cum} />
            {!absent && <HomeworkPanel store={store} student={student} date={date} r={r} update={update} compact />}
          </>
        )
          : phase === 'live' ? <LiveFields r={r} update={update} cum={cum} ctx={ctx} />
            : <WrapFields r={r} update={update} ctx={{ ...ctx, student }} />}
      </div>
    </article>
  );
}

// 🧪 수업 없는 날 — 시험 결과만 적는 카드 (출결 없이 scores 만). 저장된 기록은 testOnly: true
function TestOnlyCard({ student, r, update, ctx }) {
  const n = Object.keys(r.scores || {}).length;
  return (
    <article className={`card ${n ? 'done' : ''}`}>
      <header className="card-head">
        <span className="card-name"><span className={`tick ${n ? 'on' : ''}`} aria-hidden="true" />{student.name}</span>
        <div className="card-flags">{n > 0 ? <Pill tone="good">시험 {n}개 기록</Pill> : <span className="mute small">기록 없음</span>}</div>
      </header>
      <div className="card-body">
        <ScoreFields r={r} update={update} ctx={{ ...ctx, student }} />
      </div>
    </article>
  );
}

function Drawer({ student, r, update, onClose, onMessage, onClear, onMove, date, makeupMin, cum, ctx, store, cardSyncs }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  const flags = flagsOf(r);
  return (
    <div className="scrim" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={`${student.name} 상세`} onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <div className="eyebrow">{prettyDate(date)} · {student.grade}</div>
            <h2>{student.name}</h2>
            {(flags.length > 0 || makeupMin > 0) && (
              <div className="flags">
                <MakeupBadge min={makeupMin} />
                {flags.map((f) => <Pill key={f.k} tone={f.tone}>{f.label}</Pill>)}
              </div>
            )}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className="drawer-body">
          <section><h3>입실 체크 <StampLine r={r} phase="arrival" /></h3><ArrivalFields r={r} update={update} full ctx={ctx} cum={cum} />
            {r.attendance.status !== 'absent' && <HomeworkPanel store={store} student={student} date={date} r={r} update={update} passive={cardSyncs} />}</section>
          <section><h3>📓 오답노트 현황</h3><WrongNoteTable rows={cum?.wn || []} r={r} date={date} /></section>
          {r.attendance.status !== 'absent' && (
            <>
              <section><h3>수업 중 <StampLine r={r} phase="live" /></h3><LiveFields r={r} update={update} cum={cum} ctx={ctx} full /></section>
              <section><h3>마무리 <StampLine r={r} phase="wrap" /></h3><WrapFields r={r} update={update} full ctx={ctx} /></section>
            </>
          )}
        </div>
        <footer className="drawer-foot">
          <button type="button" className="btn-ghost" onClick={onClear} title="이 날짜의 이 학생 기록을 모두 지우고 체크하지 않은 상태로 되돌립니다. 되돌리기 가능">🧹 오늘 기록 비우기</button>
          {onMove && r?.attendance?.status && <button type="button" className="btn-ghost" onClick={onMove} title="이 학생의 오늘 기록만 다른 날짜로 옮깁니다">📅 날짜 옮기기</button>}
          <button type="button" className="btn-primary" onClick={onMessage}>학부모 안내문 보기</button>
        </footer>
      </aside>
    </div>
  );
}

// 학부모 안내 — 🖼️ 이미지 카드(카카오톡 공유용) + 글자 안내문
function MessageModal({ text, onClose, card }) {
  const ref = useRef(null);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState('card');
  const [img, setImg] = useState(null); // { blob, url, fileName }
  const [note, setNote] = useState('');
  // 🔗 정밀 보고서 링크 — 이 기록의 토큰(없으면 새로 만들어 기록에 남김)으로 사본을 저장한다. 다시 열면 같은 주소에 최신 내용이 덮인다.
  const [link, setLink] = useState('');
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let token = card.record.shareToken;
        if (!token) { token = makeShareToken(); card.setToken?.(token); }
        let preview = null;
        try { preview = await renderLinkPreview(card); } catch { /* 미리보기 그림 없이도 링크는 동작 */ }
        if (card.store?.saveShare) await card.store.saveShare(token, buildSharePayload(card), preview);
        if (alive) setLink(shareUrl(token));
      } catch (e) { if (alive) setNote('보고서 링크를 만들지 못했습니다: ' + (e?.message || '')); }
    })();
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let alive = true; let made = null;
    renderParentCard(card).then((r) => { made = r; if (alive) setImg(r); }).catch(() => { if (alive) setNote('이미지를 만들지 못했습니다. 글자 안내문을 사용해 주세요.'); });
    return () => { alive = false; if (made?.url) URL.revokeObjectURL(made.url); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch {
      ref.current?.select(); try { document.execCommand('copy'); setCopied(true); } catch { setCopied(false); }
    }
  };
  const linkLine = `[파란수학학원 몰입관] ${card.student.name} 학생 오늘 수업 안내입니다.\n아래 주소를 누르시면 정밀 보고서를 바로 보실 수 있습니다.\n${link || PARENT_PAGE_URL}`;
  // 🔗 링크 하나로 보내기 — 카카오톡이 이 주소의 미리보기(그림+제목)를 카드로 붙여 주고, 카드를 누르면 정밀 보고서가 열린다.
  const sendLink = async () => {
    if (!link) return;
    try {
      if (!isDesktop && navigator.share) { await navigator.share({ text: linkLine }); setNote('✅ 링크를 보냈습니다. 카카오톡 대화창에 미리보기 카드가 붙고, 누르면 정밀 보고서가 열립니다.'); return; }
    } catch (e) { if (e?.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(linkLine); setNote('✅ 링크 문구를 복사했습니다. 카카오톡 대화창에 붙여 넣으면 미리보기 카드가 함께 붙습니다.'); }
    catch { setNote(linkLine); }
  };
  const download = () => {
    if (!img) return;
    const a = document.createElement('a'); a.href = img.url; a.download = img.fileName; document.body.appendChild(a); a.click(); a.remove();
    setNote('이미지를 저장했습니다. 카카오톡에서 사진으로 보내 주세요.');
  };
  // 📋 이미지 복사 — PC 카카오톡은 공유 창에서 골라도 전송이 되지 않는다(윈도우 공유의 카카오톡 항목은 '복사'만 한다).
  //    그래서 PC에서는 이미지를 클립보드에 복사해 두고, 카카오톡 대화창에서 Ctrl+V 로 붙여 넣는 방식이 가장 확실하다.
  // 이미지와 링크를 '한 번에' 붙여 넣을 수는 없다(카카오톡은 붙여넣기 한 번에 이미지나 글 중 하나만 받는다).
  // 그래서 버튼 하나가 ① 이미지 → ② 링크 순서로 넘어가며 두 번에 나눠 복사해 준다.
  const [step, setStep] = useState(0); // 0: 이미지 복사 전 · 1: 이미지 복사됨(다음은 링크) · 2: 링크까지 복사됨
  const copyNext = async () => {
    if (step === 1) {
      try { await navigator.clipboard.writeText(linkLine); setStep(2); setNote('✅ ② 정밀 보고서 링크를 복사했습니다. 카카오톡 대화창에 한 번 더 Ctrl+V 를 누르면 끝입니다.'); }
      catch { setNote(linkLine); }
      return;
    }
    await copyImage(); // step 0 또는 2 → 이미지부터 다시
  };
  const copyImage = async () => {
    if (!img) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': img.blob })]);
      setStep(1);
      setNote('✅ ① 이미지를 복사했습니다. 카카오톡 대화창에서 Ctrl+V 로 붙여 넣고 보낸 뒤, 아래 「② 정밀 보고서 링크 복사」를 누르세요.');
    } catch (e) {
      download();
      setNote('이 브라우저는 이미지 복사를 지원하지 않아 파일로 저장했습니다. 카카오톡에서 사진으로 보내 주세요.');
    }
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(linkLine); setNote('✅ 안내 문구와 정밀 보고서 링크를 복사했습니다. 카카오톡에 붙여 넣으세요.'); }
    catch { setNote(linkLine); }
  };
  // PC(마우스 기기)인지 — 터치 기기(태블릿·휴대폰)에서는 공유 창이 카카오톡으로 바로 넘겨 준다
  const isDesktop = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: fine)').matches && !/Android|iPhone|iPad/i.test(navigator.userAgent);
  // 📤 공유 — 태블릿·휴대폰에서는 공유 창이 열려 카카오톡을 바로 고를 수 있다. 안 되는 기기는 저장으로 대신한다.
  const share = async () => {
    if (!img) return;
    try {
      const file = new File([img.blob], img.fileName, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        // 카카오톡은 이미지와 함께 넘긴 글을 빼고 받는 경우가 많다 → 링크 문구를 먼저 복사해 두어, 이미지를 보낸 뒤 바로 붙여 넣을 수 있게 한다
        try { await navigator.clipboard.writeText(linkLine); } catch { /* 복사 실패는 무시 */ }
        await navigator.share({ files: [file], title: `${card.student.name} 수업 안내`, text: linkLine });
        setNote('✅ 이미지를 보냈습니다. 정밀 보고서 링크는 복사해 두었으니, 같은 대화창에 길게 눌러 「붙여넣기」 하면 됩니다.');
        return;
      }
    } catch (e) { if (e?.name === 'AbortError') return; }
    download();
    try { await navigator.clipboard.writeText(linkLine); setNote('이 기기는 바로 공유가 안 되어 이미지를 저장했습니다. 안내 문구와 링크는 복사해 두었습니다.'); } catch { /* 복사 실패는 무시 */ }
  };
  return (
    <div className="scrim center" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="학부모 안내" onClick={(e) => e.stopPropagation()}>
        <h3>학부모 안내 — {card.student.name}</h3>
        <div className="msg-tabs">
          <button type="button" className={`seg-btn ${tab === 'card' ? 'on tone-ink' : ''}`} onClick={() => setTab('card')}>🖼️ 이미지 카드</button>
          <button type="button" className={`seg-btn ${tab === 'text' ? 'on tone-ink' : ''}`} onClick={() => setTab('text')}>📝 글자 안내문</button>
        </div>
        {tab === 'card' ? (
          <>
            <p className="mute small">카카오톡으로 보내기 좋은 한 장짜리 안내입니다. 보내기 전에 내용을 확인하세요.</p>
            <div className="msg-card">{img ? <img src={img.url} alt={`${card.student.name} 수업 안내 카드`} /> : <span className="mute">{note || '이미지 만드는 중…'}</span>}</div>
            {note && img && <p className="msg-note">{note}</p>}
            <div className="msg-link">
              <span className="mute small">정밀 보고서 링크</span>
              {link ? <a href={link} target="_blank" rel="noopener noreferrer">{link.replace('https://', '')}</a> : <span className="mute small">만드는 중…</span>}
            </div>
            <div className="msg-how">
              <b>🔗 링크로 보내기 (권장)</b> — 카카오톡에 링크를 보내면 <b>요약 그림이 붙은 카드</b>로 나타나고, 그 카드를 누르면 정밀 보고서가 열립니다. 메시지 하나로 끝납니다.
            </div>
            <div className="modal-foot">
              <button type="button" className="btn-ghost" onClick={onClose}>닫기</button>
              <button type="button" className="btn-primary" disabled={!link} onClick={sendLink}>{isDesktop ? '🔗 링크 복사 → 카톡에 붙여넣기' : '📤 카카오톡으로 링크 보내기'}</button>
            </div>
            <details className="msg-more">
              <summary>사진(이미지)으로도 보내기</summary>
              <p className="mute small">사진으로 보낸 이미지는 눌러도 보고서로 연결되지 않습니다. 사진을 꼭 함께 보내고 싶을 때만 쓰세요.</p>
              <div className="modal-foot">
                <button type="button" className="btn-ghost" disabled={!img} onClick={download}>이미지 저장</button>
                <button type="button" className="btn-ghost" disabled={!img} onClick={copyImage}>이미지 복사</button>
                {!isDesktop && <button type="button" className="btn-ghost" disabled={!img} onClick={share}>이미지 공유</button>}
              </div>
            </details>
          </>
        ) : (
          <>
            <p className="mute small">카카오톡·문자에 붙여 넣기 전에 내용을 확인하세요.</p>
            <textarea id="msg" ref={ref} className="ta msg" readOnly value={text} rows={14} />
            <div className="modal-foot">
              <button type="button" className="btn-ghost" onClick={onClose}>닫기</button>
              <button type="button" className="btn-primary" onClick={copy}>{copied ? '복사됨' : '복사하기'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [store, setStore] = useState(null);
  const [user, setUser] = useState(undefined);
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(null);
  // 👩‍🏫 선생님별 탭 — 반이 많아 탭이 잘리지 않도록, 선생님을 먼저 고르고 그 선생님의 반만 탭으로 보여 준다 ('전체'도 가능).
  //    처음엔 로그인한 선생님의 반을 보여 준다. 선생님이 더 늘어나도 칩이 하나 늘어날 뿐이다.
  const [teacherTab, setTeacherTab] = useState(() => { try { return localStorage.getItem('paran-check:teacherTab') || ''; } catch { return ''; } });
  const pickTeacherTab = (uid) => { setTeacherTab(uid); try { localStorage.setItem('paran-check:teacherTab', uid); } catch { /* 저장 못 해도 동작 */ } };
  const [date, setDate] = useState(todayStr());
  // 🎌 공휴일·휴원일 — 이 날은 체크 화면 대신 안내를 보여 준다 (보강 수업이면 '그래도 체크하기')
  const [closuresVer, setClosuresVer] = useState(0);
  const [forceOpenDate, setForceOpenDate] = useState('');
  const [forceClassOpen, setForceClassOpen] = useState(''); // `${classId}|${date}` — 이 화면에서만 반 수업일 아닌 날을 연 경우
  const [testOnlyOpen, setTestOnlyOpen] = useState(''); // 🧪 `${classId}|${date}` — 수업 없는 날, 시험 결과만 입력하는 화면을 연 경우 (2026-10-22)
  useEffect(() => {
    if (!store?.subscribeClosures) return undefined;
    return store.subscribeClosures((list) => { setClosures(list); setClosuresVer((n) => n + 1); });
  }, [store]);
  const holiday = useMemo(() => noClassInfo(date), [date, closuresVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const holidayBlocked = !!holiday && forceOpenDate !== date;
  const manual = useMemo(() => manualDay(date), [date, closuresVer]); // eslint-disable-line react-hooks/exhaustive-deps
  // 🎌 예외 지정 — 몰입관 웹앱과 같은 목록에 저장한다 (휴원 지정 / 공휴일·일요일에 수업 / 지정 해제)
  const setDayOverride = async (entry) => {
    if (!store?.setDayOverride) { // 데모 모드 — 이 화면에서만
      if (entry?.open) setForceOpenDate(date);
      return;
    }
    try { await store.setDayOverride(date, entry); }
    catch (e) { await notify(`저장하지 못했습니다: ${e?.message || e}`); }
  };
  const markOpen = async () => {
    const name = await askText({ title: `${prettyDate(date)} 을 수업하는 날로 지정`, message: '이름을 적어 주세요 (몰입관 웹앱에도 수업일로 반영됩니다)', value: '보강 수업' });
    if (name == null) return;
    setDayOverride({ name: name.trim() || '보강 수업', open: true });
  };
  const markClosed = async () => {
    const name = await askText({ title: `${prettyDate(date)} 을 휴원일로 지정`, message: '사유를 적어 주세요 (이 날은 체크를 기록하지 않고, 숙제 벌점·나무 시듦도 없습니다)', value: '학원 휴원' });
    if (name == null) return;
    flushAll();
    setDayOverride({ name: name.trim() || '학원 휴원' });
  };
  const [phase, setPhase] = useState('live');
  const [allStudents, setAllStudents] = useState([]);
  const [showRoster, setShowRoster] = useState(false);
  const [totals, setTotals] = useState({}); // 학생별 누적 집계 (보충 시간·오답 풀이 개수)
  const [makeups, setMakeups] = useState({}); // 학생별 이미 보충한 시간(분)
  const [makeupsWn, setMakeupsWn] = useState({}); // 📓 학생별 오답노트 누적 보충을 실시한 시간(분)
  const [records, setRecords] = useState({});
  const [openId, setOpenId] = useState(null);
  const [msgId, setMsgId] = useState(null);
  const [sync, setSync] = useState('idle');
  const [toast, setToast] = useState(null);
  // 📅 기록을 다른 날짜로 옮기기 — { sid: null(반 전체) | 학생 id, to: 'YYYY-MM-DD' }
  const [moveBox, setMoveBox] = useState(null);
  const [moving, setMoving] = useState(false);
  const doMove = async () => {
    if (!moveBox?.to || moveBox.to === date) return;
    const who = moveBox.sid ? `${latest.current.students.find((s) => s.id === moveBox.sid)?.name} 학생의` : '이 반 전체의';
    if (!(await askConfirm(`${who} ${prettyDate(date)} 기록을 ${prettyDate(moveBox.to)} 로 옮길까요?\n옮긴 날짜에 이미 기록이 있는 학생은 건너뜁니다.`, { title: '날짜 옮기기', okLabel: '옮기기' }))) return;
    setMoving(true);
    try {
      flushAll();
      await new Promise((r) => setTimeout(r, 400)); // 저장 대기열이 비도록
      const res = await store.moveChecks({ classId, from: date, to: moveBox.to, studentIds: moveBox.sid ? [moveBox.sid] : null, makeEmpty: () => { const r = emptyRecord(); return { record: r, flags: [], summary: summarize(withDefaults(r)) }; } });
      setMoveBox(null); setOpenId(null);
      setToast({ text: `${res.moved.length}명 기록을 ${prettyDate(moveBox.to)} 로 옮겼습니다${res.skipped.length ? ` · 이미 기록이 있어 건너뜀: ${res.skipped.join(', ')}` : ''}` });
      if (res.moved.length) setDate(moveBox.to);
    } catch (e) { await notify(`옮기지 못했습니다: ${e?.message || e}`); }
    setMoving(false);
  };
  const [classHw, setClassHw] = useState('');
  // 📖 반 전체 수업·숙제 — 한 번 적어 '전체 적용'하면 학생마다 같은 값이 들어간다 (학생별로 다시 고칠 수 있다)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulk, setBulk] = useState({ lessonBook: emptyBook(), lessonUnit: '', lessonPages: '', hwBook: emptyBook() });
  const [bulkPlan, setBulkPlan] = useState({ date: '', items: {} }); // 📌 반 전체 다음 수업 예고
  // '전체 적용'을 다시 눌러도 같은 항목을 고치도록, 반·날짜마다 항목 id 를 하나씩 정해 둔다 ('다음 항목'을 누르면 새 id)
  const bulkIds = useRef({ lesson: genId(), hw: genId() });
  useEffect(() => { bulkIds.current = { lesson: genId(), hw: genId() }; }, [classId, date]);

  const pending = useRef(new Map()); // studentId -> { ctx, record, timer }
  const recsRef = useRef({});
  const latest = useRef({});

  useEffect(() => { createStore().then(setStore); }, []);
  useEffect(() => (store ? store.onAuth(setUser) : undefined), [store]);

  // 반·학생 목록 (반 편성 화면에서 바꾸면 즉시 반영)
  useEffect(() => {
    if (!store || !user) return undefined;
    return store.subscribeRoster(({ classes: cs, students: ss }) => {
      setClasses(cs);
      setAllStudents(ss);
      setClassId((id) => (id && cs.some((c) => c.id === id) ? id : cs[0]?.id || null));
    });
  }, [store, user]);

  const students = useMemo(
    () => allStudents.filter((s) => s.classId === classId && s.active !== false),
    [allStudents, classId],
  );

  // 누적 보충 시간 (최근 8주) + 이미 보충한 시간
  useEffect(() => {
    if (!store || !classId) return undefined;
    const since = lookbackDate();
    const a = store.subscribeTotals({ classId, since, date }, setTotals);
    const b = store.subscribeMakeups((m, wn) => { setMakeups(m || {}); setMakeupsWn(wn || {}); });
    return () => { a && a(); b && b(); };
  }, [store, classId, date]);

  const makeupLeft = useCallback(
    (sid) => Math.max(0, (totals[sid]?.penaltyMin || 0) - (makeups[sid] || 0)),
    [totals, makeups],
  );
  const totalsOf = useCallback((sid) => totals[sid] || { penaltyMin: 0, solveDone: 0, solveTotal: 0, writeDone: 0, lessons: 0, wn: [], wnBacklog: 0, wnBacklogMin: 0 }, [totals]);
  // 📓 오답노트 누적 보충 중 아직 실시하지 않은 시간(분) — 최근 8주 오답노트 보충 합계 − 오답노트 보충 실시(wnClearedMin)
  const wnMakeupLeft = useCallback((sid) => Math.max(0, (totals[sid]?.wnBacklogMin || 0) + (Number(records[sid]?.wrongNoteBacklog?.min) || 0) - (makeupsWn[sid] || 0)), [totals, makeupsWn, records]);

  useEffect(() => {
    if (!store || !classId) return undefined;
    const unsub = store.subscribeChecks({ date, classId }, (map) => {
      // 아직 저장 대기 중인 로컬 수정은 덮어쓰지 않음
      const next = { ...map };
      pending.current.forEach((job, sid) => { if (job.ctx.classId === classId && job.ctx.date === date) next[sid] = job.record; });
      recsRef.current = next;
      recsKeyRef.current = `${date}|${classId}`; // 🔒 이 기록들이 어느 날짜·반 것인지 (setOne 의 교차 저장 방지)
      setRecords(next);
      setRecsDate(date); // 📌 이 기록들이 어느 날짜 것인지 — 날짜를 바꾼 직후 옛 날짜 기록에 새 날짜 보고서가 섞이지 않게 (2026-10-18)
    });
    return () => { unsub && unsub(); };
  }, [store, classId, date]);
  const [recsDate, setRecsDate] = useState(date);
  const recsKeyRef = useRef(`${date}|${classId}`);

  // 저장 대기열: 수정 시점의 반·날짜·학생·기록을 함께 담아 두므로
  // 저장 전에 반/날짜를 바꿔도 엉뚱한 반으로 저장되지 않습니다.
  latest.current = { records, students, date, classId, classes, totals };

  const flush = useCallback((sid) => {
    const job = pending.current.get(sid);
    pending.current.delete(sid);
    if (!job) return;
    const { ctx, record } = job;
    const r = withDefaults(record);
    setSync('saving');
    store.saveCheck({
      ...ctx, record, flags: flagsOf(r).map((f) => f.k), summary: summarize(r, { date: ctx.date }),
    }).then(() => { if (!pending.current.size) setSync('saved'); })
      .then(() => { // 📤 수업 내용·숙제·예고를 보고서 회차에도 바로 반영 (실패해도 체크 저장에는 영향 없음)
        if (!store.syncReportContent || !r.attendance?.status) return;
        const hasContent = (r.lessons || []).length || (r.homeworks || []).length || Object.keys(r.contentDeleted || {}).length || r.nextPlan?.at;
        if (!hasContent) return;
        store.syncReportContent(ctx.student.name, ctx.date, r).catch((e) => console.warn('보고서 반영 지연:', e?.message || e));
      })
      .catch(() => setSync('error'));
  }, [store]);

  const queueSave = useCallback((sid, record) => {
    const { students: ss, date: d, classId: cid, classes: cs } = latest.current;
    const student = ss.find((s) => s.id === sid);
    if (!student) return;
    const prev = pending.current.get(sid);
    if (prev) clearTimeout(prev.timer);
    const ctx = { date: d, classId: cid, className: cs.find((c) => c.id === cid)?.name, student };
    pending.current.set(sid, { ctx, record, timer: setTimeout(() => flush(sid), 350) });
    setSync('pending');
  }, [flush]);

  const setOne = (sid, record) => {
    // 🔒 날짜·반을 바꾼 직후 새 기록이 아직 오지 않았을 때는 저장하지 않는다 — 옛 날짜 기록(시험 점수·수업 내용)이 새 날짜 문서에 통째로 복사되는 것을 막는다 (2026-10-19: 10/15 일일테스트가 10/17 기록에 복사됨)
    const { date: d, classId: cid } = latest.current;
    if (recsKeyRef.current !== `${d}|${cid}`) { setToast({ text: '기록을 불러오는 중입니다 · 잠시 후 다시 눌러 주세요', at: Date.now() }); return; }
    // 📓 오답노트 안 푼 개수 누적 → 20개마다 보충 30분 (오늘 기록에 자동으로 붙이고, 내려가면 뗀다)
    record = applyBacklog(record, latest.current.totals?.[sid]?.wn || [], d);
    recsRef.current = { ...recsRef.current, [sid]: record };
    setRecords(recsRef.current);
    queueSave(sid, record);
  };

  const update = useCallback((sid, mutator, meta) => {
    const before = withDefaults(recsRef.current[sid]);
    const draft = clone(before);
    mutator(draft);
    // ⏱ 입실~마무리 주요 항목이 바뀌면 그 시각을 남긴다 (한 곳에서 처리 — 각 버튼마다 넣지 않아도 됨)
    const pick = (d, p) => p.split('.').reduce((o, k) => (o == null ? o : o[k]), d);
    const STAMP_FIELDS = ['attendance.status', 'homework.status', 'homework.process', 'wrongNote', 'focus', 'startSpeed', 'conceptNote', 'blankNote', 'blankTest', 'understanding'];
    draft.stamps = { ...(draft.stamps || {}) };
    STAMP_FIELDS.forEach((p) => {
      const nv = pick(draft, p);
      if (nv != null && nv !== pick(before, p)) draft.stamps[p] = nowHM();
    });
    if (meta?.undo) {
      const name = latest.current.students.find((s) => s.id === sid)?.name;
      setToast({ text: `${name} · ${meta.undo}`, sid, before, at: Date.now() });
    }
    setOne(sid, draft);
  }, [queueSave]); // eslint-disable-line react-hooks/exhaustive-deps

  // 🧹 한 학생의 오늘 기록을 '체크 없음'으로 되돌린다 (선생님·원장·최고관리자 모두 가능, 되돌리기 지원)
  const clearStudent = async (sid) => {
    const name = latest.current.students.find((s) => s.id === sid)?.name;
    if (!(await askConfirm(`${name} 학생의 ${prettyDate(date)} 기록을 모두 비울까요?\n체크하지 않은 상태로 돌아가며, 바로 아래 '되돌리기'로 복구할 수 있습니다.`, { title: '기록 비우기', okLabel: '비우기' }))) return;
    const before = withDefaults(recsRef.current[sid]);
    setOne(sid, emptyRecord());
    setToast({ text: `${name} · 오늘 기록을 비웠습니다`, sid, before, at: Date.now() });
  };
  // 🧹 정식 시행일 이전 연습 기록 전체 비우기 (원장·최고관리자)
  const [emptying, setEmptying] = useState(false);
  const emptyPractice = async () => {
    if (!store.emptyPracticeChecks) return;
    if (!(await askConfirm(`${prettyDate(LAUNCH_DATE)} 이전의 모든 연습 기록을 '체크 없음' 상태로 비울까요?\n모든 반·모든 학생에 적용되며 되돌릴 수 없습니다. 정식 시행 기록(${prettyDate(LAUNCH_DATE)}부터)은 그대로입니다.`, { title: '연습 기록 비우기', okLabel: '비우기' }))) return;
    setEmptying(true);
    try {
      const n = await store.emptyPracticeChecks(() => { const r = withDefaults(emptyRecord()); return { record: emptyRecord(), flags: [], summary: summarize(r) }; });
      setToast({ text: `연습 기록 ${n}건을 비웠습니다`, at: Date.now() });
    } catch (e) { setToast({ text: `비우기 실패: ${e?.message || e}`, at: Date.now() }); }
    finally { setEmptying(false); }
  };

  const undo = () => {
    if (toast?.multi) { toast.multi.forEach(({ sid, before }) => setOne(sid, before)); setToast(null); return; } // 🗑 반 전체 비우기 되돌리기
    if (!toast?.sid) return;
    setOne(toast.sid, toast.before);
    setToast(null);
  };
  // 🗑 이 반의 '이 날짜' 기록을 전부 비운다 — 날짜를 잘못 고른 채 체크했을 때 (2026-10-15 원장 요청). 토스트의 '되돌리기'로 전원 복구 가능
  const clearDay = async () => {
    const list = latest.current.students.filter((s) => recsRef.current[s.id]?.attendance?.status);
    if (!list.length) return;
    if (!(await askConfirm(`${prettyDate(date)} 이 반 학생 ${list.length}명의 기록을 모두 비울까요?
출결·숙제·수업 중·마무리가 전부 '체크 없음'으로 돌아갑니다. 바로 아래 '되돌리기'로 복구할 수 있습니다.
(기록을 지우지 않고 다른 날짜로 옮기려면 '📅 날짜 옮기기'를 쓰세요)`, { title: '이 날 기록 전체 비우기', okLabel: '전부 비우기' }))) return;
    const multi = list.map((s) => ({ sid: s.id, before: withDefaults(recsRef.current[s.id]) }));
    multi.forEach(({ sid }) => setOne(sid, emptyRecord()));
    setOpenId(null);
    setToast({ text: `${prettyDate(date)} 기록 ${multi.length}명분을 비웠습니다`, sid: multi[0].sid, multi, at: Date.now() });
  };

  // 반·날짜를 바꾸기 직전, 대기 중인 저장을 즉시 처리
  const flushAll = () => { [...pending.current.keys()].forEach((sid) => { clearTimeout(pending.current.get(sid).timer); flush(sid); }); };
  useEffect(() => { window.addEventListener('pagehide', flushAll); return () => window.removeEventListener('pagehide', flushAll); });

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const recs = useMemo(() => {
    const o = {};
    students.forEach((s) => { o[s.id] = withDefaults(records[s.id]); });
    return o;
  }, [students, records]);

  const progress = useMemo(() => {
    const p = {};
    PHASES.forEach((ph) => { p[ph.id] = students.filter((s) => phaseDone(ph.id, recs[s.id])).length; });
    return p;
  }, [students, recs]);

  // 🎫 지난 수업 마무리에서 '다음 숙제·오답노트 면제'를 체크했으면, 오늘 출결을 누른 학생의 입실 체크에 자동으로 면제를 켠다.
  //    (면제권은 지난 수업 때 이미 기록됐으므로 여기서는 표시만 한다 — 추가 차감 없음)
  // 🌱 첫 수업 자동 면제 — 지난 기록이 하나도 없는 학생(처음 등록)이 출석하면 숙제·오답노트를 자동으로 면제한다 (한 번만, 선생님이 끄면 다시 켜지 않음)
  useEffect(() => {
    if (!Object.keys(totals).length) return; // 누적이 아직 안 왔을 때는 판단하지 않는다 (잘못 켜지는 것 방지)
    students.forEach((s) => {
      const r = recs[s.id]; const att = r?.attendance?.status;
      if (!r || (att !== 'present' && att !== 'late') || r.firstDayDecided || r.testOnly) return;
      if ((totals[s.id]?.lessons || 0) > 0 || totals[s.id]?.carry) return;
      update(s.id, (d) => { d.firstDay = true; d.firstDayDecided = true; d.homework.exempt = true; d.homework.exemptGift = false; d.wrongNoteExempt = true; d.homework.status = null; d.homework.percent = null; d.homework.process = null; d.wrongNote = null; });
    });
  }, [totals, recs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    students.forEach((s) => {
      const carry = totals[s.id]?.carry; const r = recs[s.id];
      if (!carry || !r) return;
      const att = r.attendance?.status;
      if (att !== 'present' && att !== 'late') return;
      // 📌 지난 수업들의 '다음 수업 예고' — 살아 있는 항목(오늘·다가올·실시 못 한 지난 예고)을 오늘 기록에 실어 띠와 학부모 안내에 보여 준다 (항목별 날짜 — 2026-10-21)
      const plan = carry.plan && Object.keys(carry.plan.items || {}).length ? carry.plan : null;
      const needPlan = plan && (r.todayPlan?.sig || '') !== plan.sig;
      if (r.exemptCarryFrom === carry.from && !needPlan) return;
      update(s.id, (d) => {
        if (d.exemptCarryFrom !== carry.from) {
          d.exemptCarryFrom = carry.from;
          if (carry.homework && !d.homework.status) d.homework.exempt = true;
          if (carry.wrongNote && !d.wrongNote) d.wrongNoteExempt = true;
          // 🚫 지난 수업에서 내지 않은 숙제 — 오답노트는 면제와 같이, 논서술형은 '없음' 표시
          d.skipped = { wrongNote: !!carry.skipWrongNote, essay: !!carry.skipEssay };
          if (carry.skipWrongNote && !d.wrongNote) d.wrongNoteExempt = true;
        }
        if (needPlan) d.todayPlan = { from: plan.from, date, items: plan.items, sig: plan.sig };
      });
    });
  }, [totals, recs]); // eslint-disable-line react-hooks/exhaustive-deps
  // ⚠️ 훅은 반드시 아래 조기 return 보다 위에 둔다 (2026-10-01: return 뒤에 넣어 로그인 직후 화면이 죽었다)

  if (!store || user === undefined) return <div className="boot">불러오는 중…</div>;
  if (!user) return <Login store={store} />;

  const cls = classes.find((c) => c.id === classId);
  // 📅 이 반의 수업 요일이 아닌 날 — 체크 화면 대신 안내 (월수금 반은 화요일에 체크 내용이 없어야 한다, 2026-10-18 원장 요청)
  //    보강 등으로 그날 수업하면 '이 반 보강으로 열기' → 반 문서 extraDates 에 날짜가 남아 다음에도 열린다
  const DAY_KO = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금', sat: '토', sun: '일' };
  const classDayOff = !!cls?.days?.length && !holiday && !isClassDay(date, cls.days) && !(cls.extraDates || []).includes(date) && forceClassOpen !== `${classId}|${date}`;
  const recordedCount = students.filter((s) => recs[s.id]?.attendance?.status).length;
  const openClassDay = async (persist) => {
    if (!persist || !store?.updateClass || !cls) { setForceClassOpen(`${classId}|${date}`); return; }
    try { await store.updateClass(cls.id, { extraDates: [...new Set([...(cls.extraDates || []), date])] }); }
    catch (e) { await notify(`저장하지 못했습니다: ${e?.message || e}`); setForceClassOpen(`${classId}|${date}`); }
  };
  // 테스트 응시 날짜 입력에 쓰는 정보 — 오늘(수업 날짜)과 이 반의 수업 요일
  const scoreCtx = { lessonDate: date, classDays: cls?.days || [], store };

  const openSt = students.find((s) => s.id === openId);
  const msgSt = students.find((s) => s.id === msgId);

  const markAllPresent = () => students.forEach((s) => {
    if (!recs[s.id].attendance.status) update(s.id, (d) => { d.attendance.status = 'present'; });
  });
  const applyClassHw = () => {
    const has = (b) => !!(b.textbook || b.grade || b.semester);
    const any = classHw.trim() || has(bulk.lessonBook) || has(bulk.hwBook) || bulk.lessonUnit.trim() || bulk.lessonPages.trim() || planItems(bulkPlan).length;
    if (!any) return;
    // 반 전체용 항목 하나(수업 1 · 숙제 1)를 학생마다 넣는다. 다시 누르면 같은 항목을 고친다 (학생이 따로 적은 항목은 그대로).
    //   숙제 면제한 학생의 숙제는 건드리지 않는다.
    const now = Date.now();
    const upsert = (cur, id, fields) => {
      const list = Array.isArray(cur) ? cur : [];
      return list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? { ...x, ...fields, at: now } : x)) : [...list, { id, ...fields, at: now }];
    };
    const lessonOn = has(bulk.lessonBook) || bulk.lessonUnit.trim() || bulk.lessonPages.trim();
    const hwOn = has(bulk.hwBook) || classHw.trim();
    const planOn = planItems(bulkPlan).length > 0;
    students.forEach((s) => update(s.id, (d) => {
      if (lessonOn) d.lessons = upsert(d.lessons, bulkIds.current.lesson, { ...emptyBook(), ...bulk.lessonBook, unit: bulk.lessonUnit.trim(), pages: bulk.lessonPages.trim() });
      if (hwOn && !d.nextHomeworkExempt) d.homeworks = upsert(d.homeworks, bulkIds.current.hw, { ...emptyBook(), ...bulk.hwBook, text: classHw.trim() });
      if (planOn) d.nextPlan = { date: bulkPlan.date || nextClassDate(date, cls?.days), items: { ...(d.nextPlan?.items || {}), ...bulkPlan.items }, at: now };
    }));
    setToast({ text: `수업 내용·숙제를 ${students.length}명에게 적용했습니다` });
  };

  const syncLabel = {
    idle: store.mode === 'demo' ? '이 기기에 저장' : '동기화됨',
    pending: '저장 대기…',
    saving: '저장 중…',
    saved: store.mode === 'demo' ? '이 기기에 저장됨' : '저장됨',
    error: '저장 실패 · 네트워크 확인',
  }[sync];

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>몰입관 수업체크</span>
            <small>{ACADEMY_NAME}</small>
          </div>
          <div className="top-meta">
            <label className="date">
              <span className="sr">수업 날짜</span>
              <input id="date" type="date" value={date}
                onChange={(e) => { if (e.target.value) { flushAll(); setDate(e.target.value); } }} />
              <span className="date-pretty">{prettyDate(date)}</span>
            </label>
            {!holiday && students.some((s) => recs[s.id]?.attendance?.status) && (
              <button type="button" className="btn-top" title="이 반의 오늘 기록을 다른 날짜로 옮깁니다 (날짜를 잘못 고른 채 체크했을 때)" onClick={() => setMoveBox({ sid: null, to: '' })}>📅 날짜 옮기기</button>
            )}
            {!holiday && students.some((s) => recs[s.id]?.attendance?.status) && (
              <button type="button" className="btn-top" title="이 반의 오늘 기록을 전부 '체크 없음'으로 되돌립니다 (되돌리기 가능)" onClick={clearDay}>🗑 이 날 전체 비우기</button>
            )}
            {!holiday && (manual?.open
              ? <button type="button" className="btn-top" title="공휴일·일요일이지만 수업하는 날로 지정돼 있습니다. 누르면 지정을 해제합니다."
                  onClick={async () => { if (await askConfirm(`'${manual.name || '보강 수업'}' 지정을 해제할까요? 이 날은 다시 휴일로 처리됩니다.`)) setDayOverride(null); }}>✓ {manual.name || '보강 수업'}</button>
              : <button type="button" className="btn-top" title="이 날짜를 학원 휴원일로 지정합니다" onClick={markClosed}>🎌 휴원 지정</button>)}
            <span className={`sync sync-${sync}`}><i aria-hidden="true" />{syncLabel}</span>
            <button type="button" className="btn-top" onClick={() => setShowRoster(true)}>반 편성</button>
            <InstallButton />
            {user?.name && <span className="who">{user.name}{user.role === 'director' ? ' · 원장' : ''}</span>}
          </div>
        </div>
        {moveBox && (
          <div className="move-box" role="dialog" aria-label="기록 날짜 옮기기">
            <b>📅 {moveBox.sid ? `${students.find((s) => s.id === moveBox.sid)?.name} 학생의` : '이 반 전체의'} {prettyDate(date)} 기록을 옮길 날짜</b>
            <input type="date" className="inp" value={moveBox.to} onChange={(e) => setMoveBox({ ...moveBox, to: e.target.value })} aria-label="옮길 날짜" />
            <button type="button" className="btn-primary" disabled={moving || !moveBox.to || moveBox.to === date} onClick={doMove}>{moving ? '옮기는 중…' : '옮기기'}</button>
            <button type="button" className="btn-ghost" disabled={moving} onClick={() => setMoveBox(null)}>취소</button>
            <small className="mute">옮긴 날짜에 이미 기록이 있는 학생은 건너뜁니다. 옮긴 뒤 화면도 그 날짜로 바뀝니다.</small>
          </div>
        )}
        {(() => {
          const teachers = []; // [{ uid, name }] — 반 순서대로 처음 나오는 선생님 순
          classes.forEach((c) => { const uid = c.teacherUid || '_none'; if (!teachers.some((t) => t.uid === uid)) teachers.push({ uid, name: c.teacherName || '담당 미지정' }); });
          const mine = user?.uid && teachers.some((t) => t.uid === user.uid) ? user.uid : '';
          const cur = teachers.length > 1 ? (teacherTab && (teacherTab === 'all' || teachers.some((t) => t.uid === teacherTab)) ? teacherTab : (mine || 'all')) : 'all';
          const shown = cur === 'all' ? classes : classes.filter((c) => (c.teacherUid || '_none') === cur);
          return (
            <>
              {teachers.length > 1 && (
                <div className="teacher-tabs" role="tablist" aria-label="선생님 선택">
                  {teachers.map((t) => (
                    <button key={t.uid} type="button" role="tab" aria-selected={cur === t.uid} className={`ttab ${cur === t.uid ? 'on' : ''}`} onClick={() => { pickTeacherTab(t.uid); const first = classes.find((c) => (c.teacherUid || '_none') === t.uid); if (first && !classes.some((c) => c.id === classId && (c.teacherUid || '_none') === t.uid)) { flushAll(); setClassId(first.id); setOpenId(null); } }}>
                      {t.name}{t.uid === user?.uid ? ' (나)' : ''} <small>{classes.filter((c) => (c.teacherUid || '_none') === t.uid).length}</small>
                    </button>
                  ))}
                  <button type="button" role="tab" aria-selected={cur === 'all'} className={`ttab ${cur === 'all' ? 'on' : ''}`} onClick={() => pickTeacherTab('all')}>전체 <small>{classes.length}</small></button>
                </div>
              )}
              <nav className="classes" aria-label="반 선택">
                {!classes.length && <span className="no-class">아직 반이 없습니다 — 오른쪽 위 <b>반 편성</b>에서 첫 반을 만드세요.</span>}
                {shown.map((c) => (
                  <button key={c.id} type="button" className={`cls ${c.id === classId ? 'on' : ''}`} onClick={() => { flushAll(); setClassId(c.id); setOpenId(null); }}>
                    <b>{cur === 'all' ? classLabel(c) : String(c.name || '').trim()}</b><span>{[c.grade, c.schedule].filter(Boolean).join(' · ')}</span>
                  </button>
                ))}
                {classes.length > 0 && !shown.some((c) => c.id === classId) && classId && (
                  <span className="no-class">지금 보는 반은 다른 선생님 탭에 있습니다 — 위에서 선생님을 고르세요.</span>
                )}
              </nav>
            </>
          );
        })()}
      </header>
      {date < LAUNCH_DATE && (
        <div className="practice-banner" role="status">
          🧪 <b>연습 기간</b> — 정식 시행은 {prettyDate(LAUNCH_DATE)}부터입니다. 그 전 기록은 누적 보충·몰입의 탑·학생/학부모 화면에 <b>반영되지 않습니다</b>.
          {(user?.role === 'director' || user?.role === 'superadmin') && store.emptyPracticeChecks && (
            <button type="button" className="btn-ghost sm-inline" onClick={emptyPractice} disabled={emptying} style={{ marginLeft: 10, minHeight: 28, fontSize: 12.5 }}>
              {emptying ? '비우는 중…' : '🧹 연습 기록 모두 비우기'}
            </button>
          )}
        </div>
      )}

      {store.mode === 'demo' && (
        <div className="demo-banner">
          <b>데모 모드</b> 학생·기록은 예시이며 이 브라우저에만 저장됩니다.
          {store.reset && <button type="button" className="link" onClick={() => store.reset()}>예시 초기화</button>}
        </div>
      )}

      <nav className="phases" aria-label="수업 단계">
        {PHASES.map((ph) => (
          <button key={ph.id} type="button" className={`ph ${phase === ph.id ? 'on' : ''}`} onClick={() => setPhase(ph.id)} aria-current={phase === ph.id ? 'step' : undefined}>
            <span className="ph-label">{ph.label}</span>
            {ph.id !== 'report'
              ? <span className="ph-prog num">{progress[ph.id]}/{students.length}</span>
              : <span className="ph-prog">{ph.hint}</span>}
            {ph.id !== 'report' && (
              <span className="ph-bar" aria-hidden="true"><span style={{ width: `${students.length ? (progress[ph.id] / students.length) * 100 : 0}%` }} /></span>
            )}
          </button>
        ))}
      </nav>

      <main className="main">
        {phase !== 'report' && (
          <div className="toolbar">
            <p className="hint">
              {phase === 'arrival' && '출결 → 숙제 → 오답노트 순서로 탭하세요. 이름을 누르면 전체 기록이 열립니다.'}
              {phase === 'live' && '행동이 보이는 순간 탭 한 번 = 1회. 오답 수정·오답노트 풀이는 진행되는 대로 눌러 두세요.'}
              {phase === 'wrap' && '백지 테스트 결과와 이해도를 남기면 학부모 안내문이 완성됩니다.'}
            </p>
            {phase === 'arrival' && <button type="button" className="btn-ghost" onClick={markAllPresent}>미체크 학생 모두 출석</button>}
            {phase === 'wrap' && (
              !bulkOpen ? (
                <button type="button" className="btn-ghost" onClick={() => setBulkOpen(true)}>📖 반 전체 수업·숙제 입력</button>
              ) : (
                <div className="class-bulk">
                  <div className="class-bulk-row">
                    <b>오늘 수업</b>
                    <BookFields label="반 전체 오늘 수업" value={bulk.lessonBook} onChange={(p) => setBulk((x) => ({ ...x, lessonBook: { ...x.lessonBook, ...p } }))} />
                    <input className="inp" value={bulk.lessonUnit} onChange={(e) => setBulk((x) => ({ ...x, lessonUnit: e.target.value }))} placeholder="단원 (예: 3단원 일차방정식)" aria-label="반 전체 단원" />
                    <input className="inp" value={bulk.lessonPages} onChange={(e) => setBulk((x) => ({ ...x, lessonPages: e.target.value }))} placeholder="페이지 (예: p.52~60)" aria-label="반 전체 페이지" />
                  </div>
                  <div className="class-bulk-row">
                    <b>숙제</b>
                    <BookFields label="반 전체 숙제" value={bulk.hwBook} onChange={(p) => setBulk((x) => ({ ...x, hwBook: { ...x.hwBook, ...p } }))} />
                    <input id="classHw" className="inp" value={classHw} onChange={(e) => setClassHw(e.target.value)} placeholder="범위 (예: p.84~89, B단계)" aria-label="반 전체 숙제 범위" />
                  </div>
                  <div className="class-bulk-row">
                    <b>다음 수업</b>
                    <PlanFields value={bulkPlan} onChange={setBulkPlan} defaultDate={nextClassDate(date, cls?.days)} label="반 전체" />
                  </div>
                  <div className="class-bulk-row">
                    <button type="button" className="btn-ghost" onClick={applyClassHw}>전체 적용</button>
                    <button type="button" className="btn-ghost" onClick={() => { bulkIds.current = { lesson: genId(), hw: genId() }; setBulk({ lessonBook: emptyBook(), lessonUnit: '', lessonPages: '', hwBook: emptyBook() }); setClassHw(''); }}>+ 다음 항목</button>
                    <button type="button" className="btn-ghost" onClick={() => setBulkOpen(false)}>접기</button>
                    <small className="mute">'전체 적용'을 다시 누르면 방금 넣은 항목이 고쳐집니다. 교재가 하나 더 있으면 '+ 다음 항목'을 누르고 적으세요.</small>
                  </div>
                </div>
              )
            )}
          </div>
        )}

        {testOnlyOpen === `${classId}|${date}` && (holidayBlocked || classDayOff) ? (
          <div className="grid">
            <div className="test-only-head">
              <b>🧪 {prettyDate(date)} · 시험 결과만 입력</b>
              <span className="mute small">수업이 없는 날입니다. 출결·숙제·보충은 기록하지 않고 시험 점수만 저장합니다. 몰입관 보고서·학부모 페이지에는 시험 기록으로 들어갑니다.</span>
              <button type="button" className="btn-ghost sm" onClick={() => setTestOnlyOpen('')}>닫기</button>
            </div>
            {students.map((s) => (
              <TestOnlyCard key={s.id} student={s} r={recs[s.id]} ctx={scoreCtx} update={(fn, meta) => update(s.id, (d) => { d.testOnly = true; fn(d); }, meta)} />
            ))}
          </div>
        ) : holidayBlocked ? (
          <div className="holiday-block">
            <div className="holiday-emoji">🎌</div>
            <b>{prettyDate(date)} · {holiday.name}</b>
            <p>{holiday.kind === 'holiday' ? '공휴일' : holiday.kind === 'sunday' ? '일요일' : '학원 휴원일'}이라 수업이 없는 날입니다. 체크를 기록하지 않습니다.</p>
            <p className="mute small">숙제 마감 벌점과 나무 시듦도 이 날은 적용되지 않습니다.</p>
            {holiday.kind === 'closure'
              ? <button type="button" className="btn-ghost" onClick={async () => { if (await askConfirm('휴원 지정을 해제하고 수업하는 날로 되돌릴까요?')) setDayOverride(null); }}>휴원 지정 해제 (수업하는 날로)</button>
              : <button type="button" className="btn-ghost" onClick={markOpen}>수업하는 날로 지정 (보강)</button>}
            <button type="button" className="btn-ghost" onClick={() => setTestOnlyOpen(`${classId}|${date}`)}>🧪 시험 결과만 입력 (수업 없이 시험 본 학생)</button>
            <p className="mute small">지정하면 몰입관 웹앱에도 똑같이 반영됩니다.</p>
          </div>
        ) : classDayOff ? (
          <div className="holiday-block">
            <div className="holiday-emoji">📅</div>
            <b>{prettyDate(date)} · {cls.name}</b>
            <p>이 반은 <b>{cls.days.map((d) => DAY_KO[d] || d).join('·')}</b> 수업입니다. {prettyDate(date)}은 이 반의 수업 날이 아니라 체크 내용을 두지 않습니다.</p>
            {recordedCount > 0 && <p className="mute small">⚠️ 이 날짜에 이미 기록 {recordedCount}명분이 있습니다. 날짜를 잘못 고른 것이면 열어서 '📅 날짜 옮기기' 또는 '🗑 이 날 전체 비우기'를 쓰세요.</p>}
            <div className="quick" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn-ghost" onClick={() => openClassDay(true)}>보강 수업 — 이 반 {prettyDate(date)} 열기</button>
              <button type="button" className="btn-ghost" onClick={() => setTestOnlyOpen(`${classId}|${date}`)}>🧪 시험 결과만 입력</button>
              {recordedCount > 0 && <button type="button" className="btn-ghost" onClick={() => openClassDay(false)}>기록 보기 (옮기기·비우기)</button>}
            </div>
            <p className="mute small">'시험 결과만 입력'은 수업 없이 시험만 본 학생의 점수를 적는 화면입니다. 출결·숙제·보충은 기록되지 않습니다.</p>
            <p className="mute small">'보강 수업'으로 열면 이 반의 그 날짜만 수업일로 기억합니다. 다른 반·다른 날짜에는 영향이 없습니다.</p>
          </div>
        ) : phase === 'report' ? (
          <Report students={students} records={recs} onOpen={setOpenId} onMessage={setMsgId}
            makeupLeft={makeupLeft} totalsOf={totalsOf} wnMakeupLeft={wnMakeupLeft} date={date} onClearMakeup={(sid, min, type, reason, tag) => store.clearMakeup(sid, min, type, reason, tag)} />
        ) : (
          <div className="grid">
            {students.map((s) => (
              <StudentCard key={s.id} student={s} r={recs[s.id]} phase={phase} makeupMin={makeupLeft(s.id)} cum={totalsOf(s.id)} ctx={scoreCtx}
                store={store} date={date} onOpen={() => setOpenId(s.id)} update={(fn, meta) => update(s.id, fn, meta)} />
            ))}
            {students.map((s) => (
              <ReportSync key={`rs-${s.id}`} store={store} student={s} date={date} recDate={recsDate} r={recs[s.id]} update={(fn) => update(s.id, fn)} />
            ))}
            {!students.length && (
              <p className="empty">
                이 반에 등록된 학생이 없습니다.{' '}
                <button type="button" className="link" onClick={() => setShowRoster(true)}>반 편성에서 학생 추가</button>
              </p>
            )}
          </div>
        )}
      </main>

      {showRoster && (
        <Roster store={store} classes={classes} students={allStudents} activeClassId={classId} user={user}
          onSelectClass={(id) => { flushAll(); setClassId(id); }} onClose={() => setShowRoster(false)} />
      )}
      {openSt && (
        <Drawer store={store} cardSyncs={phase === 'arrival'} student={openSt} r={recs[openSt.id]} date={date} makeupMin={makeupLeft(openSt.id)} cum={totalsOf(openSt.id)} ctx={{ ...scoreCtx, student: openSt }}
          update={(fn, meta) => update(openSt.id, fn, meta)} onClear={() => clearStudent(openSt.id)} onMove={() => setMoveBox({ sid: openSt.id, to: '' })}
          onClose={() => setOpenId(null)} onMessage={() => setMsgId(openSt.id)} />
      )}
      {msgSt && (
        <MessageModal onClose={() => setMsgId(null)}
          card={{ student: msgSt, record: recs[msgSt.id], date, cls, makeupLeft: makeupLeft(msgSt.id), cum: totalsOf(msgSt.id), teacherName: user?.name || '', store,
            setToken: (t) => update(msgSt.id, (d) => { d.shareToken = t; }) }}
          text={parentMessage({ student: msgSt, record: recs[msgSt.id], date, className: cls?.name })} />
      )}
      <DialogHost />
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.sid && <button type="button" onClick={undo}>되돌리기</button>}
        </div>
      )}
    </div>
  );
}
