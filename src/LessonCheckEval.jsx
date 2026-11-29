// ─────────────────────────────────────────────────────────────
// 🧾 학습 평가 — 수업체크(paran-check) 기록에서 자동 산출 (학습 보고서 편집 화면)
//   예전엔 선생님이 보고서에서 이해도·태도·집중력·문제해결력·끈기·과제를 1~5로 따로 눌렀다.
//   이제 그 값은 수업체크 앱의 입실 체크·수업 중·마무리 기록에서 계산해 회차에 자동으로 넣는다.
//   (몰입의 탑 태도 점수·보고서 출력물은 회차의 같은 필드를 계속 읽으므로 그대로 동작)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { subscribeLessonChecksFor, loadMakeupStatus, recordMakeupCredit, LESSON_CHECK_LAUNCH } from './firebase';
import { noClassInfo } from './holidays';
import { lcLists, lessonItemText, homeworkItemText, lcTestList, LC_PLAN_ITEMS } from './lessonContentSync';

const clamp5 = (n) => Math.max(1, Math.min(5, Math.round(n)));

// 수업체크 요약(summary) + 원본(record) → 보고서 1~5 평가값
export function evalFromLessonCheck(row) {
  const s = row?.summary || {};
  const r = row?.record || {};
  const out = {};
  const why = {};
  // 이해도 ← 마무리 '이해도' (상·중·하)
  const u = s.understanding || r.understanding;
  if (u) { out.understanding = u === 'high' ? 5 : u === 'mid' ? 3 : 2; why.understanding = `마무리 이해도 ${u === 'high' ? '상' : u === 'mid' ? '중' : '하'}`; }
  // 태도 ← 교정 행동 횟수 (휴대폰·딴짓·졸음·자리이탈)
  const neg = Number(s.negative) || 0;
  // 원장 기준(2026-09-25): 0회 5 · 1회 4 · 2회 3 · 3회 -1 · 4회 -2 · 5회 이상 -3
  out.attitude = neg === 0 ? 5 : neg === 1 ? 4 : neg === 2 ? 3 : neg === 3 ? -1 : neg === 4 ? -2 : -3;
  why.attitude = neg === 0 ? '교정 행동 없음' : `교정 행동 ${neg}회`;
  // 집중력 ← 몰입도 1~5
  if (s.focus) { out.concentration = clamp5(s.focus); why.concentration = `몰입도 ${s.focus}/5`; }
  // 문제해결력 ← 문제풀이 정답률
  if (s.accuracyPct != null) {
    const p = Number(s.accuracyPct);
    out.problemSolving = p >= 90 ? 5 : p >= 75 ? 4 : p >= 60 ? 3 : p >= 40 ? 2 : 1;
    why.problemSolving = `정답률 ${p}%`;
  }
  // 끈기 ← 오답 수정·오답노트 풀이 완료율 (+ 질문·발표)
  const fixT = Number(s.fixTotal) || 0, fixD = Math.min(Number(s.fixDone) || 0, fixT);
  const solT = Number(s.wrongNoteSolve?.total) || 0, solD = Math.min(Number(s.wrongNoteSolve?.done) || 0, solT);
  const tot = fixT + solT;
  if (tot > 0) {
    const ratio = (fixD + solD) / tot;
    out.persistence = ratio >= 1 ? 5 : ratio >= 0.7 ? 4 : ratio >= 0.4 ? 3 : ratio > 0 ? 2 : 1;
    why.persistence = `오답 수정·풀이 ${fixD + solD}/${tot}개 완료`;
  } else if (Number(s.positive) > 0) { out.persistence = 4; why.persistence = `질문·발표 ${s.positive}회`; }
  // 과제 ← 입실 체크 '숙제'
  const hw = s.homework;
  if (s.homeworkExempt) {
    // 🎫 숙제 면제권 — 과제 평가에서 제외 (과제 없음으로 처리해 벌점·보상 모두 없음)
    out.hasHomework = false; out.homework = 0; why.homework = '숙제 면제권 사용 (평가 제외)';
  } else if (hw) {
    out.hasHomework = true;
    // 원장 기준(2026-09-25): 완료 5 · 약간 미완료 4 · 일부 완료 +1 · 미완료·미지참 -1
    out.homework = hw === 'done' ? 5 : hw === 'mostly' ? 4 : hw === 'partial' ? 1 : -1;
    const lab = s.homeworkLabel || ({ done: '완료', mostly: '80% 완료', partial: '일부 완료', undone: '미완료', missing: '미지참' }[hw] || hw);
    const hp = Number(s.homeworkPercent);
    why.homework = `숙제 ${lab}${hp > 0 && hp < 100 ? ` (${100 - hp}% 안 함)` : ''}${s.process ? ` · 풀이과정 ${{ enough: '충분', weak: '약간 미흡', poor: '많이 미흡' }[s.process] || s.process}` : ''}`;
  }
  return { values: out, why };
}

