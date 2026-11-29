// ─────────────────────────────────────────────────────────────
// 🧾 수업체크 기록 카드 (학생·학부모 화면 — 읽기 전용)
//   강사용 수업체크 앱(https://paran-check.vercel.app)이 남긴 기록을 보여준다.
//   · 몰입관 웹앱은 이 기록을 절대 쓰지 않는다 (읽기만).
//   · 기록이 아직 없으면 아무것도 그리지 않아, 기능을 켜기 전에는 화면이 그대로다.
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { loadLessonChecksFor, loadMakeupStatus, LESSON_CHECK_LAUNCH, WN_BACKLOG_START, WN_BACKLOG_LIMIT, WN_BACKLOG_PENALTY } from './firebase';
import { lcLists, lessonItemText, homeworkItemText } from './lessonContentSync';

const GUIDE_URL = '/blog/lesson-check-guide';
// 교재 · 학년 · 학기 표시 — '쎈 중1 2학기'
const lcLessonText = (rec) => lcLists(rec).lessons.map(lessonItemText).join(' / ');
const lcHomeworkText = (rec) => lcLists(rec).homeworks.map(homeworkItemText).join(' / ');
const LAUNCH_LABEL = `${Number(LESSON_CHECK_LAUNCH.slice(5, 7))}월 ${Number(LESSON_CHECK_LAUNCH.slice(8, 10))}일`;

