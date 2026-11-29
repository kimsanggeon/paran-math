// 📝 쌍둥이 문제 워드 시험지 만들기 (오답 노트 탭 → 학생 선택 → '워드 시험지 만들기')
//   1) 고른 교재·기간의 오답 중 문제 DB 와 '연결됨'인 것의 유형·오개념을 서버로 보낸다 (학생 정보 없음)
//   2) 서버가 같은 오개념·유형의 창작 문항(쌍둥이)을 돌려준다
//   3) 각 쌍둥이 문제 위에 '원래 틀린 문제'의 교재·쪽·번호를 붙여 워드(.docx)로 내려받는다 (표지 10종 중 선택)
//   · 시중 교재 원문은 싣지 않는다. 낸 쌍둥이 문항 번호는 학생 기록(twinSheets)에 남겨 다음에 겹치지 않게 한다.
import React, { useMemo, useState } from 'react';
import { noteTextbookName, noteTerm, isBankSeries, matchWrongNotes, fetchTwins, currentSemesterNo } from './problemBank';
import { COVER_STYLES } from './examDocx.meta';

const isTest = (n) => n?.textbook === '시험' || n?.source === 'test';
const num = (v) => { const m = String(v ?? '').match(/\d+/); return m ? Number(m[0]) : 99999; };
const noteDate = (n) => String(n.sessionDate || n.createdAt || '').slice(0, 10);
const LEVEL = { 초: '초등학교', 중: '중학교', 고: '고등학교' };

export function sortNotes(list) {
  return [...list].sort((a, b) => (noteTextbookName(a) || '').localeCompare(noteTextbookName(b) || '')
    || num(a.page) - num(b.page) || num(a.problemNumber) - num(b.problemNumber));
}

// 원래 문제의 쪽: 문제 DB 가 실제로 연결한 쪽이 있으면 그 쪽 (숫자만 비교 — 'p.25'·'25쪽' 같은 표기 차이는 학생 기록 유지)
export function actualPage(n) {
  // '교재 판 확인'(쎈: 적힌 쪽과 크게 달라 번호로만 연결) — 학생 책 판이 다를 수 있으니 학생이 적은 쪽을 그대로 쓴다
  const real = n?.bank?.status === '연결됨' && !/판 확인/.test(String(n.bank.matchNote || '')) ? n.bank.page : null;
  const mine = Number(String(n?.page ?? '').match(/\d+/)?.[0]);
  return real != null && Number(real) !== mine ? String(real) : n?.page;
}

// 쌍둥이를 찾을 수 있는 오답 = 문제 DB '연결됨' (유형·오개념을 안다)
export function twinTargets(notes) {
  return notes.filter((n) => n.bank?.status === '연결됨' && (n.bank.typeId || (n.bank.misconceptions || []).length))
    .map((n) => ({ key: String(n.id), type_id: n.bank.typeId || '', misconception_ids: (n.bank.misconceptions || []).map((m) => m.id).filter(Boolean) }));
}

// 서버 결과(쌍둥이) + 원래 오답 → 시험지 문항 (원래 오답 순서대로)
export function assembleProblems(notes, twins, originAnswers = {}) {
  const byKey = new Map();
  twins.forEach((r) => { const k = String(r.key); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(r); });
  const out = [];
  notes.forEach((n) => (byKey.get(String(n.id)) || []).forEach((r) => out.push({
    stem: r.stem, choices: r.choices || [], answer: r.answer, solution: r.solution, format: r.format,
    typeName: r.typeName || n.bank?.typeName || '', misconceptions: (r.misconceptions || []).map((m) => m.name || m.id).filter(Boolean),
    figureSvg: r.figureSvg || '', itemId: r.itemId, matchKind: r.matchKind, noteId: n.id,
    // 문제 DB 가 근처 쪽에서 찾았으면(학생 기록 p.168 → 실제 p.169) 실제 쪽을 쓴다 — 학생이 교재를 펴서 바로 찾도록
    origin: { textbook: noteTextbookName(n), page: actualPage(n), number: n.problemNumber, answer: originAnswers[n.id] || '' },
  })));
  return out;
}

export function defaultTermLabel(student, now = new Date()) {
  const sem = currentSemesterNo(now);
  const year = now.getFullYear() - (sem === 2 && now.getMonth() < 2 ? 1 : 0);
  const g = String(student?.grade || '').match(/(초|중|고)\D*([1-6])/);
  return `${year}학년도 ${sem}학기${g ? ` · ${LEVEL[g[1]]} ${g[2]}학년` : ''}`;
}

