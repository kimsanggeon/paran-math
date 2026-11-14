// ─────────────────────────────────────────────────────────────
// 📄 수업 정밀 보고서 (공개 링크) — https://paran-math.vercel.app/r/{token}
//   수업체크 앱이 학부모에게 보낼 때 만든 '그날 수업의 사본'을 로그인 없이 보여 준다.
//   · 주소의 token(무작위 24자)을 아는 사람만 볼 수 있다. 목록 조회는 보안 규칙으로 막는다.
//   · 사본이므로 학원 원본 기록·다른 학생 정보에는 닿지 않는다. 만료일이 지나면 열리지 않는다.
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { loadSharedLessonReport } from './firebase';

const C = { navy: '#0f1f3d', gold: '#c6a969', ink: '#1b2740', mute: '#6b7590', line: '#e3e8f0', soft: '#f4f6fa', good: '#2b8765', warn: '#b97d12', bad: '#c0443c' };
const tone = (t) => (t === 'good' ? C.good : t === 'warn' ? C.warn : t === 'bad' ? C.bad : C.ink);
const serif = "'Noto Serif KR', serif";

const asCounts = (list) => (list || []).map((t) => { const m = String(t).match(/\d{1,2}:\d{2}/g); return m ? `${String(t).replace(/\s*\d{1,2}:\d{2}(\s*·\s*\d{1,2}:\d{2})*\s*$/, '')} ${m.length}회` : String(t); });
const Section = ({ title, children }) => (
  <section style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 16, padding: '18px 18px 16px', marginBottom: 14 }}>
    <h2 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800, color: C.navy, display: 'flex', alignItems: 'center', gap: 8 }}>
      <span style={{ width: 4, height: 16, background: C.gold, borderRadius: 2, display: 'inline-block' }} />{title}
    </h2>
    {children}
  </section>
);
const Rows = ({ rows }) => (
  <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(84px, auto) 1fr', gap: '0 14px', fontSize: 14.5 }}>
    {rows.map(([k, v, t], i) => (
      <React.Fragment key={i}>
        <dt style={{ color: C.mute, padding: '9px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>{k}</dt>
        <dd style={{ margin: 0, padding: '9px 0', borderTop: i ? `1px solid ${C.line}` : 0, fontWeight: 700, color: tone(t), wordBreak: 'keep-all' }}>{v}</dd>
      </React.Fragment>
    ))}
  </dl>
);

export default function SharedLessonReport({ token }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    // 검색 엔진에 잡히지 않도록
    // (index.html 에 이미 robots 메타가 있으므로 그 값을 바꿨다가, 나갈 때 되돌린다)
    const existing = document.querySelector('meta[name="robots"]');
    const meta = existing || document.createElement('meta');
    const prevRobots = existing ? existing.content : null;
    meta.name = 'robots'; meta.content = 'noindex,nofollow';
    if (!existing) document.head.appendChild(meta);
    const prevTitle = document.title; document.title = '수업 안내 | 파란수학학원 몰입관';
    let alive = true;
    loadSharedLessonReport(token).then((d) => {
      if (!alive) return;
      if (!d) setState({ error: '보고서를 찾을 수 없습니다. 주소가 정확한지 확인해 주세요.' });
      else if (d.expiresAt && d.expiresAt < new Date().toISOString()) setState({ error: '열람 기간이 지난 보고서입니다. 학부모 페이지에서 확인하시거나 학원으로 문의해 주세요.' });
      else setState({ data: d });
    });
    return () => { alive = false; document.title = prevTitle; if (existing) existing.content = prevRobots; else meta.remove(); };
  }, [token]);

  const wrap = (children) => (
    <div style={{ minHeight: '100vh', background: C.soft, fontFamily: "'Noto Sans KR', 'Malgun Gothic', sans-serif", color: C.ink }}>{children}</div>
  );
  if (state.loading) return wrap(<p style={{ textAlign: 'center', padding: 80, color: C.mute }}>보고서를 불러오는 중…</p>);
  if (state.error) return wrap(
    <div style={{ maxWidth: 480, margin: '0 auto', padding: '90px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 44, marginBottom: 12 }}>📄</div>
      <p style={{ fontWeight: 700, marginBottom: 18, wordBreak: 'keep-all' }}>{state.error}</p>
      <a href="/" style={{ color: C.navy, fontWeight: 700 }}>파란수학학원 몰입관 홈으로 →</a>
    </div>
  );

  const d = state.data;
  return wrap(
    <>
      {/* 머리 */}
      <header style={{ background: `linear-gradient(135deg, #182b52, ${C.navy})`, color: '#fff', padding: '26px 20px 30px' }}>
        <div style={{ maxWidth: 680, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <img src="/logo-icon.png?v=3" alt="" style={{ width: 34, height: 34, filter: 'brightness(1.5) saturate(1.2)' }} />
            <div style={{ lineHeight: 1.25 }}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>파란수학학원 <span style={{ color: C.gold }}>몰입관</span></div>
              <div style={{ fontSize: 11, color: '#e6d4a8', letterSpacing: '0.2em' }}>수업 정밀 보고서</div>
            </div>
          </div>
          <h1 style={{ margin: 0, fontSize: 34, fontWeight: 800, fontFamily: serif }}>{d.studentName} <span style={{ fontSize: 16, color: C.gold, fontFamily: 'inherit', fontWeight: 600 }}>학생</span></h1>
          <p style={{ margin: '6px 0 0', color: '#b7c3da', fontSize: 14 }}>{d.dateLabel}{d.classLabel ? ` · ${d.classLabel}` : ''}</p>
        </div>
      </header>

      <main style={{ maxWidth: 680, margin: '0 auto', padding: '16px 14px 40px' }}>
        {/* 핵심 4칸 */}
        {!d.absent ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 14 }}>
            {(d.tiles || []).map((t, i) => (
              <div key={i} style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 14, padding: '14px 14px 12px' }}>
                <div style={{ fontSize: 12, color: C.mute, marginBottom: 6 }}>{t.label}</div>
                <div style={{ fontSize: 21, fontWeight: 800, color: tone(t.tone), wordBreak: 'keep-all', lineHeight: 1.2 }}>{t.value}</div>
                {t.sub && <div style={{ fontSize: 12, color: C.mute, marginTop: 4 }}>{t.sub}</div>}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ background: '#fdecec', color: C.bad, borderRadius: 14, padding: 18, fontWeight: 800, marginBottom: 14 }}>오늘은 결석했습니다</div>
        )}

        {(d.words?.chips?.length > 0 || d.words?.comment) && (
          <section style={{ background: '#faf6ec', borderLeft: `4px solid ${C.gold}`, borderRadius: 14, padding: '16px 18px', marginBottom: 14 }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 800, color: '#8a6f3a' }}>선생님의 한마디</h2>
            {(d.words.chips || []).map((c, i) => (
              <p key={i} style={{ margin: '5px 0', fontSize: 15.5, lineHeight: 1.6, wordBreak: 'keep-all' }}>
                <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: c.sign === '+' ? C.good : c.sign === '-' ? C.warn : C.navy, marginRight: 9, verticalAlign: 'middle' }} />{c.label}
              </p>
            ))}
            {d.words.comment && <p style={{ margin: '8px 0 0', fontSize: 15.5, lineHeight: 1.7, whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}>{d.words.comment}</p>}
          </section>
        )}

        {d.arrival?.length > 0 && <Section title="입실 체크 — 숙제와 준비"><Rows rows={d.arrival} /></Section>}
        {d.live?.length > 0 && <Section title="수업 중 — 몰입과 참여"><Rows rows={d.live} /></Section>}

        {d.scores?.length > 0 && (
          <Section title="테스트">
            {d.scores.map((s, i) => (
              <div key={i} style={{ padding: '10px 0', borderTop: i ? `1px solid ${C.line}` : 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                  <b style={{ fontSize: 15 }}>{s.label}{s.difficulty ? <span style={{ fontWeight: 500, color: C.mute, fontSize: 12.5 }}> · 난이도 {s.difficulty}</span> : null}</b>
                  <span style={{ fontSize: 19, fontWeight: 800, color: s.score >= 80 ? C.good : s.score >= 60 ? C.warn : C.bad }}>{s.score}점
                    <span style={{ fontSize: 12.5, color: C.mute, fontWeight: 500 }}> {s.correct}/{s.total}문항</span></span>
                </div>
                <div style={{ height: 8, background: C.soft, borderRadius: 99, marginTop: 8, overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(0, Math.min(100, s.score))}%`, height: '100%', background: s.score >= 80 ? C.good : s.score >= 60 ? C.warn : C.bad, borderRadius: 99 }} />
                </div>
                <div style={{ fontSize: 12.5, color: C.mute, marginTop: 6 }}>
                  {[s.date && `응시 ${s.date}`, s.sourceDate && `원시험 ${s.sourceDate}`, s.result === 'pass' ? '통과 ✓' : s.result === 'retry' ? '재시험' : ''].filter(Boolean).join(' · ')}
                </div>
                {s.scope && <div style={{ fontSize: 13.5, color: C.navy, marginTop: 6, fontWeight: 700 }}>📝 시험 범위: {s.scope}</div>}
                {s.nextScope && <div style={{ fontSize: 13.5, color: C.navy, marginTop: 6, fontWeight: 700 }}>📌 다음 시험 범위: {s.nextScope}</div>}
              </div>
            ))}
          </Section>
        )}

        {d.wrap?.length > 0 && <Section title="마무리"><Rows rows={d.wrap} /></Section>}

        {d.times?.length > 0 && (
          <Section title="횟수 기록">
            <p style={{ margin: 0, fontSize: 13.5, color: C.mute, lineHeight: 1.9 }}>{asCounts(d.times).join('  /  ')}</p>
          </Section>
        )}

        {(d.next?.length > 0 || d.makeup) && (
          <Section title="다음 준비">
            {(d.next || []).map((t, i) => <p key={i} style={{ margin: '4px 0', fontSize: 15, fontWeight: 700, wordBreak: 'keep-all' }}>{t}</p>)}
            {d.makeup && <p style={{ margin: '10px 0 0', padding: '10px 12px', background: '#fff7e6', color: C.warn, borderRadius: 10, fontWeight: 700, fontSize: 14 }}>⏳ {d.makeup}</p>}
          </Section>
        )}

        {d.cumulative?.length > 0 && <Section title="누적 기록 (10월 1일 이후)"><Rows rows={d.cumulative} /></Section>}

        <footer style={{ textAlign: 'center', color: C.mute, fontSize: 12.5, lineHeight: 1.9, padding: '14px 8px 0' }}>
          <p style={{ margin: 0 }}>이 보고서는 {d.teacherName ? `${d.teacherName} 선생님이 ` : ''}수업 시간에 직접 기록한 내용입니다.</p>
          <p style={{ margin: 0 }}>최근 수업의 흐름과 몰입의 탑은 <a href="/" style={{ color: C.navy, fontWeight: 700 }}>학부모 페이지</a>에서 보실 수 있습니다.</p>
          <p style={{ margin: '8px 0 0', color: '#9aa3b8' }}>© 파란수학학원 몰입관{d.expiresAt ? ` · ${String(d.expiresAt).slice(0, 10)}까지 열람 가능` : ''}</p>
        </footer>
      </main>
    </>
  );
}
