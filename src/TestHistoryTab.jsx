// ─────────────────────────────────────────────────────────────
// 🧪 테스트 기록 — 학생별 모든 테스트를 종류별로 (시험 날짜 · 범위 · 점수 · 결과)
//   출처 ① 학습 보고서 회차의 시험(채점판·직접 입력·수업체크 연동)  ② 수업체크 기록의 테스트 점수(보고서에 없는 체킹·일요모의 등)
//   읽기 전용 화면 — 고치려면 학습 보고서(채점판) 또는 수업체크에서 고친다. (2026-10-28)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { loadLessonChecksFor, LESSON_CHECK_LAUNCH } from './firebase';

const TYPES = ['일일테스트', '주간테스트', '월말테스트', '백지테스트', '누적체킹테스트', '일요모의고사', '정기고사', '성취도평가', '오답 테스트', '기타'];
const LC_TYPE = { daily: '일일테스트', weekly: '주간테스트', monthly: '월말테스트', blank: '백지테스트', cumulative: '누적체킹테스트', mock: '일요모의고사', exam: '정기고사', achievement: '성취도평가', retest: '오답 테스트', etc: '기타' };
const DIFF = { highest: '최상', high: '상', medium: '중', 'medium-low': '중하', '최상': '최상', '상': '상', '중': '중', '중하': '중하' };
// 같은 시험의 다른 이름 (보고서 연동명 '체킹누적테스트' 등) → 한 이름으로
const ALIAS = { '체킹누적테스트': '누적체킹테스트', '체킹테스트': '누적체킹테스트', '오답테스트': '오답 테스트', '일요 모의고사': '일요모의고사' };
const canonName = (n) => ALIAS[String(n || '').trim()] || String(n || '').trim();
const typeOf = (name) => (TYPES.includes(canonName(name)) ? canonName(name) : '기타');
const scoreColor = (s) => (s == null ? '#6b7590' : s >= 80 ? '#2b8765' : s >= 60 ? '#b97d12' : '#c0443c');
const md = (d) => (d ? String(d).slice(5).replace('-', '/') : '—');

// 보고서 회차 → 시험 행
function rowsFromReport(rep, blankResults = {}) { // blankResults: { date → 'pass'|'partial'|'retry' } 수업체크의 백지 테스트 결과 버튼
  const out = [];
  (rep?.sessions || []).forEach((s) => {
    if (!s || !s.date) return;
    const tests = [...(s.tests || [])];
    if (s.testType && !tests.some((t) => t && t.testType === s.testType)) tests.push({ testType: s.testType, customTestName: s.customTestName, testScope: s.testScope, testAnswers: s.testAnswers, testScore: s.testScore, testTotal: s.testTotal, difficulty: s.difficulty, testQuestionCount: s.testQuestionCount });
    tests.forEach((t) => {
      if (!t || !t.testType) return;
      const answers = (t.testAnswers || []).filter((a) => a === true || a === false);
      const graded = answers.length > 0;
      let score = null, correct = null, total = null;
      if (t.fromLessonCheck) { score = Number(t.testScore); total = Number(t.testQuestionCount) || null; correct = Number(t.lcCorrect); if (!Number.isFinite(correct)) correct = null; }
      else if (graded) { total = answers.length; correct = answers.filter((a) => a === true).length; score = Math.round((correct / total) * 1000) / 10; }
      else if (t.testScore !== '' && t.testScore != null) { const sc = Number(t.testScore), tt = Number(t.testTotal) || 100; score = tt === 100 ? sc : Math.round((sc / tt) * 1000) / 10; if (tt !== 100) { total = tt; correct = sc; } }
      if (!Number.isFinite(score)) score = null;
      const name = canonName(t.testType === '기타' ? (t.customTestName || '기타') : t.testType);
      out.push({
        key: `r|${s.date}|${name}|${t.id || ''}`, date: String(t.lcTestDate || s.date), sessionNumber: s.sessionNumber, type: typeOf(t.testType), name,
        scope: String(t.testScope || '').trim(), score, correct, total, scoreOnly: t.testType === '백지테스트',
        difficulty: DIFF[t.difficulty] || '', result: t.lcResult || (t.testType === '백지테스트' ? (blankResults[s.date] || '') : ''), nextScope: t.lcNextScope || '',
        source: t.fromLessonCheck ? '수업체크' : graded ? '채점판' : '보고서', wrong: graded ? answers.map((a, i) => (a === false ? i + 1 : null)).filter(Boolean) : [],
      });
    });
  });
  return out;
}