const C = { navy: '#13284b', gold: '#c6a969', line: '#d9dfea', mute: '#6b7590', good: '#2b8765', warn: '#b97d12', bad: '#c0443c' };
const ATT = { present: ['출석', C.good], late: ['지각', C.warn], absent: ['결석', C.bad], early: ['조퇴', C.warn] };
const HW = { done: ['완료', C.good], mostly: ['80% 완료', C.warn], partial: ['일부 완료', C.warn], undone: ['미완료', C.bad], missing: ['미지참', C.bad] };
// 📘 숙제 칩 — '완료' · '70% 완료 (30% 안 함)' · '미완료' · '미지참' (2026-10-21: 해 온 비율로 표시, 60% 이하는 주황)
const hwChip = (s) => {
  if (!s.homework) return <Chip pair={null} />;
  const base = HW[s.homework];
  if (!base) return <Chip pair={[s.homework, C.mute]} />;
  const p = Number(s.homeworkPercent);
  if ((s.homework === 'partial' || s.homework === 'mostly') && p > 0 && p < 100) return <Chip pair={[`${p}% 완료`, p >= 70 ? C.warn : '#d9731f']} extra={` (${100 - p}% 안 함)`} />;
  if (s.homework === 'mostly') return <Chip pair={['80% 완료', C.warn]} extra=" (20% 안 함)" />;
  if (s.homework === 'partial') return <Chip pair={['50% 완료', '#d9731f']} extra=" (50% 안 함)" />;
  return <Chip pair={base} />;
};
const PROC = { enough: ['충분', C.good], weak: ['약간 미흡', C.warn], poor: ['많이 미흡', C.bad] };
const BLANK = { pass: ['통과', C.good], partial: ['부분통과', C.warn], retry: ['재시험', C.bad] };
const WN = { good: ['정리완료', C.good], partial: ['일부 미완료', C.warn], weak: ['미흡', C.warn], none: ['미작성', C.bad] };
const DU = { done: ['완료', C.good], partial: ['일부', C.warn], undone: ['미완료', C.bad] };
const ESSAY = { enough: ['풀이 충분', C.good], weak: ['약간 미흡', C.warn], partial: ['일부 미흡', C.warn], poor: ['완전 미흡', C.bad] };
const TESTS = { retest: '오답 테스트', daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', cumulative: '누적체킹테스트', mock: '일요모의고사', exam: '정기고사', achievement: '성취도평가', etc: '기타' };

const Chip = ({ pair, extra }) => pair ? (
  <span style={{ color: pair[1], border: `1px solid ${pair[1]}`, borderRadius: 999, padding: '1px 8px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
    {pair[0]}{extra}
  </span>
) : <span style={{ color: C.mute }}>—</span>;

// 📓 오답노트 날짜별 현황 — 오늘(최근)부터 거꾸로: 작성 / 풀어야 할 / 푼 / 안 푼 / 밀림 누적 / 보충 (2026-10-19 시행)
function WrongNoteTable({ wn }) {
  const [open, setOpen] = useState(false);
  const n = wn.backlog || 0;
  const color = n >= WN_BACKLOG_LIMIT ? C.bad : n >= 15 ? C.warn : C.good;
  const rows = open ? wn.rows : wn.rows.slice(0, 5);
  const th = { textAlign: 'right', padding: '4px 6px', color: C.mute, fontWeight: 600, whiteSpace: 'nowrap' };
  const td = { textAlign: 'right', padding: '4px 6px', whiteSpace: 'nowrap' };
  return (
    <div style={{ marginBottom: 12, border: `1px solid ${C.line}`, borderRadius: 10, padding: '10px 12px', background: '#fbfcfe' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ color, fontSize: 13.5 }}>📓 지금 밀려 있는 오답노트 {n}개</b>
        <span style={{ color: C.mute, fontSize: 11.5 }}>{WN_BACKLOG_LIMIT}개가 되면 보충 {WN_BACKLOG_PENALTY}분 · {WN_BACKLOG_START.slice(5).replace('-', '/')}부터{wn.backlogMin ? ` · 오답노트 보충 ${wn.backlogMin}분 중 ${Math.min(wn.cleared || 0, wn.backlogMin)}분 실시` : ''}</span>
      </div>
      <div style={{ overflowX: 'auto', marginTop: 6 }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
          <thead><tr><th style={{ ...th, textAlign: 'left' }}>날짜</th><th style={{ ...th, textAlign: 'left' }}>작성</th><th style={th}>풀어야 할</th><th style={th}>푼</th><th style={th}>안 푼</th><th style={th}>밀림 누적</th><th style={th}>보충</th></tr></thead>
          <tbody>
            {rows.map(x => {
              const left = x.solveTotal - x.solveDone;
              return (
                <tr key={x.date} style={{ borderTop: `1px solid ${C.line}` }}>
                  <td style={{ ...td, textAlign: 'left' }}>{x.date.slice(5).replace('-', '/')}</td>
                  <td style={{ ...td, textAlign: 'left' }}>{x.absent ? '결석' : x.wrongNote ? WN[x.wrongNote]?.[0] : '—'}{x.writeTotal ? <span style={{ color: C.mute }}> {Math.min(x.writeDone, x.writeTotal)}/{x.writeTotal}</span> : null}</td>
                  <td style={td}>{x.solveTotal || '—'}</td>
                  <td style={td}>{x.solveDone || '—'}</td>
                  <td style={{ ...td, color: left > 0 ? C.warn : left < 0 ? C.good : C.mute }}>{left > 0 ? left : left < 0 ? `밀린 것 ${-left}개 더 풂` : '0'}{x.adjust ? <span style={{ color: C.good, fontSize: 11 }}> ✂ −{x.adjust}</span> : null}</td>
                  <td style={{ ...td, fontWeight: 700, color: x.backlog == null ? C.mute : x.backlog >= WN_BACKLOG_LIMIT ? C.bad : x.backlog >= 15 ? C.warn : C.navy }}>{x.backlog == null ? '—' : x.backlog}</td>
                  <td style={{ ...td, color: C.bad, fontWeight: 700 }}>{x.backlogMin ? `+${x.backlogMin}분` : <span style={{ color: C.mute, fontWeight: 400 }}>—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {wn.rows.length > 5 && (
        <button type="button" onClick={() => setOpen(o => !o)} style={{ marginTop: 6, background: 'none', border: 'none', color: C.navy, fontSize: 12, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{open ? '접기 ▲' : `전체 ${wn.rows.length}일 보기 ▼`}</button>
      )}
    </div>
  );
}

const Row = ({ label, children }) => (
  <>
    <dt style={{ color: C.mute }}>{label}</dt>
    <dd style={{ margin: 0 }}>{children}</dd>
  </>
);

export default function LessonCheckCard({ studentId, title = '🧾 수업 중 체크 기록', days = 7 }) {
  const [items, setItems] = useState(null); // null = 로딩 전
  const [makeup, setMakeup] = useState(null); // 누적 보충 { total, cleared, left }
  useEffect(() => {
    let alive = true;
    if (studentId) loadMakeupStatus(studentId).then(m => { if (alive) setMakeup(m); });
    return () => { alive = false; };
  }, [studentId]);

  useEffect(() => {
    let alive = true;
    if (!studentId) { setItems([]); return undefined; }
    loadLessonChecksFor(studentId, days).then(rows => { if (alive) setItems(rows); });
    return () => { alive = false; };
  }, [studentId, days]);

  if (!items) return null; // 로딩 중
  // 기록이 아직 없으면(정식 시행 전 포함) 안내 한 줄만 — 시행일 이전 연습 기록은 loadLessonChecksFor에서 이미 걸러진다
  if (items.length === 0) {
    return (
      <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer"
        style={{ display: 'block', border: `1px solid ${C.line}`, borderLeft: `4px solid ${C.gold}`, borderRadius: 12, padding: '12px 14px', background: '#fff', textDecoration: 'none', color: C.navy, fontSize: 13.5, lineHeight: 1.55 }}>
        <b>🧾 몰입관 수업 체크 — {LAUNCH_LABEL}부터 시행</b>
        <span style={{ display: 'block', color: C.mute, fontSize: 12.5, marginTop: 2 }}>
          출결·숙제·풀이과정·몰입도 등 그날 수업 기록이 {LAUNCH_LABEL} 수업부터 이곳에 나타납니다. <u style={{ color: C.navy, fontWeight: 700 }}>안내 글 보기 →</u>
        </span>
      </a>
    );
  }

  const t = items[0];
  const s = t.summary || {};
  const trend = [...items].reverse(); // 오래된 → 최근

  return (
    <section style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, background: '#fff' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ color: C.navy, fontSize: 15 }}>{title}</strong>
        <span style={{ color: C.mute, fontSize: 12 }}>{t.date}{t.className ? ` · ${t.className}` : ''} · <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer" style={{ color: C.mute }}>안내</a></span>
      </header>

      {makeup && makeup.total > 0 && (
        <div style={{ marginBottom: 12, padding: '10px 12px', borderRadius: 10, background: makeup.left >= 60 ? '#fdecec' : makeup.left > 0 ? '#fff7e6' : '#ecf8f1', border: `1px solid ${makeup.left >= 60 ? '#f3c2bf' : makeup.left > 0 ? '#f1d9a6' : '#bfe3cf'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ color: makeup.left >= 60 ? C.bad : makeup.left > 0 ? C.warn : C.good, fontSize: 14 }}>
              ⏳ 남은 보충 {makeup.left}분{makeup.left >= 60 ? ' · 보충 수업 확정' : makeup.left === 0 ? ' · 모두 완료' : ''}
            </b>
            <span style={{ color: C.mute, fontSize: 12 }}>누적 {makeup.total}분 · 완료 {makeup.done}분{makeup.waived ? ` · 감면 ${makeup.waived}분` : ''}</span>
          </div>
          <div style={{ color: C.mute, fontSize: 11.5, marginTop: 3 }}>
            최근 8주 기준 · 누적 60분이 되면 보충 수업이 확정됩니다{makeup.items.length ? ` · 최근: ${makeup.items.slice(0, 3).map(x => `${x.date.slice(5).replace('-', '/')} +${x.min}분`).join(', ')}` : ''}
          </div>
        </div>
      )}

      {makeup?.wn && (makeup.wn.writeTotal > 0 || makeup.wn.solveTotal > 0) && (
        <div style={{ marginBottom: 12, fontSize: 12.5, color: C.navy, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <span>📓 오답노트 누적 — 작성 <b>{makeup.wn.write}</b>/{makeup.wn.writeTotal}개</span>
          <span>다시 풀기 <b>{makeup.wn.solve}</b>/{makeup.wn.solveTotal}개</span>
          <span style={{ color: C.mute }}>({makeup.wn.lessons}회 수업)</span>
        </div>
      )}
      {makeup?.wn?.rows?.length > 0 && <WrongNoteTable wn={makeup.wn} />}

      {s.testOnly && (
        <p style={{ margin: '0 0 10px', padding: '8px 10px', background: '#eef3fb', borderRadius: 8, fontSize: 13, color: C.navy }}>
          🧪 <b>수업 없는 날 시험 기록</b> — 이 날은 수업 없이 시험만 봤습니다. 출결·숙제는 기록하지 않습니다.
        </p>
      )}
      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 14px', margin: 0, fontSize: 14 }}>
        {!s.testOnly && <Row label="출결"><Chip pair={ATT[s.attendance]} /></Row>}
        {!s.testOnly && <Row label="숙제">{s.firstDay ? <Chip pair={['🌱 첫 수업 — 지난 숙제 없음', C.good]} /> : s.homeworkExempt ? <Chip pair={[s.homeworkExemptGift ? '🎁 선생님 선물 숙제 면제' : '🎫 숙제 면제권 사용', C.good]} /> : hwChip(s)}</Row>}
        {s.essay?.total ? (
          <Row label="논서술형">
            <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>{Math.min(s.essay.done, s.essay.total)}/{s.essay.total}개 풀이</span>
              <Chip pair={ESSAY[s.essay.process]} />
            </span>
          </Row>
        ) : null}
        {s.fixTotal ? (
          <Row label="오답 수정">
            {`${s.fixDone}/${s.fixTotal}개 완료`}{s.fixDoneAt && s.fixDone >= s.fixTotal ? ` · ${s.fixDoneAt}` : ''}
          </Row>
        ) : null}
        {!s.testOnly && <Row label="풀이과정">
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Chip pair={PROC[s.process]} />
            {s.penaltyMin > 0 && <span style={{ color: C.bad, fontSize: 12.5, fontWeight: 700 }}>보충 +{s.penaltyMin}분</span>}
          </span>
        </Row>}
        {!s.testOnly && <Row label="오답노트">
          <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {s.firstDay ? <Chip pair={['🌱 첫 수업 — 지난 오답노트 없음', C.good]} /> : s.skippedWrongNote ? <Chip pair={['지난 수업에 숙제 없음 — 검사 없음', C.mute]} /> : s.wrongNoteExempt ? <Chip pair={['🎫 오답노트 면제권 사용', C.good]} /> : <Chip pair={WN[s.wrongNote]} />}
            {s.wrongNoteWrite?.total ? <span style={{ fontSize: 13 }}>작성 {Math.min(s.wrongNoteWrite.done, s.wrongNoteWrite.total)}/{s.wrongNoteWrite.total}</span> : null}
            {s.wrongNoteSolve?.total ? <span style={{ fontSize: 13 }}>풀이 {Math.min(s.wrongNoteSolve.done, s.wrongNoteSolve.total)}/{s.wrongNoteSolve.total}{s.wrongNoteSolve.done > s.wrongNoteSolve.total ? ` (밀린 것 ${s.wrongNoteSolve.done - s.wrongNoteSolve.total}개 더 풂)` : ''}</span> : null}
            {s.wrongNotePenalty > 0 && <span style={{ color: C.bad, fontSize: 12.5, fontWeight: 700 }}>미작성 보충 +{s.wrongNotePenalty}분</span>}
            {s.wrongNoteBacklog?.min > 0 && <span style={{ color: C.bad, fontSize: 12.5, fontWeight: 700 }}>안 푼 개수 누적 {s.wrongNoteBacklog.count}개 → 보충 +{s.wrongNoteBacklog.min}분</span>}
          </span>
        </Row>}
        {Object.entries(s.tests || {}).map(([k, v]) => (
          <Row key={k} label={`${TESTS[k] || k} 오답`}>
            {v.total ? `${Math.min(v.done, v.total)}/${v.total}개 수정` : (DU[v.status]?.[0] || '—')}
          </Row>
        ))}
        {Object.entries(s.scoreSummary || {}).filter(([, v]) => v.total).map(([k, v]) => (
          <Row key={`score-${k}`} label={`${v.label || TESTS[k] || k} 점수`}>
            <b style={{ color: v.score >= 80 ? C.good : v.score >= 60 ? C.warn : C.bad }}>{v.score}점</b>
            <span style={{ color: C.mute, fontSize: 12.5 }}> · {v.scoreOnly ? (v.stageText || '100점 만점') : `${v.correct}/${v.total}문항`}</span>
            {v.date && <span style={{ color: C.mute, fontSize: 12.5 }}> · {String(v.date).slice(5).replace('-', '/')}</span>}
            {v.difficulty && <span style={{ color: C.mute, fontSize: 12.5 }}> · 난이도 {v.difficulty}</span>}
            {v.result === 'pass' && <span style={{ color: C.good, fontSize: 12.5, fontWeight: 700 }}> · 통과 ✓</span>}
            {v.result === 'retry' && <span style={{ color: C.bad, fontSize: 12.5, fontWeight: 700 }}> · 재시험</span>}
            {v.result === 'pass' && v.nextScope && <span style={{ display: 'block', marginTop: 3, fontSize: 12.5, color: C.navy }}>📌 다음 시험 범위: {v.nextScope}</span>}
            {v.sourceDate && <span style={{ color: C.mute, fontSize: 12.5 }}> · 원시험 {String(v.sourceDate).slice(5).replace('-', '/')}</span>}
          </Row>
        ))}
        {s.conceptNote && <Row label="개념노트"><Chip pair={DU[s.conceptNote]} /></Row>}
        {s.blankNote && <Row label="백지테스트"><Chip pair={DU[s.blankNote]} /></Row>}
        {s.studySec ? <Row label="집중 학습 시간">{Math.round(s.studySec / 60)}분</Row> : null}
        {s.solveTimer?.count ? (
          <Row label="문제 풀이 시간">
            {s.solveTimer.count}문제 · 총 {Math.floor(s.solveTimer.totalSec / 60)}분 {s.solveTimer.totalSec % 60}초
            <span style={{ color: C.mute, fontSize: 12.5 }}> · 문제당 평균 {Math.floor(s.solveTimer.avgSec / 60) ? `${Math.floor(s.solveTimer.avgSec / 60)}분 ` : ''}{s.solveTimer.avgSec % 60}초</span>
          </Row>
        ) : null}
        {!s.testOnly && <Row label="몰입도">
          <span style={{ display: 'flex', gap: 3, alignItems: 'flex-end' }}>
            {[1, 2, 3, 4, 5].map(n => (
              <span key={n} style={{ width: 14, height: 8 + n * 3, borderRadius: 3, background: s.focus >= n ? (s.focus === 5 ? C.gold : C.navy) : C.line }} />
            ))}
            <span style={{ marginLeft: 6, fontSize: 12, color: C.mute }}>{s.focus ? `${s.focus}/5` : '—'}</span>
          </span>
        </Row>}
        {(() => {
          // 횟수만 보여 준다 — 누른 시각은 선생님 화면(수업체크 앱)에서만 본다
          const cnt = s.counts || {};
          const names = { question: '질문', explain: '설명·발표', water: '물 마시기', toilet: '화장실', away: '자리이탈', slowStart: '착수 지연', phone: '휴대폰', offTask: '딴짓·잡담', sleepy: '졸음' };
          const lines = Object.keys(names).filter(k => Number(cnt[k]) > 0).map(k => `${names[k]} ${cnt[k]}회`);
          return lines.length ? <Row label="횟수 기록"><span style={{ fontSize: 12.5, color: C.mute }}>{lines.join(' / ')}</span></Row> : null;
        })()}
        {s.accuracyPct != null && <Row label="정답률">{s.accuracyPct}%</Row>}
        {s.blankTest && <Row label="백지 테스트"><Chip pair={BLANK[s.blankTest]} /></Row>}
      </dl>

      {(s.nextSkipWrongNote || s.nextSkipEssay) && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#f3f5f9', borderRadius: 8, fontSize: 13, color: C.mute }}>
          🚫 다음 {[s.nextSkipWrongNote && '오답노트', s.nextSkipEssay && '논서술형'].filter(Boolean).join(' · ')} 숙제 — 이번에는 내지 않았습니다
        </p>
      )}
      {(s.nextHomeworkExempt || s.nextWrongNoteExempt) && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#ecf8f1', borderRadius: 8, fontSize: 13, color: C.good }}>
          🎫 {[s.nextHomeworkExempt && '다음 숙제', s.nextWrongNoteExempt && '다음 오답노트'].filter(Boolean).join(' · ')} — {s.nextHomeworkGift ? '선생님 선물 면제로' : '면제권 사용으로'} 없습니다
        </p>
      )}
      {lcLessonText(t.record) && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#f3f5f9', borderRadius: 8, fontSize: 13 }}>
          <b>오늘 수업</b> {lcLessonText(t.record)}
        </p>
      )}
      {s.todayPlan?.length > 0 && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#fff7e6', borderRadius: 8, fontSize: 13 }}>
          <b>📌 오늘 예정</b> {s.todayPlan.map(x => `${x.label} ${x.done ? '실시 ✓' : '미실시'}`).join(' · ')}
        </p>
      )}
      {(s.upcoming?.length > 0 || s.nextPlan?.text) && (
        <div style={{ margin: '12px 0 0', padding: '8px 10px', background: '#f3f5f9', borderRadius: 8, fontSize: 13 }}>
          <b>🗓 테스트·개념노트 예정</b>
          {(s.upcoming?.length ? s.upcoming : (s.nextPlan.byDate || [{ date: s.nextPlan.date, text: s.nextPlan.text }])).map(g => (
            <div key={g.date} style={{ marginTop: 3 }}><span style={{ color: C.navy, fontWeight: 700 }}>{String(g.date).slice(5).replace('-', '/')}</span> {g.text}</div>
          ))}
        </div>
      )}
      {lcHomeworkText(t.record) && !s.nextHomeworkExempt && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#f3f5f9', borderRadius: 8, fontSize: 13 }}>
          <b>다음 숙제</b> {lcHomeworkText(t.record)}
        </p>
      )}

      {trend.length > 1 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, color: C.mute, marginBottom: 6 }}>최근 {trend.length}회 몰입도</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 44 }}>
            {trend.map(it => {
              const f = it.summary?.focus || 0;
              return <span key={it.id} title={`${it.date} · ${f || '결석/미기록'}`} style={{ flex: 1, height: `${Math.max(f, 0.3) * 20}%`, background: f ? C.navy : C.line, borderRadius: 3 }} />;
            })}
          </div>
        </div>
      )}
    </section>
  );
}
