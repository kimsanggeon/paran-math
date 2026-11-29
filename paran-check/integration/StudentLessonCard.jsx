// ─────────────────────────────────────────────────────────────
// [몰입관 웹앱에 복사해서 사용] 학생/학부모 화면 "오늘의 수업 기록" 카드
//   <StudentLessonCard db={db} academyId="paran-immersion" studentId={me.studentId} />
// 스타일은 인라인 — 기존 앱 CSS와 충돌하지 않습니다. (Convergent Blue 색상)
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { useLessonChecks, lessonExp } from './useLessonChecks.js';

const C = { navy: '#13284b', gold: '#c6a969', line: '#d9dfea', mute: '#6b7590', good: '#2b8765', warn: '#b97d12', bad: '#c0443c' };
const ATT = { present: ['출석', C.good], late: ['지각', C.warn], absent: ['결석', C.bad], early: ['조퇴', C.warn] };
const HW = { done: ['완료', C.good], mostly: ['약간 미완료', C.warn], partial: ['일부 완료', C.warn], undone: ['미완료', C.bad], missing: ['미지참', C.bad] };
const PROC = { enough: ['충분', C.good], weak: ['약간 미흡', C.warn], poor: ['많이 미흡', C.bad] };
const BLANK = { pass: ['통과', C.good], partial: ['부분통과', C.warn], retry: ['재시험', C.bad] };
const WN = { good: ['정리완료', C.good], partial: ['일부 미완료', C.warn], weak: ['미흡', C.warn], none: ['안함', C.bad] };
const DU = { done: ['완료', C.good], partial: ['일부', C.warn], undone: ['미완료', C.bad] };
const TESTS = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', cumulative: '누적체킹테스트', mock: '일요모의고사', exam: '정기고사', achievement: '성취도평가', etc: '기타' };

const Chip = ({ pair, extra }) => pair ? (
  <span style={{ color: pair[1], border: `1px solid ${pair[1]}`, borderRadius: 999, padding: '1px 8px', fontSize: 12, fontWeight: 700 }}>
    {pair[0]}{extra}
  </span>
) : <span style={{ color: C.mute }}>—</span>;