// SVG → PNG (옛 워드용 대체 그림). 브라우저 캔버스로 2배 해상도
async function svgToPng(svg) {
  const vb = svg.match(/viewBox=['"]\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/);
  const w = Number(vb?.[1]) || 260, h = Number(vb?.[2]) || 200;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return { png: new Uint8Array(await blob.arrayBuffer()), w, h };
}

const loadPref = () => { try { return JSON.parse(localStorage.getItem('paran:twinExamPref') || '{}'); } catch (e) { return {}; } };
const savePref = (p) => { try { localStorage.setItem('paran:twinExamPref', JSON.stringify(p)); } catch (e) { /* 무시 */ } };

export default function TwinExamBuilder({ student, onClose, onSaved }) {
  const pref = useMemo(loadPref, []);
  const notes = useMemo(() => (student?.wrongNotes || []).filter((n) => !isTest(n) && (n.page || n.problemNumber)), [student]);
  const bookStats = useMemo(() => {
    const m = new Map();
    notes.forEach((n) => { const b = noteTextbookName(n) || '교재'; const c = m.get(b) || { all: 0, linked: 0 }; c.all++; if (n.bank?.status === '연결됨') c.linked++; m.set(b, c); });
    return [...m.entries()].sort((a, b) => b[1].linked - a[1].linked || b[1].all - a[1].all);
  }, [notes]);
  const [books, setBooks] = useState(() => bookStats.filter(([, c]) => c.linked).map(([b]) => b).slice(0, 1));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [perTarget, setPerTarget] = useState(pref.perTarget || 1);
  const [maxCount, setMaxCount] = useState(pref.maxCount || 20);
  const [coverId, setCoverId] = useState(pref.coverId || 1);
  const [title, setTitle] = useState(pref.title || '수학 오답 정복 평가');
  const [termLabel, setTermLabel] = useState(() => defaultTermLabel(student));
  const [minutes, setMinutes] = useState(pref.minutes || 40);
  const [skipUsed, setSkipUsed] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const picked = useMemo(() => sortNotes(notes
    .filter((n) => !books.length || books.includes(noteTextbookName(n) || '교재'))
    .filter((n) => !onlyOpen || !n.conquered)
    .filter((n) => { const d = noteDate(n); return (!from || d >= from) && (!to || d <= to); })), [notes, books, onlyOpen, from, to]);
  const targets = useMemo(() => twinTargets(picked), [picked]);
  const usedIds = useMemo(() => (student?.twinSheets || []).flatMap((s) => s.itemIds || []), [student]);
  const toggleBook = (b) => setBooks((p) => (p.includes(b) ? p.filter((x) => x !== b) : [...p, b]));

  const make = async () => {
    if (!targets.length || busy) return;
    setMsg('');
    savePref({ perTarget, maxCount, coverId, title, minutes });
    try {
      setBusy('쌍둥이 문제 찾는 중…');
      const twins = await fetchTwins(targets, { exclude: skipUsed ? usedIds : [], perTarget: Number(perTarget) || 1 });
      if (!twins.length) { setMsg('⚠️ 이 오답들과 같은 유형·오개념의 창작 문제가 아직 문제 DB 에 없습니다. (이전에 낸 문제 빼기를 끄면 다시 쓸 수 있습니다)'); setBusy(''); return; }
      // 원래 문제의 정답 (선생님용) — 문제 DB 색인에서
      setBusy('원래 문제 정답 확인 중…');
      const linkedNotes = picked.filter((n) => twins.some((r) => String(r.key) === String(n.id)) && isBankSeries(noteTextbookName(n)));
      const originAnswers = {};
      try {
        const res = await matchWrongNotes(linkedNotes.map((n) => ({ textbook: noteTextbookName(n), term: noteTerm(n, student).term, page: String(n.page || ''), number: String(n.problemNumber || '') })));
        // 스캔 누락 쪽에서 추정한 정답(검수중·수정필요)은 선생님용에 '확인 필요'를 붙인다
        linkedNotes.forEach((n, i) => {
          const r = res[i];
          if (!r?.answer) return;
          originAnswers[n.id] = /검수중|수정필요/.test(String(r.reviewStatus || '')) ? `${r.answer} (확인 필요)` : r.answer;
        });
      } catch (e) { /* 원래 정답 없이 진행 */ }
      let problems = assembleProblems(picked, twins, originAnswers);
      if (Number(maxCount)) problems = problems.slice(0, Number(maxCount));
      setBusy('그림 준비 중…');
      for (const p of problems) {
        if (!p.figureSvg) continue;
        try { const f = await svgToPng(p.figureSvg); p.figurePng = f.png; p.figureSize = { w: f.w, h: f.h }; } catch (e) { p.figureSvg = ''; }
      }
      setBusy('워드 파일 만드는 중…');
      const { buildExamDocx } = await import('./examDocx');
      const today = new Date();
      const blob = await buildExamDocx({
        meta: {
          title, termLabel, studentName: student?.name || '', grade: student?.grade || '', className: student?.className || '',
          minutes: Number(minutes) || 40, dateLabel: today.toLocaleDateString('ko-KR'), academy: '파란수학학원 몰입관',
          round: `${(student?.twinSheets || []).length + 1}회`, typeNames: [...new Set(problems.map((p) => p.typeName).filter(Boolean))],
        },
        problems, covers: [Number(coverId) || 1], includeAnswers: true,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`; // 이 기기(한국) 날짜
      a.href = url; a.download = `${student?.name || '학생'}_${title}_${ymd}.docx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      const skippedNotes = targets.length - new Set(twins.map((r) => String(r.key))).size;
      setMsg(`✅ ${problems.length}문항 워드 시험지를 내려받았습니다.${skippedNotes > 0 ? ` (쌍둥이 문제가 없는 오답 ${skippedNotes}개는 빠졌습니다)` : ''}`);
      try { await onSaved?.({ at: today.toISOString(), title, coverId: Number(coverId) || 1, itemIds: problems.map((p) => p.itemId).filter(Boolean), noteIds: [...new Set(problems.map((p) => p.noteId))] }); } catch (e) { /* 기록 실패는 시험지에 영향 없음 */ }
    } catch (e) {
      setMsg(`⚠️ ${e?.message || e}`);
    } finally { setBusy(''); }
  };

  const linkedTotal = bookStats.reduce((s, [, c]) => s + c.linked, 0);
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b flex justify-between items-center">
          <h3 className="font-bold text-lg">📝 워드 시험지 — {student?.name}</h3>
          <button onClick={onClose} className="text-gray-500 text-2xl leading-none">×</button>
        </div>
        <div className="p-4 space-y-4 text-sm">
          {linkedTotal === 0 && <p className="p-2 bg-amber-50 text-amber-800 rounded">이 학생은 문제 DB 와 연결된 오답이 없습니다. 먼저 '🧩 문제 DB 와 연결'을 눌러 주세요.</p>}
          <div>
            <p className="font-medium mb-1">교재 (여러 개 고를 수 있음)</p>
            <div className="flex flex-wrap gap-2">
              {bookStats.map(([b, c]) => (
                <button key={b} onClick={() => toggleBook(b)}
                  className={`px-2 py-1 rounded-lg border-2 ${books.includes(b) ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200'}`}>
                  {b} <span className="text-xs text-gray-500">연결 {c.linked}/{c.all}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label>시작일<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full p-2 border rounded-lg" /></label>
            <label>끝일<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full p-2 border rounded-lg" /></label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} /> 미정복만</label>
            <label className="flex items-center gap-1"><input type="checkbox" checked={skipUsed} onChange={(e) => setSkipUsed(e.target.checked)} /> 이전에 낸 쌍둥이 빼기</label>
            <label className="flex items-center gap-1">오답 1개당
              <select value={perTarget} onChange={(e) => setPerTarget(e.target.value)} className="border rounded p-1">{[1, 2, 3].map((v) => <option key={v} value={v}>{v}문제</option>)}</select>
            </label>
            <label className="flex items-center gap-1">최대
              <select value={maxCount} onChange={(e) => setMaxCount(e.target.value)} className="border rounded p-1">{[10, 15, 20, 25, 30, 0].map((v) => <option key={v} value={v}>{v ? `${v}문항` : '전부'}</option>)}</select>
            </label>
          </div>
          <div>
            <p className="font-medium mb-1">표지 디자인</p>
            <select value={coverId} onChange={(e) => setCoverId(e.target.value)} className="w-full p-2 border rounded-lg">
              {COVER_STYLES.map((c) => <option key={c.id} value={c.id}>{c.id}. {c.name} — {c.desc}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="col-span-2">시험 제목<input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full p-2 border rounded-lg" /></label>
            <label>학기 표시<input value={termLabel} onChange={(e) => setTermLabel(e.target.value)} className="w-full p-2 border rounded-lg" /></label>
            <label>시험 시간(분)<input type="number" min="5" max="180" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-full p-2 border rounded-lg" /></label>
          </div>
          <p className="text-gray-600">고른 오답 {picked.length}개 중 쌍둥이를 찾을 수 있는 오답 <b>{targets.length}</b>개 (문제 DB 연결됨)</p>
          <p className="text-xs text-gray-400">각 문제 위에 원래 틀린 교재의 쪽·번호가 표시됩니다. 교재 원문은 싣지 않습니다. 선생님용 정답·해설이 마지막 쪽에 붙습니다.</p>
          {msg && <p className="text-xs text-gray-800 whitespace-pre-wrap">{msg}</p>}
          <button onClick={make} disabled={!targets.length || !!busy}
            className="w-full p-3 bg-gradient-to-r from-indigo-600 to-blue-600 text-white rounded-xl font-bold disabled:opacity-40">
            {busy || '📝 워드 시험지 만들기'}
          </button>
        </div>
      </div>
    </div>
  );
}
