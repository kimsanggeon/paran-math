// 📥 전체 학생 오답 가져오기 + 문제 DB 연결 (오답 노트 탭 — 학생 목록 화면)
//   1) 미리 계산: 학생마다 수업 기록을 읽어, 오답 노트에 새로 들어갈 오답 수를 센다 (아무것도 저장하지 않음)
//   2) 실행: 새 오답을 넣고, 바이블·쎈 계열 오답을 문제 DB 와 맞춰 유형·오개념(bank)을 붙인 뒤 한 번에 저장
//   · 학생 이름은 문제 DB 로 보내지 않는다 (교재·학기·쪽·번호만). 저장은 부모가 '그 순간의' 학생 목록에 합쳐서 한다.
import React, { useState } from 'react';
import { planImport } from './wrongNoteImport';
import { noteTextbookName, noteTerm, isBankSeries, matchWrongNotes, bankFieldFrom } from './problemBank';

const active = (s) => s && s.status !== 'withdrawn' && s.status !== 'transferred';
// 다시 맞춰 볼 오답: 아직 연결 안 된 것 + '교재 판 확인' 표시로 연결된 것 (문제 DB 가 판을 확인한 뒤 결과가 바뀔 수 있다)
const needsMatch = (n) => n.bank?.status !== '연결됨' || /판 확인/.test(String(n.bank?.matchNote || ''));

async function loadSessions(name) {
  try {
    const r = await window.storage.get(`report:${name}`, true);
    const d = r?.value ? JSON.parse(r.value) : null;
    return Array.isArray(d?.sessions) ? d.sessions : null;
  } catch (e) { return null; }
}

// onApply({ importsById: {studentId: [새 오답]}, bankByNoteId: {noteId: bank} })
export default function BulkWrongNoteSync({ students, onApply, disabled = false }) {
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const preview = async () => {
    setBusy('수업 기록을 읽는 중…'); setMsg(''); setPlan(null);
    const rows = [];
    const list = (students || []).filter(active);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      setBusy(`수업 기록을 읽는 중… (${i + 1}/${list.length})`);
      const sessions = await loadSessions(s.name);
      if (!sessions) { rows.push({ s, notes: [], skipped: 0, beforeCutoff: 0, noReport: true }); continue; }
      rows.push({ s, ...planImport(s, sessions) });
    }
    const linkable = rows.reduce((sum, r) => sum + [...(r.s.wrongNotes || []), ...r.notes]
      .filter((n) => needsMatch(n) && isBankSeries(noteTextbookName(n)) && (n.page || n.problemNumber)).length, 0);
    setPlan({ rows, linkable });
    setBusy('');
  };

  const run = async () => {
    if (!plan || busy) return;
    try {
      const importsById = {};
      plan.rows.forEach((r) => { if (r.notes.length) importsById[String(r.s.id)] = r.notes; });
      // 문제 DB 연결 대상 (기존 + 새 오답 중 아직 '연결됨'이 아닌 바이블·쎈 계열)
      const targets = [];
      plan.rows.forEach((r) => [...(r.s.wrongNotes || []), ...r.notes].forEach((n) => {
        if (!needsMatch(n) || !isBankSeries(noteTextbookName(n)) || !(n.page || n.problemNumber)) return;
        const t = noteTerm(n, r.s);
        targets.push({ id: n.id, term: t.term, guessed: t.guessed, q: { textbook: noteTextbookName(n), term: t.term, page: String(n.page || ''), number: String(n.problemNumber || '') } });
      }));
      const bankByNoteId = {};
      let linked = 0;
      for (let i = 0; i < targets.length; i += 400) {
        setBusy(`문제 DB 와 맞추는 중… (${Math.min(i + 400, targets.length)}/${targets.length})`);
        const chunk = targets.slice(i, i + 400);
        const res = await matchWrongNotes(chunk.map((t) => t.q));
        chunk.forEach((t, j) => { if (!res[j]) return; bankByNoteId[t.id] = bankFieldFrom(res[j], t.term, t.guessed); if (res[j].status === '연결됨') linked++; });
      }
      setBusy('저장하는 중…');
      await onApply({ importsById, bankByNoteId });
      const added = Object.values(importsById).reduce((s, a) => s + a.length, 0);
      setMsg(`✅ ${Object.keys(importsById).length}명에게 오답 ${added}개를 가져오고, ${targets.length}개를 문제 DB 와 맞춰 ${linked}개를 연결했습니다.`);
      setPlan(null);
    } catch (e) {
      setMsg(`⚠️ ${e?.message || e}`);
    } finally { setBusy(''); }
  };

  if (disabled) return null;
  const totals = plan && {
    students: plan.rows.filter((r) => r.notes.length).length,
    notes: plan.rows.reduce((s, r) => s + r.notes.length, 0),
    skipped: plan.rows.reduce((s, r) => s + r.skipped, 0),
    old: plan.rows.reduce((s, r) => s + r.beforeCutoff, 0),
    noReport: plan.rows.filter((r) => r.noReport).length,
  };
  return (
    <div className="bg-white rounded-xl shadow p-3 mb-3 text-sm space-y-2">
      {!plan && (
        <button onClick={preview} disabled={!!busy} className="px-3 py-2 bg-indigo-700 text-white rounded-lg font-bold disabled:opacity-50">
          {busy || '📥 전체 학생 오답 가져오기 + 문제 DB 연결'}
        </button>
      )}
      {plan && (
        <>
          <p className="font-bold">📥 미리 계산 결과 (아직 아무것도 저장하지 않았습니다)</p>
          <ul className="text-gray-700 space-y-0.5">
            <li>• 오답 노트에 새로 들어갈 오답: <b>{totals.notes}개</b> ({totals.students}명)</li>
            <li>• 지난 학기라 빼는 오답: {totals.old}개 · 용량 한도로 보류: {totals.skipped}개</li>
            <li>• 문제 DB 와 맞춰 볼 오답(바이블·쎈 계열): {plan.linkable}개</li>
            {totals.noReport > 0 && <li className="text-gray-400">• 수업 기록이 없는 학생 {totals.noReport}명은 건너뜁니다</li>}
          </ul>
          <details className="text-xs text-gray-600"><summary>학생별 보기</summary>
            <ul className="mt-1 max-h-40 overflow-y-auto">
              {plan.rows.filter((r) => r.notes.length || r.skipped).map((r) => <li key={r.s.id}>{r.s.name}: +{r.notes.length}{r.skipped ? ` (보류 ${r.skipped})` : ''}</li>)}
            </ul>
          </details>
          <div className="flex gap-2">
            <button onClick={run} disabled={!!busy} className="px-3 py-2 bg-red-600 text-white rounded-lg font-bold disabled:opacity-50">{busy || '실행'}</button>
            <button onClick={() => setPlan(null)} disabled={!!busy} className="px-3 py-2 bg-gray-200 rounded-lg">취소</button>
          </div>
        </>
      )}
      {msg && <p className="text-xs text-gray-800">{msg}</p>}
    </div>
  );
}