const FIELDS = [
  ['understanding', '이해도'], ['attitude', '태도'], ['concentration', '집중력'],
  ['problemSolving', '문제해결력'], ['persistence', '끈기'], ['homework', '과제'],
];
const color = (n) => (n < 0 ? '#991b1b' : n >= 5 ? '#2563eb' : n >= 4 ? '#22c55e' : n >= 3 ? '#eab308' : n >= 2 ? '#f97316' : '#ef4444');

// studentId · date: 이 회차. session: 현재 회차 값. onApply(fields): 회차에 반영
export default function LessonCheckEval({ studentId, date, session, onApply, onSyncRows, readOnly, teacherName = '' }) {
  const [rows, setRows] = useState(null);
  const [mk, setMk] = useState(null); // 보충 현황
  const [mkBusy, setMkBusy] = useState(false);
  const reloadMk = () => { if (studentId) loadMakeupStatus(studentId).then(setMk); };
  useEffect(() => { setMk(null); reloadMk(); }, [studentId]); // eslint-disable-line
  const creditMk = async (type) => {
    if (!mk || !mk.left) return;
    const label = type === 'waive' ? '감면' : '보충 완료';
    const v = window.prompt(`${label}할 시간(분)을 입력하세요 — 남은 보충 ${mk.left}분`, String(type === 'waive' ? Math.min(mk.left, 10) : mk.left));
    const n = Math.min(mk.left, Math.max(0, Math.round(Number(v) || 0)));
    if (!n) return;
    let reason = '';
    if (type === 'waive') {
      reason = window.prompt('감면 사유를 입력하세요 (예: 병결 확인, 학교 행사) — 학부모 화면에 감면으로 표시됩니다', '') || '';
      if (!reason.trim()) { alert('감면 사유를 입력해야 처리됩니다.'); return; }
    }
    setMkBusy(true);
    try { await recordMakeupCredit(studentId, n, type, reason.trim(), teacherName); reloadMk(); }
    catch (e) { alert('저장하지 못했습니다: ' + (e?.message || e)); }
    setMkBusy(false);
  };
  useEffect(() => {
    let alive = true;
    // ⚠️ 학생을 바꾸면 먼저 비운다. 예전엔 새 학생의 기록을 받아 오는 사이 '이전 학생의 기록'이 남아 있어서,
    //    그 기록의 수업 내용·숙제·시험·평가가 새 학생의 회차에 들어갔다 (2026-10-08 조유빈·박건영 회차에 다른 학생 과제가 섞인 원인).
    setRows(null);
    if (!studentId) { setRows([]); return undefined; }
    // 🔄 실시간 — 수업체크에서 고치는 즉시 이 화면의 회차(학습 내용·과제·시험·평가)에 반영된다
    const unsub = subscribeLessonChecksFor(studentId, (r) => { if (alive) setRows(r); });
    return () => { alive = false; unsub(); };
  }, [studentId]);
  const row = useMemo(() => (rows || []).find((x) => x.date === date) || null, [rows, date]);
  const derived = useMemo(() => (row ? evalFromLessonCheck(row) : null), [row]);
  // 🧪 시행일(10/1) 이전 연습 기록 — 값은 보여 주되 회차에 자동 반영하지 않는다 (몰입의 탑에 영향 없음)
  const practice = !!row && String(row.date) < LESSON_CHECK_LAUNCH;
  const wnPatch = () => {
    const w = row?.summary?.wrongNoteWrite, s = row?.summary?.wrongNoteSolve;
    const out = {};
    if (w && (w.total || w.done)) out.lcWrongNoteWrite = { total: Number(w.total) || 0, done: Number(w.done) || 0 };
    if (s && (s.total || s.done)) out.lcWrongNoteSolve = { total: Number(s.total) || 0, done: Number(s.done) || 0 };
    return out;
  };
  const applyNow = () => {
    if (!derived || readOnly || !onApply) return;
    const patch = {};
    Object.entries(wnPatch()).forEach(([k, v]) => { if (JSON.stringify(session?.[k]) !== JSON.stringify(v)) patch[k] = v; });
    Object.entries(derived.values).forEach(([k, v]) => { if (session?.[k] !== v) patch[k] = v; });
    if (session?.evalSource !== 'lessonCheck') patch.evalSource = 'lessonCheck';
    if (Object.keys(patch).length) onApply(patch);
  };

  // 기록이 있으면 회차에 자동 반영 (값이 다를 때만 — 저장 버튼은 선생님이 누름)
  useEffect(() => {
    if (!derived || readOnly || !onApply || practice) return;
    const patch = {};
    Object.entries(wnPatch()).forEach(([k, v]) => { if (JSON.stringify(session?.[k]) !== JSON.stringify(v)) patch[k] = v; });
    Object.entries(derived.values).forEach(([k, v]) => { if (session?.[k] !== v) patch[k] = v; });
    if (session?.evalSource !== 'lessonCheck') patch.evalSource = 'lessonCheck';
    if (Object.keys(patch).length) onApply(patch);
  }, [derived]); // eslint-disable-line

  // 📖 수업체크 마무리의 '오늘 수업(단원·페이지)'·'숙제 내용'을 이 회차의 학습 내용·과제로 가져온다.
  //    무엇을 이미 가져왔는지는 회차의 lcSynced 에 남겨, 값이 바뀌었을 때만 다시 맞춘다 (선생님이 지운 항목을 되살리지 않는다).
  const lc = useMemo(() => (row ? lcLists(row.record) : null), [row]);
  const lcLessonLabel = lc ? lc.lessons.map(lessonItemText).join(' / ') : '';
  const lcHomework = lc ? lc.homeworks.map(homeworkItemText).join(' / ') : '';
  // 📖🧪 기록이 도착하면 이 학생의 '모든 회차'에 반영한다 (예전엔 지금 보는 회차만 — 다른 회차는 열어야 채워졌다)
  //    시행일 이전 연습 기록은 넣지 않는다.
  const lcTests = useMemo(() => (row ? lcTestList(row) : []), [row]);
  useEffect(() => {
    if (!rows || readOnly || !onSyncRows) return;
    const live = rows.filter((r) => String(r.date) >= LESSON_CHECK_LAUNCH);
    if (live.length) onSyncRows(live);
  }, [rows]); // eslint-disable-line

  return (
    <div className="p-3 rounded-lg border" style={{ borderColor: '#d9dfea', background: '#f8f9fc' }}>
      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
        <span className="text-xs font-bold" style={{ color: '#13284b' }}>🧾 학습 평가 — 수업체크 자동 연동{noClassInfo(date) ? <span style={{ color: '#c0443c' }}> · 🎌 {noClassInfo(date).name} (수업 없는 날)</span> : null}</span>
        <span className="text-[11px] text-gray-500">
          {rows === null ? '수업체크 기록 확인 중…' : row ? (practice ? `🧪 ${date} 연습 기록 — 미리보기 (10월 1일부터 자동 반영)` : `${date} 수업체크 기록에서 계산 · 자동 반영됨`) : `${date || '이 날짜'}에 수업체크 기록이 없습니다 — 수업체크 앱에서 체크하면 자동으로 채워집니다`}
          {practice && !readOnly && onApply && (
            <button type="button" onClick={applyNow} className="ml-2 px-2 py-0.5 rounded border text-[11px] font-bold" style={{ borderColor: '#c6a969', color: '#8a6f3a', background: '#fff' }}>이 값으로 반영</button>
          )}
        </span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
        {FIELDS.map(([k, label]) => {
          const v = derived?.values?.[k] ?? (row ? null : session?.[k]);
          const w = derived?.why?.[k];
          return (
            <div key={k} className="flex items-center gap-2 bg-white rounded-lg px-2.5 py-2 border" style={{ borderColor: '#e6e9f0' }}>
              <span className="text-xs text-gray-600 w-16 shrink-0">{label}</span>
              <span className="w-7 h-7 rounded-md text-white text-xs font-bold flex items-center justify-center shrink-0" style={{ background: v != null && v !== 0 ? color(v) : '#cbd5e1' }}>{v != null && v !== 0 ? (v > 0 ? v : v) : '—'}</span>
              <span className="text-[11px] text-gray-400 leading-tight">{w || (row ? '기록 없음' : '')}</span>
            </div>
          );
        })}
      </div>
      {row && (lcLessonLabel || lcHomework) && (
        <div className="mt-2 text-[11.5px] px-2 py-1.5 rounded-lg bg-white border flex gap-3 flex-wrap" style={{ borderColor: '#e6e9f0', color: '#3d4a63' }}>
          {lcLessonLabel && <span><b style={{ color: '#13284b' }}>📖 오늘 수업</b> {lcLessonLabel}</span>}
          {lcHomework && <span><b style={{ color: '#13284b' }}>📋 숙제</b> {lcHomework}</span>}
          {!practice && <span className="text-gray-400">수업체크와 연동 — 여기서 고쳐 저장하면 수업체크에도 반영됩니다</span>}
        </div>
      )}
      {/* 📓 이 회차 오답노트 (수업체크) */}
      {row && (row.summary?.wrongNoteWrite?.total > 0 || row.summary?.wrongNoteSolve?.total > 0) && (
        <div className="mt-2 text-[11.5px] px-2 py-1.5 rounded-lg bg-white border flex gap-3 flex-wrap" style={{ borderColor: '#e6e9f0', color: '#3d4a63' }}>
          <b style={{ color: '#13284b' }}>📓 오답노트</b>
          {row.summary?.wrongNoteWrite?.total > 0 && <span>작성 {Math.min(row.summary.wrongNoteWrite.done || 0, row.summary.wrongNoteWrite.total)}/{row.summary.wrongNoteWrite.total}개</span>}
          {row.summary?.wrongNoteSolve?.total > 0 && <span>다시 풀기 {Math.min(row.summary.wrongNoteSolve.done || 0, row.summary.wrongNoteSolve.total)}/{row.summary.wrongNoteSolve.total}개</span>}
          {mk?.wn && <span className="text-gray-400">누적 작성 {mk.wn.write}개 · 풀기 {mk.wn.solve}개</span>}
        </div>
      )}
      {/* ⏳ 보충 현황 (수업체크 누적) — 보충 완료·감면 처리 */}
      {mk && mk.total > 0 && (
        <div className="mt-2 px-2 py-1.5 rounded-lg bg-white border" style={{ borderColor: mk.left >= 60 ? '#f3c2bf' : '#e6e9f0' }}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11.5px]" style={{ color: mk.left >= 60 ? '#c0443c' : '#3d4a63' }}>
              <b>⏳ 남은 보충 {mk.left}분</b>{mk.left >= 60 ? ' · 보충 수업 확정' : ''} <span className="text-gray-400">누적 {mk.total} · 완료 {mk.done} · 감면 {mk.waived}분 (최근 8주)</span>
            </span>
            {!readOnly && mk.left > 0 && (
              <span className="flex gap-1">
                <button type="button" disabled={mkBusy} onClick={() => creditMk('done')} className="px-2 py-0.5 rounded border text-[11px] font-bold" style={{ borderColor: '#2b8765', color: '#2b8765' }}>보충 완료</button>
                <button type="button" disabled={mkBusy} onClick={() => creditMk('waive')} className="px-2 py-0.5 rounded border text-[11px] font-bold" style={{ borderColor: '#b97d12', color: '#b97d12' }}>감면…</button>
              </span>
            )}
          </div>
          {mk.history.length > 0 && (
            <div className="text-[10.5px] text-gray-400 mt-1">
              최근 처리: {mk.history.slice(0, 3).map(h => `${String(h.at).slice(5, 10).replace('-', '/')} ${h.type === 'waive' ? '감면' : '완료'} ${h.min}분${h.reason ? `(${h.reason})` : ''}${h.by ? ` · ${h.by}` : ''}`).join(' / ')}
            </div>
          )}
        </div>
      )}
      {row && lcTests.length > 0 && (
        <div className="mt-2 p-2 rounded-lg bg-white border" style={{ borderColor: '#e6e9f0' }}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold" style={{ color: '#13284b' }}>📝 수업체크 테스트 점수</span>
            <span className="text-[11px] text-gray-400">{practice ? '연습 기록 — 미리보기' : '보고서 시험 목록에 자동으로 들어갑니다 (오답 테스트는 제외)'}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {lcTests.map(t => (
              <span key={t.k} className="text-[11px] px-2 py-0.5 rounded-full border" style={{ borderColor: '#d9dfea', color: '#3d4a63' }}>
                {t.type} {t.scoreOnly ? '' : `${t.correct}/${t.total} · `}{t.score}점{t.difficulty ? ` · ${t.difficulty}` : ''}{t.result === 'pass' ? ' · 통과' : t.result === 'retry' ? ' · 재시험' : ''}{t.scope ? ` · 범위 ${t.scope}` : ''}{(session?.tests || []).some(x => x.fromLessonCheck && x.lcKey === t.lcKey) ? ' ✓' : ''}
              </span>
            ))}
          </div>
          <p className="text-[10.5px] text-gray-400 mt-1">일일·주간·월말·성취도 점수는 몰입의 탑에 자동 반영됩니다{practice ? ' (10월 1일 기록부터)' : ''}. 같은 날 보고서 채점판(문항별 O/X)에 같은 시험이 있으면 채점판 결과를 우선합니다.</p>
        </div>
      )}
      {row && (
        <p className="text-[11px] text-gray-400 mt-2">
          기준: 태도=교정 행동 0회 5 · 1회 4 · 2회 3 · 3회 −1 · 4회 −2 · 5회↑ −3 / 집중력=몰입도 / 문제해결력=정답률 90·75·60·40% / 끈기=오답 수정·풀이 완료율 / 과제=완료 5 · 약간 4 · 일부 +1 · 미완료·미지참 −1 / 이해도=마무리 상·중·하
        </p>
      )}
    </div>
  );
}

