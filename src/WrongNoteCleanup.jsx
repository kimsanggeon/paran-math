// 📅 지난 학기 오답 정리 (오답 노트 탭 — 학생 목록 화면)
//   학생마다 '정리 기준 학기'(wrongNoteCutoff = 지금 학년 + 지금 학기, 예 중1 → 'M1-2')를 저장하고,
//   그보다 앞 학기(지난 학년 포함)의 오답을 오답 노트에서 뺀다.
//   · 수업 기록은 건드리지 않는다. 대신 기준이 저장되어 있어, 수업 기록을 다시 저장해도 지난 학기 오답은 다시 들어오지 않는다.
//   · 학년·학기를 모르는 오답, 선행(윗 학년) 오답은 그대로 둔다.
import React, { useMemo, useState } from 'react';
import { defaultTermFor, isBeforeCutoff, termLabel } from './problemBank';

// 기준 학기가 시작하는 날 (1학기 3/1, 2학기 8/1) — 학년·학기 칸이 없는 옛 기록은 날짜로 판단
const termStart = (cutoff, now = new Date()) => {
  const sem = String(cutoff || '').slice(-1);
  const y = now.getFullYear() - (sem === '2' && now.getMonth() < 2 ? 1 : 0);
  return sem === '1' ? `${y}-03-01` : sem === '2' ? `${y}-08-01` : '';
};

// 🗂️ 옛 '오답 문제 은행'(paran:wrongProblems, 전 학생 한 덩어리 · 1MB 한도) 정리 대상 고르기
//   빼는 것: 퇴원·관이동·없는 학생의 문제, 정리 기준보다 앞 학기의 문제 (학기 칸이 없으면 기준 학기 시작일 이전 기록)
//   이 은행의 문제는 수업 기록에 원본이 남아 있고, 학생 복습 화면은 수업 기록·오답 노트에서도 다시 만든다.
export function pruneBank(list, { cutoffById, allStudents, now = new Date() }) {
  const byId = new Map((allStudents || []).map((s) => [String(s.id), s]));
  const kept = [], removed = { gone: 0, old: 0 };
  (list || []).forEach((p) => {
    const s = byId.get(String(p?.studentId));
    if (!s || s.status === 'withdrawn' || s.status === 'transferred') { removed.gone++; return; }
    const c = cutoffById[String(s.id)] || s.wrongNoteCutoff;
    if (c) {
      const dated = !(p.grade && p.semester) && String(p.sessionDate || p.date || '') < termStart(c, now);
      if (isBeforeCutoff(p, c) || dated) { removed.old++; return; }
    }
    kept.push(p);
  });
  return { kept, removed };
}

export function planCleanup(students, now = new Date()) {
  return (students || []).map((s) => {
    const cutoff = defaultTermFor(s, now);
    const remove = cutoff ? (s.wrongNotes || []).filter((n) => isBeforeCutoff(n, cutoff)).length : 0;
    return { id: s.id, grade: s.grade || '', cutoff, remove, already: s.wrongNoteCutoff === cutoff };
  });
}

// 옛 오답 은행 정리 실행 — 전체 학생 목록(window.__paranStudents)이 있을 때만 (선생님 화면은 자기 반 학생만 보이므로)
async function cleanBank(cutoffById) {
  const allStudents = typeof window !== 'undefined' ? window.__paranStudents : null;
  if (!window.storage || !Array.isArray(allStudents) || !allStudents.length) return '';
  const r = await window.storage.get('paran:wrongProblems', true);
  const list = r?.value ? JSON.parse(r.value) : [];
  if (!Array.isArray(list) || !list.length) return '';
  const { kept, removed } = pruneBank(list, { cutoffById, allStudents });
  if (kept.length === list.length) return '';
  const text = JSON.stringify(kept);
  await window.storage.set('paran:wrongProblems', text, true);
  try { localStorage.setItem('paran:wrongProblems', text); } catch (e) { /* 기기 저장 공간 부족은 무시 */ }
  return ` · 옛 오답 은행 ${list.length}개 → ${kept.length}개 (퇴원·관이동 ${removed.gone}, 지난 학기 ${removed.old})`;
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
      let bankMsg = '';
      try { bankMsg = await cleanBank(cutoffById); } catch (e) { bankMsg = ` · 옛 오답 은행 정리 실패(${e?.message || e})`; }
      setMsg(`✅ ${targets.length}명 정리 기준 저장, 오답 노트에서 ${targets.reduce((s, p) => s + p.remove, 0)}개를 뺐습니다.${bankMsg}`);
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
            <li>• 옛 '오답 문제 은행'에서도 퇴원·관이동 학생과 지난 학기 문제를 뺍니다 (원장 화면에서만)</li>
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