// 수업체크 기록 → 시험 행 (보고서에 같은 날짜·종류가 있으면 뺀다)
function rowsFromChecks(rows, have) {
  const out = [];
  (rows || []).forEach((r) => {
    const ss = r?.summary?.scoreSummary || {};
    // 📝 백지테스트 — 점수 없이 '통과·부분통과·재시험' 결과만 누른 날도 한 줄로 보여 준다 (2026-10-29: 결과만 있는 날이 대부분이라 점수 칸이 비어 보였다)
    const bt = r?.record?.blankTest || r?.summary?.blankTest || null;
    if (bt && !ss.blank && !have.has(`${r.date}|백지테스트`)) {
      out.push({ key: `c|${r.date}|blankTest`, date: String(r.date), sessionNumber: null, type: '백지테스트', name: '백지테스트', scope: String(r?.record?.blankNoteScope || '').trim(), score: null, correct: null, total: null, scoreOnly: true, difficulty: '', result: bt, source: '수업체크', wrong: [], noScore: true });
    }
    Object.entries(ss).forEach(([k, v]) => {
      if (!v || !v.total) return;
      const name = canonName(LC_TYPE[k] || v.label || k);
      if (v.groups) {
        Object.entries(v.groups).forEach(([gk, g]) => {
          Object.entries(g.rounds || {}).forEach(([rd, pv]) => {
            if (!pv?.total) return;
            out.push({ key: `c|${r.date}|${k}|${gk}|${rd}`, date: String(pv.date || g.date || r.date), sessionNumber: null, type: typeOf(name), name: `${name} ${g.label || gk}${rd ? ` ${rd}` : ''}`, scope: String(v.scope || '').trim(), score: pv.total ? Math.round((Math.min(pv.correct, pv.total) / pv.total) * 1000) / 10 : null, correct: Math.min(pv.correct, pv.total), total: pv.total, difficulty: '', result: '', source: '수업체크', wrong: [] });
          });
        });
        return;
      }
      if (have.has(`${r.date}|${name}`)) return;
      out.push({ key: `c|${r.date}|${k}`, date: String(v.date || r.date), sessionNumber: null, type: typeOf(name), name, scope: String(v.scope || '').trim(), score: v.score ?? null, correct: v.correct, total: v.total, scoreOnly: !!v.scoreOnly, stageText: v.stageText || '', difficulty: v.difficulty || '', result: v.result || (k === 'blank' ? (r?.record?.blankTest || r?.summary?.blankTest || '') : ''), nextScope: v.nextScope || '', source: '수업체크', sourceDate: v.sourceDate || '', wrong: [] });
    });
  });
  return out;
}

