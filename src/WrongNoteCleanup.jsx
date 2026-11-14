// 📅 지난 학기 오답 정리 (오답 노트 탭 — 학생 목록 화면)
//   학생마다 '정리 기준 학기'(wrongNoteCutoff = 지금 학년 + 지금 학기, 예 중1 → 'M1-2')를 저장하고,
//   그보다 앞 학기(지난 학년 포함)의 오답을 오답 노트에서 뺀다.
//   · 수업 기록은 건드리지 않는다. 대신 기준이 저장되어 있어, 수업 기록을 다시 저장해도 지난 학기 오답은 다시 들어오지 않는다.
//   · 학년·학기를 모르는 오답, 선행(윗 학년) 오답은 그대로 둔다.
import React, { useMemo, useState } from 'react';
import { defaultTermFor, isBeforeCutoff, termLabel } from './problemBank';

export function planCleanup(students, now = new Date()) {
  return (students || []).map((s) => {
    const cutoff = defaultTermFor(s, now);
    const remove = cutoff ? (s.wrongNotes || []).filter((n) => isBeforeCutoff(n, cutoff)).length : 0;
    return { id: s.id, grade: s.grade || '', cutoff, remove, already: s.wrongNoteCutoff === cutoff };
  });
}

// onApply(cutoffById) — 부모가 그 순간의 학생 목록에 반영해 저장
export default function WrongNoteCleanup({ students, onApply, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const plan = useMemo(() => planCleanup(students), [students]);
  const targets = plan.filter((p) => p.cutoff);
  const byGrade = targets.reduce((acc, p) => {
    const k = p.grade || '?';
    acc[k] = acc[k] || { students: 0, remove: 0, cutoff: p.cutoff };
    acc[k].students++; acc[k].remove += p.remove;
    return acc;
  }, {});
  const skipped = plan.length - targets.length;

  const run = async () => {
    if (busy) return;
    setBusy(true); setMsg('');
    try {
      const cutoffById = Object.fromEntries(targets.map((p) => [String(p.id), p.cutoff]));
      await onApply(cutoffById);
      setMsg(`✅ ${targets.length}명 정리 기준 저장, 오답 노트에서 ${targets.reduce((s, p) => s + p.remove, 0)}개를 뺐습니다.`);
      setOpen(false);
    } catch (e) {
      setMsg(`⚠️ 정리하지 못했습니다: ${e?.message || e}`);
    } finally { setBusy(false); }
  };

  if (disabled) return null;
  return (
    <div className="bg-white rounded-xl shadow p-3 mb-3">
      {!open ? (
        <button onClick={() => { setOpen(true); setMsg(''); }} className="px-3 py-2 bg-slate-700 text-white rounded-lg text-sm font-bold">
          📅 지난 학기 오답 정리
        </button>
      ) : (
        <div className="space-y-2 text-sm">
          <p className="font-bold">📅 지난 학기 오답 정리 — 학생별 '지금 학년·학기'보다 앞선 오답을 오답 노트에서 뺍니다</p>
          <ul className="text-gray-700 space-y-0.5">
            {Object.entries(byGrade).sort().map(([g, v]) => (
              <li key={g}>• {g} {v.students}명 — {termLabel(v.cutoff)}부터 남김 (지금 오답 노트에서 빠질 것 {v.remove}개)</li>
            ))}
            {skipped > 0 && <li className="text-gray-400">• 학년 정보가 없는 {skipped}명은 건너뜁니다</li>}
          </ul>
          <p className="text-xs text-gray-500">수업 기록은 그대로 둡니다. 기준이 저장되어, 수업 기록을 다시 저장해도 지난 학기 오답은 다시 들어오지 않습니다. 선행(윗 학년)·학년 모르는 오답은 남깁니다.</p>
          <div className="flex gap-2">
            <button onClick={run} disabled={busy} className="px-3 py-2 bg-red-600 text-white rounded-lg font-bold disabled:opacity-50">
              {busy ? '정리 중…' : '정리 실행'}
            </button>
            <button onClick={() => setOpen(false)} disabled={busy} className="px-3 py-2 bg-gray-200 rounded-lg">취소</button>
          </div>
        </div>
      )}
      {msg && <p className="text-xs text-gray-700 mt-1">{msg}</p>}
    </div>
  );
}