// 📌 다음 수업 예고 — 보고서에서도 고친다 (수업체크와 '나중에 고친 쪽 우선'으로 양방향 연동)
export function NextPlanEditor({ value, onChange, readOnly, defaultDate = '' }) {
  const v = value || { date: '', items: {} };
  const set = (next) => { if (!readOnly && onChange) onChange({ ...next, at: Date.now() }); };
  const toggle = (k) => {
    const on = !v.items?.[k]?.on;
    set({ date: v.date || (on ? defaultDate : v.date), items: { ...(v.items || {}), [k]: { ...(v.items?.[k] || {}), on } } });
  };
  const anyOn = LC_PLAN_ITEMS.some((p) => v.items?.[p.k]?.on);
  return (
    <div className="mt-2 p-2 rounded-lg bg-white border" style={{ borderColor: '#e6e9f0' }}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold" style={{ color: '#13284b' }}>📌 다음 수업 예고</span>
        <span className="text-[11px] text-gray-400">수업체크 마무리와 연동 — 그날 수업체크 카드에 띠로 표시됩니다</span>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-1.5">
        {LC_PLAN_ITEMS.map((p) => {
          const on = !!v.items?.[p.k]?.on;
          return (
            <button key={p.k} type="button" disabled={readOnly} onClick={() => toggle(p.k)}
              className={`px-2 py-1 rounded-md border text-xs ${on ? 'bg-blue-600 border-blue-600 text-white font-semibold' : 'bg-white border-gray-300 text-gray-600'}`}>{p.label}</button>
          );
        })}
      </div>
      {anyOn && (
        <div className="flex flex-wrap gap-2 mt-2 items-center">
          <label className="text-[11px] text-gray-500 flex items-center gap-1">날짜
            <input type="date" value={v.date || ''} disabled={readOnly} onChange={(e) => set({ ...v, date: e.target.value })} className="p-1 border rounded text-xs" />
          </label>
        </div>
      )}
      {anyOn && LC_PLAN_ITEMS.filter((p) => v.items?.[p.k]?.on).map((p) => (
        <div key={p.k} className="flex flex-wrap gap-2 mt-1.5 items-center">
          <span className="text-[11px] font-semibold w-16" style={{ color: '#13284b' }}>{p.label}</span>
          <input type="text" disabled={readOnly} value={v.items[p.k].scope || ''} placeholder={`${p.label} 범위`}
            onChange={(e) => set({ ...v, items: { ...v.items, [p.k]: { ...v.items[p.k], scope: e.target.value } } })}
            className="p-1 border rounded text-xs min-w-32 flex-1" />
          {/* 📅 항목별 날짜 — 비우면 위 날짜와 같은 날 (2026-10-21: 백지테스트와 다른 날 보는 시험을 따로 예고) */}
          <input type="date" disabled={readOnly} value={v.items[p.k].date || ''} title="이 항목만 다른 날짜에 실시할 때 — 비우면 위 날짜"
            onChange={(e) => set({ ...v, items: { ...v.items, [p.k]: { ...v.items[p.k], date: e.target.value } } })}
            className="p-1 border rounded text-xs" />
          <span className="text-[11px] text-gray-400">{v.items[p.k].date && v.items[p.k].date !== v.date ? `${v.items[p.k].date.slice(5).replace('-', '/')} 실시` : '같은 날'}</span>
        </div>
      ))}
    </div>
  );
}