export default function TestHistoryTab({ students = [] }) {
  const list = useMemo(() => students.filter((s) => s && s.status !== 'withdrawn' && s.status !== 'transferred').sort((a, b) => (a.className || '').localeCompare(b.className || '') || a.name.localeCompare(b.name)), [students]);
  const classes = useMemo(() => [...new Set(list.map((s) => s.className || '미배정'))], [list]);
  const [cls, setCls] = useState('all');
  const [sid, setSid] = useState('');
  const [type, setType] = useState('all');
  const [view, setView] = useState('byType'); // byType | timeline
  const [data, setData] = useState({ loading: false, rows: [], updatedAt: '', nRep: 0, nChk: 0, chkError: '' });
  const [reloadKey, setReloadKey] = useState(0); // 🔄 새로고침 — 수업체크에서 방금 적은 점수를 다시 읽는다
  const student = list.find((s) => s.id === sid) || null;
  const visible = list.filter((s) => cls === 'all' || (s.className || '미배정') === cls);
  useEffect(() => { if (sid && !visible.some((s) => s.id === sid)) setSid(''); }, [cls]); // eslint-disable-line

  useEffect(() => {
    let alive = true;
    if (!student) { setData({ loading: false, rows: [], updatedAt: '' }); return undefined; }
    (async () => {
      setData((d) => ({ ...d, loading: true }));
      let rep = null, updatedAt = '';
      try {
        if (typeof window !== 'undefined' && window.storage) {
          const r1 = await window.storage.get(`paran:report:${student.name}`, true);
          if (r1?.value) { rep = JSON.parse(r1.value); updatedAt = r1.updatedAt || ''; }
          if (!rep) { const r2 = await window.storage.get(`report:${student.name}`, true); if (r2?.value) rep = JSON.parse(r2.value); }
        }
      } catch (e) { console.log('테스트 기록: 보고서 로드 실패', e?.message || e); }
      let checks = []; let chkError = '';
      try { checks = await loadLessonChecksFor(student.id, 400, 'default', { includePractice: true }); if (!Array.isArray(checks)) checks = []; }
      catch (e) { chkError = e?.message || String(e); }
      const blankResults = {}; checks.forEach((c) => { const bt = c?.record?.blankTest || c?.summary?.blankTest; if (bt) blankResults[String(c.date)] = bt; });
      const fromRep = rowsFromReport(rep, blankResults);
      const have = new Set(fromRep.map((x) => `${x.date}|${x.name}`));
      const fromChk = rowsFromChecks(checks, have);
      const rows = [...fromRep, ...fromChk].sort((a, b) => b.date.localeCompare(a.date) || (b.sessionNumber || 0) - (a.sessionNumber || 0));
      if (alive) setData({ loading: false, rows, updatedAt, nRep: fromRep.length, nChk: fromChk.length, chkError: chkError || (checks.length === 0 ? '수업체크 기록이 0건으로 읽혔습니다' : '') });
    })();
    return () => { alive = false; };
  }, [student?.id, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = data.rows.filter((r) => type === 'all' || r.type === type);
  const groups = TYPES.map((t) => ({ type: t, rows: rows.filter((r) => r.type === t) })).filter((g) => g.rows.length);
  const stat = (rs) => { const sc = rs.map((r) => r.score).filter((x) => x != null); return { n: rs.length, avg: sc.length ? Math.round((sc.reduce((a, b) => a + b, 0) / sc.length) * 10) / 10 : null, best: sc.length ? Math.max(...sc) : null, last: rs[0] }; };
  const countsByType = TYPES.map((t) => [t, data.rows.filter((r) => r.type === t).length]).filter(([, n]) => n);

  const ScorePill = ({ r }) => (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
      <b style={{ color: scoreColor(r.score), fontSize: 15 }}>{r.score == null ? '—' : `${r.score}점`}</b>
      {r.total ? <span className="text-xs text-gray-500">{r.scoreOnly ? (r.stageText || '100점 만점') : `${r.correct ?? '?'}/${r.total}문항`}</span> : r.noScore ? <span className="text-xs text-gray-400">점수 미입력 · 결과만</span> : null}
    </span>
  );
  const Table = ({ rs, showType }) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-gray-500 border-b">
          <th className="py-2 pr-3 whitespace-nowrap">시험 날짜</th>{showType && <th className="py-2 pr-3 whitespace-nowrap">테스트</th>}<th className="py-2 pr-3">시험 범위</th><th className="py-2 pr-3 whitespace-nowrap">점수</th><th className="py-2 pr-3 whitespace-nowrap">결과</th><th className="py-2 pr-3 whitespace-nowrap">틀린 문항</th><th className="py-2 whitespace-nowrap">출처</th>
        </tr></thead>
        <tbody>
          {rs.map((r) => (
            <tr key={r.key} className="border-b border-gray-100 align-top">
              <td className="py-2 pr-3 whitespace-nowrap font-medium text-gray-800">{r.date}{r.sessionNumber ? <span className="text-xs text-gray-400"> · {r.sessionNumber}회차</span> : null}{r.sourceDate ? <div className="text-xs text-gray-400">원시험 {md(r.sourceDate)}</div> : null}</td>
              {showType && <td className="py-2 pr-3 whitespace-nowrap">{r.name}</td>}
              <td className="py-2 pr-3 text-gray-700">{r.scope || <span className="text-gray-300">—</span>}{r.difficulty ? <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">난이도 {r.difficulty}</span> : null}{r.nextScope ? <div className="text-xs text-blue-700 mt-0.5">📌 다음 범위: {r.nextScope}</div> : null}</td>
              <td className="py-2 pr-3 whitespace-nowrap"><ScorePill r={r} /></td>
              <td className="py-2 pr-3 whitespace-nowrap">{r.result === 'pass' ? <span className="text-xs font-bold text-green-700">통과 ✓</span> : r.result === 'partial' ? <span className="text-xs font-bold text-amber-600">부분통과</span> : r.result === 'retry' ? <span className="text-xs font-bold text-red-600">재시험</span> : <span className="text-gray-300">—</span>}</td>
              <td className="py-2 pr-3 text-xs text-gray-600" style={{ maxWidth: 220 }}>{r.wrong?.length ? r.wrong.join(', ') : <span className="text-gray-300">—</span>}</td>
              <td className="py-2 text-xs text-gray-500 whitespace-nowrap">{r.source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl shadow p-4">
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <h3 className="font-bold text-gray-800 text-lg">🧪 테스트 기록 <span className="text-sm font-normal text-gray-500">학생별 · 테스트별 — 시험 날짜 · 범위 · 점수 · 결과</span></h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">학습 보고서(채점판)와 수업체크에 저장된 시험을 모아서 보여 줍니다. 고치려면 그곳에서 고치세요.</span>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} disabled={!student || data.loading} className="px-3 py-1.5 bg-blue-500 text-white rounded-lg text-xs hover:bg-blue-600 disabled:opacity-50">🔄 새로고침</button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">반</label>
            <select value={cls} onChange={(e) => setCls(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm">
              <option value="all">전체 반</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">학생</label>
            <select value={sid} onChange={(e) => setSid(e.target.value)} className="w-full px-2 py-1.5 border rounded text-sm">
              <option value="">학생을 고르세요</option>
              {visible.map((s) => <option key={s.id} value={s.id}>{s.name}{s.grade ? ` · ${s.grade}` : ''}{s.className ? ` · ${s.className}` : ''}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">보기</label>
            <div className="flex gap-1">
              <button type="button" onClick={() => setView('byType')} className={`px-3 py-1.5 rounded text-sm border ${view === 'byType' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600'}`}>테스트별</button>
              <button type="button" onClick={() => setView('timeline')} className={`px-3 py-1.5 rounded text-sm border ${view === 'timeline' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600'}`}>날짜순 전체</button>
            </div>
          </div>
        </div>
        {student && countsByType.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            <button type="button" onClick={() => setType('all')} className={`px-2.5 py-1 rounded-full text-xs border ${type === 'all' ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-600'}`}>전체 {data.rows.length}</button>
            {countsByType.map(([t, n]) => (
              <button key={t} type="button" onClick={() => setType(type === t ? 'all' : t)} className={`px-2.5 py-1 rounded-full text-xs border ${type === t ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600'}`}>{t} {n}</button>
            ))}
          </div>
        )}
      </div>

      {!student ? (
        <div className="bg-white rounded-xl shadow p-10 text-center text-gray-500">학생을 고르면 그 학생의 모든 테스트가 종류별로 나옵니다.</div>
      ) : data.loading ? (
        <div className="bg-white rounded-xl shadow p-10 text-center text-blue-500 animate-pulse">⏳ {student.name} 학생의 시험 기록을 불러오는 중…</div>
      ) : !rows.length ? (
        <div className="bg-white rounded-xl shadow p-10 text-center text-gray-500">저장된 테스트가 없습니다.</div>
      ) : view === 'timeline' ? (
        <div className="bg-white rounded-xl shadow p-4">
          <div className="flex items-baseline justify-between flex-wrap gap-2 mb-2">
            <b className="text-gray-800">{student.name} · 전체 {rows.length}건</b>
            <span className="text-xs text-gray-400">최근 순</span>
          </div>
          <Table rs={rows} showType />
        </div>
      ) : (
        groups.map((g) => {
          const st = stat(g.rows);
          return (
            <div key={g.type} className="bg-white rounded-xl shadow p-4">
              <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                <div className="flex items-baseline gap-3">
                  <b className="text-gray-800 text-base">{g.type}</b>
                  <span className="text-xs text-gray-500">{st.n}회</span>
                </div>
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-gray-500">평균 <b style={{ color: scoreColor(st.avg) }}>{st.avg == null ? '—' : `${st.avg}점`}</b></span>
                  <span className="text-gray-500">최고 <b style={{ color: scoreColor(st.best) }}>{st.best == null ? '—' : `${st.best}점`}</b></span>
                  <span className="text-gray-500">최근 <b style={{ color: scoreColor(st.last?.score) }}>{st.last?.score == null ? '—' : `${st.last.score}점`}</b> <span className="text-xs text-gray-400">({st.last?.date})</span></span>
                </div>
              </div>
              {/* 점수 흐름 — 오래된 → 최근 */}
              {g.rows.length > 1 && (
                <div className="flex items-end gap-1 h-12 mb-3 px-1">
                  {[...g.rows].reverse().map((r) => (
                    <div key={r.key} title={`${r.date} · ${r.score == null ? '—' : r.score + '점'}${r.scope ? ' · ' + r.scope : ''}`} style={{ flex: 1, maxWidth: 28, height: `${Math.max(6, (r.score || 0))}%`, background: scoreColor(r.score), borderRadius: 3, opacity: 0.85 }} />
                  ))}
                </div>
              )}
              <Table rs={g.rows} showType={g.type === '기타' || g.type === '누적체킹테스트' || g.type === '일요모의고사'} />
            </div>
          );
        })
      )}
      {student && !data.loading && (
        <p className="text-xs text-gray-400 px-1">
          보고서 {data.nRep}건 · 수업체크 {data.nChk}건{data.chkError ? <span className="text-red-500"> · ⚠️ 수업체크 읽기: {data.chkError}</span> : ''} — 수업체크 시행일({LESSON_CHECK_LAUNCH}) 이후 수업체크에만 적힌 시험(백지·누적체킹·일요모의고사 등)은 '출처: 수업체크'로 표시됩니다. 방금 적은 점수가 안 보이면 🔄 새로고침을 누르세요.
        </p>
      )}
    </div>
  );
}
