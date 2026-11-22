// 📚 오답 노트 ↔ 문제 DB 연결 화면 조각 (WrongNotesTab 에서 쓴다)
//   · TermSelect      — 오답 입력 창의 '교재 학년·학기' 선택 (term: 'M1-2')
//   · BankLinkButton  — 선택한 학생의 교재 오답을 문제 DB 와 맞춰 각 항목의 `bank` 필드에 저장
//   · BankBadge       — 오답 카드에 맞춘 결과(유형·오개념) 표시
import React, { useRef, useState } from 'react';
import { TERM_OPTIONS, termLabel, noteTerm, noteTextbookName, isBankSeries, matchWrongNotes, bankFieldFrom } from './problemBank';

export function TermSelect({ value, onChange, className = '' }) {
  return (
    <div className={className}>
      <label className="block text-sm font-medium mb-1">교재 학년·학기 <span className="text-xs text-gray-400 font-normal">(문제 DB 연결용)</span></label>
      <select value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-full p-2 border rounded-lg">
        <option value="">모름</option>
        {TERM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// onApply(bankById) — 부모가 '그 순간의' 학생 목록에 반영해 저장한다 (기다리는 사이 바뀐 내용을 덮지 않도록)
export function BankLinkButton({ student, notes, onApply, disabled = false }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const applyRef = useRef(onApply);
  applyRef.current = onApply;

  const targets = (notes || []).filter((n) => n?.id && isBankSeries(noteTextbookName(n)) && (n.page || n.problemNumber));

  const run = async () => {
    if (busy || !targets.length) return;
    // 아직 연결 안 된 것을 먼저, 한 번에 400개까지
    const ordered = [...targets.filter((n) => n.bank?.status !== '연결됨'), ...targets.filter((n) => n.bank?.status === '연결됨')].slice(0, 400);
    const metas = ordered.map((n) => noteTerm(n, student));
    setBusy(true); setMsg('');
    try {
      const results = await matchWrongNotes(ordered.map((n, i) => ({
        textbook: noteTextbookName(n), term: metas[i].term, page: String(n.page || ''), number: String(n.problemNumber || ''),
      })));
      const bankById = {};
      const count = {};
      ordered.forEach((n, i) => {
        const r = results[i];
        if (!r) return;
        bankById[n.id] = bankFieldFrom(r, metas[i].term, metas[i].guessed);
        count[r.status] = (count[r.status] || 0) + 1;
      });
      await applyRef.current(bankById);
      const linked = count['연결됨'] || 0;
      const rest = Object.entries(count).filter(([k]) => k !== '연결됨').map(([k, v]) => `${k} ${v}`).join(' · ');
      setMsg(`✅ ${ordered.length}개 중 ${linked}개 연결${rest ? ` (${rest})` : ''}`);
    } catch (e) {
      setMsg(`⚠️ ${e.message || e}`);
    } finally { setBusy(false); }
  };

  return (
    <div className="bg-white rounded-xl shadow p-3 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <button
          onClick={run}
          disabled={disabled || busy || !targets.length}
          className="px-3 py-2 bg-teal-600 text-white rounded-lg text-sm font-bold disabled:opacity-40"
        >
          {busy ? '문제 DB 확인 중…' : '🧩 문제 DB 와 연결'}
        </button>
        <span className="text-xs text-gray-500">바이블·쎈 계열 오답 {targets.length}개 → 유형·오개념 찾기</span>
      </div>
      {msg && <p className="text-xs text-gray-700">{msg}</p>}
      <p className="text-[11px] text-gray-400">학생 이름은 보내지 않고 교재·학기·쪽·번호만 보냅니다.</p>
    </div>
  );
}

export function BankBadge({ note }) {
  const b = note?.bank;
  if (!b || b.status === '교재없음') return null;
  if (b.status !== '연결됨') {
    return <span className="px-2 py-0.5 bg-gray-100 text-gray-500 rounded text-xs" title={termLabel(b.term)}>문제DB: {b.status}</span>;
  }
  const mis = (b.misconceptions || []).map((m) => m.name).filter(Boolean);
  return (
    <span className="inline-flex flex-wrap gap-1 items-center">
      <span className="px-2 py-0.5 bg-teal-100 text-teal-800 rounded text-xs" title={`${termLabel(b.term)}${b.termGuessed ? ' (추정)' : ''} · 문항 #${b.itemId ?? '-'}`}>
        🧩 {b.typeName || '유형 미지정'}
      </span>
      {mis.slice(0, 2).map((m) => <span key={m} className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded text-xs">⚠ {m}</span>)}
      {/판 확인/.test(String(b.matchNote || '')) && (
        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-xs" title={b.matchNote}>📘 판 확인</span>
      )}
    </span>
  );
}