export default function StudentLessonCard({ db, academyId, studentId }) {
  const { items, loading, error } = useLessonChecks({ db, academyId, studentId, days: 7 });
  if (loading) return <div style={{ padding: 16, color: C.mute }}>수업 기록을 불러오는 중…</div>;
  if (error) return <div style={{ padding: 16, color: C.bad }}>수업 기록을 불러오지 못했습니다. 로그인 상태를 확인하세요.</div>;
  if (!items.length) return <div style={{ padding: 16, color: C.mute }}>아직 기록된 수업이 없습니다.</div>;

  const t = items[0];
  const s = t.summary || {};
  const trend = [...items].reverse(); // 오래된 → 최근

  return (
    <section style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, background: '#fff', fontFamily: '"Malgun Gothic", system-ui, sans-serif' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
        <strong style={{ color: C.navy, fontSize: 16 }}>최근 수업 기록</strong>
        <span style={{ color: C.mute, fontSize: 12 }}>{t.date} · {t.className}</span>
      </header>

      <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', margin: 0, fontSize: 14 }}>
        <dt style={{ color: C.mute }}>출결</dt><dd style={{ margin: 0 }}><Chip pair={ATT[s.attendance]} /></dd>
        <dt style={{ color: C.mute }}>숙제</dt><dd style={{ margin: 0 }}><Chip pair={HW[s.homework]} extra={s.homeworkPercent ? ` ${s.homeworkPercent}%` : ''} /></dd>
        <dt style={{ color: C.mute }}>오답 수정</dt>
        <dd style={{ margin: 0 }}>
          {s.fixTotal
            ? `${s.fixDone}/${s.fixTotal}개 완료${s.fixDoneAt && s.fixDone >= s.fixTotal ? ` · ${s.fixDoneAt}` : ''}`
            : <span style={{ color: C.mute }}>—</span>}
        </dd>
        <dt style={{ color: C.mute }}>풀이과정</dt>
        <dd style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center' }}>
          <Chip pair={PROC[s.process]} />
          {s.penaltyMin > 0 && <span style={{ color: C.bad, fontSize: 12.5, fontWeight: 700 }}>보충 +{s.penaltyMin}분</span>}
        </dd>
        <dt style={{ color: C.mute }}>오답노트</dt>
        <dd style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <Chip pair={WN[s.wrongNote]} />
          {s.wrongNoteWrite?.total ? <span style={{ fontSize: 13 }}>작성 {Math.min(s.wrongNoteWrite.done, s.wrongNoteWrite.total)}/{s.wrongNoteWrite.total}</span> : null}
          {s.wrongNoteSolve?.total ? <span style={{ fontSize: 13 }}>풀이 {Math.min(s.wrongNoteSolve.done, s.wrongNoteSolve.total)}/{s.wrongNoteSolve.total}</span> : null}
        </dd>
        {Object.entries(s.tests || {}).map(([k, v]) => (
          <React.Fragment key={k}>
            <dt style={{ color: C.mute }}>{TESTS[k] || k} 오답</dt>
            <dd style={{ margin: 0 }}>
              {v.total ? `${Math.min(v.done, v.total)}/${v.total}개 수정` : (DU[v.status]?.[0] || '—')}
            </dd>
          </React.Fragment>
        ))}
        {Object.entries(s.scoreSummary || {}).filter(([, v]) => v.total).map(([k, v]) => (
          <React.Fragment key={`score-${k}`}>
            <dt style={{ color: C.mute }}>{v.label || TESTS[k] || k} 점수</dt>
            <dd style={{ margin: 0 }}>
              <b style={{ color: v.score >= 80 ? C.good : v.score >= 60 ? C.warn : C.bad }}>{v.score}점</b>
              <span style={{ color: C.mute, fontSize: 12.5 }}> · {v.correct}/{v.total}문항</span>
              {v.date && <span style={{ color: C.mute, fontSize: 12.5 }}> · {v.date.slice(5).replace('-', '/')}</span>}
              {v.groups && Object.values(v.groups).filter((g) => g.total).map((g) => (
                <div key={g.label} style={{ fontSize: 12.5, color: C.mute }}>
                  {g.label}{g.date ? ` (${g.date.slice(5).replace('-', '/')})` : ''} 평균 {g.score}점 · {g.correct}/{g.total}
                </div>
              ))}
            </dd>
          </React.Fragment>
        ))}
        <dt style={{ color: C.mute }}>개념노트</dt><dd style={{ margin: 0 }}><Chip pair={DU[s.conceptNote]} /></dd>
        <dt style={{ color: C.mute }}>백지테스트</dt><dd style={{ margin: 0 }}><Chip pair={DU[s.blankNote]} /></dd>
        <dt style={{ color: C.mute }}>집중 학습 시간</dt>
        <dd style={{ margin: 0 }}>{s.studySec ? `${Math.round(s.studySec / 60)}분` : <span style={{ color: C.mute }}>—</span>}</dd>
        <dt style={{ color: C.mute }}>자리 비움</dt>
        <dd style={{ margin: 0 }}>{s.neutral ? `물 ${s.counts?.water || 0}회 · 화장실 ${s.counts?.toilet || 0}회` : <span style={{ color: C.mute }}>—</span>}</dd>
        <dt style={{ color: C.mute }}>몰입도</dt>
        <dd style={{ margin: 0, display: 'flex', gap: 3, alignItems: 'flex-end' }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} style={{ width: 14, height: 8 + n * 3, borderRadius: 3, background: s.focus >= n ? (s.focus === 5 ? C.gold : C.navy) : C.line }} />
          ))}
          <span style={{ marginLeft: 6, fontSize: 12, color: C.mute }}>{s.focus ? `${s.focus}/5` : '—'}</span>
        </dd>
        <dt style={{ color: C.mute }}>정답률</dt><dd style={{ margin: 0 }}>{s.accuracyPct != null ? `${s.accuracyPct}%` : '—'}</dd>
        <dt style={{ color: C.mute }}>백지 테스트</dt><dd style={{ margin: 0 }}><Chip pair={BLANK[s.blankTest]} /></dd>
        <dt style={{ color: C.mute }}>획득 EXP</dt><dd style={{ margin: 0, color: C.gold, fontWeight: 700 }}>+{lessonExp(s)}</dd>
      </dl>

      {t.record?.nextHomework && (
        <p style={{ margin: '12px 0 0', padding: '8px 10px', background: '#f3f5f9', borderRadius: 8, fontSize: 13 }}>
          <b>다음 숙제</b> {t.record.nextHomework}
        </p>
      )}

      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 12, color: C.mute, marginBottom: 6 }}>최근 {trend.length}회 몰입도</div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 44 }}>
          {trend.map((it) => {
            const f = it.summary?.focus || 0;
            return <span key={it.id} title={`${it.date} · ${f || '결석/미기록'}`} style={{ flex: 1, height: `${Math.max(f, 0.3) * 20}%`, background: f ? C.navy : C.line, borderRadius: 3 }} />;
          })}
        </div>
      </div>
    </section>
  );
}
