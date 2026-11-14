// 📚 몰입관 과제 연동 — 몰입관 웹앱 학습 보고서에 등록된 과제를 불러와
//    완료 여부를 체크하고, 잘못 입력된 과제(교재·범위·기한)는 여기서 바로 고친다.
//    · 양방향: 몰입관 웹앱에서 과제를 완료 처리하면 여기(과제 + '숙제' 버튼)에 반영되고,
//              여기서 과제나 '숙제' 버튼을 체크하면 몰입관 웹앱 보고서에 저장된다.
//    · 저장은 보고서 문서를 '그 순간 다시 읽어' 해당 과제만 바꿔 쓴다 (다른 내용은 건드리지 않음).
import React, { useEffect, useState, useRef } from 'react';
import { requestExemption, releaseExemption } from '../lib/exempt.js';

const STATUS = [
  { v: 'completed', label: '완료', tone: 'good' },
  { v: 'partial', label: '약간 미완료', tone: 'warn' },
  { v: 'some', label: '일부 미완료', tone: 'warn' },
  { v: 'incomplete', label: '미완료', tone: 'bad' },
  { v: 'no-textbook', label: '교재 미지참', tone: 'bad' },
  { v: 'absent', label: '과제 미지참', tone: 'bad' },
  { v: 'exempt', label: '🎫 면제', tone: 'good' }, // 부분 면제 — 이 과제만 면제권으로 면제 (같은 날 과제는 몇 개를 면제해도 1장)
];
const norm = (c) => (c === true ? 'completed' : (c === false || c == null || c === '') ? null : c);
const nameOf = (a) => (a.textbook === '기타' ? (a.customTextbook || '기타') : (a.textbook || a.customTextbook || '교재 미입력'));
const titleOf = (a) => [nameOf(a), a.grade, a.semester].filter(Boolean).join(' · ');

// 수업체크 '숙제' 상태 ↔ 몰입관 과제 상태
const HW_TO_ASSIGN = { done: 'completed', mostly: 'partial', partial: 'some', undone: 'incomplete', missing: 'absent' };
const ASSIGN_TO_HW = { completed: 'done', partial: 'mostly', some: 'partial', incomplete: 'undone', 'no-textbook': 'missing', absent: 'missing' };
const HW_RANK = ['done', 'mostly', 'partial', 'undone', 'missing'];
// 과제가 전부 체크돼 있으면 그중 가장 나쁜 상태를 '숙제' 상태로 본다 (하나라도 미체크면 null)
const deriveHw = (group) => {
  if (!group?.assignments?.length) return null;
  let worst = -1;
  const rest = group.assignments.filter((a) => norm(a.completed) !== 'exempt'); // 면제한 과제는 판정에서 뺀다
  if (!rest.length) return null;
  for (const a of rest) {
    const hw = ASSIGN_TO_HW[norm(a.completed)];
    if (!hw) return null;
    worst = Math.max(worst, HW_RANK.indexOf(hw));
  }
  return HW_RANK[worst];
};

// passive: 상세 창용 — 표시·직접 체크만 하고, '숙제' 버튼과의 자동 맞춤은 카드 쪽 패널 하나만 담당한다.
// compact: 카드용 — 가장 최근 회차의 과제만 보여 준다.
export default function HomeworkPanel({ store, student, date, r, update, passive = false, compact = false }) {
  const [groups, setGroups] = useState(null); // null=로딩, []=없음
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // `${sessionKey}:${id}`
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);

  // 보고서 문서를 실시간 구독 — 몰입관 웹앱에서 과제를 완료 처리하면 여기도 바로 바뀐다
  useEffect(() => {
    setGroups(null);
    if (!store?.subscribeAssignments) { setGroups([]); return undefined; }
    return store.subscribeAssignments(student.name, date, (gs, err) => { setGroups(gs); setError(err || ''); });
  }, [store, student.name, date]);

  const hwStatus = r?.homework?.status || null;
  const attStatus = r?.attendance?.status || null;
  const latest = groups && groups[0];

  const saveMany = async (g, patches) => {
    setBusy(true);
    // 화면 먼저 반영
    setGroups((gs) => (gs || []).map((x) => (x.key !== g.key ? x : { ...x, assignments: x.assignments.map((y) => (patches[y.id] ? { ...y, ...patches[y.id] } : y)) })));
    try { await store.updateAssignments(student.name, g, patches); setError(''); }
    catch (e) { setError(e?.message || '저장하지 못했습니다'); }
    setBusy(false);
  };
  const save = (g, a, patch) => saveMany(g, { [a.id]: patch });

  // ⛔ '숙제' 버튼과 과제별 상태는 서로 자동으로 맞추지 않는다 (2026-10-09 원장 요청).
  //    예전엔 ① 숙제 버튼을 누르면 과제 전체가 같은 상태로, ② 과제를 전부 체크하면 숙제 상태가 그 결과로 바뀌었는데,
  //    과제 하나하나와 그날 숙제 전체 판정은 다를 수 있어 선생님이 각각 직접 체크한다.
  //    (과제별 상태 ↔ 몰입관 웹앱 보고서의 양방향 저장은 그대로다)

  if (groups === null) return <div className="hw-panel hw-muted">📚 몰입관 과제 불러오는 중…</div>;
  if (!groups.length) return <div className="hw-panel hw-muted">📚 몰입관 웹앱에 등록된 최근 과제가 없습니다.{error && <span className="hw-err"> ({error})</span>}</div>;
  const shown = compact ? groups.slice(0, 1) : groups;

  return (
    <div className="hw-panel">
      <div className="hw-head"><b>📚 몰입관 과제</b><small>몰입관 웹앱과 양방향 연동 — 어느 쪽에서 체크해도 두 곳 모두 저장 · 위 '숙제' 버튼과는 따로 체크합니다</small></div>
      {error && <div className="hw-err">{error}</div>}
      {shown.map((g) => (
        <div key={g.key} className="hw-group">
          <div className="hw-session">{g.sessionNumber ? `${g.sessionNumber}회차` : ''} {g.date || ''} 에 낸 과제</div>
          {g.assignments.map((a) => {
            const ek = `${g.key}:${a.id}`;
            const cur = norm(a.completed);
            return (
              <div key={a.id} className="hw-item">
                {editing === ek ? (
                  <div className="hw-edit">
                    <input value={draft.textbook} onChange={(e) => setDraft({ ...draft, textbook: e.target.value })} placeholder="교재" />
                    <input value={draft.pages} onChange={(e) => setDraft({ ...draft, pages: e.target.value })} placeholder="범위 (예: p.30~35)" />
                    <input type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
                    <button type="button" className="seg-btn on tone-good" disabled={busy} onClick={async () => {
                      const tb = draft.textbook.trim();
                      const patch = { pages: draft.pages, dueDate: draft.dueDate, ...(tb === nameOf(a) ? {} : { textbook: '기타', customTextbook: tb }) };
                      await save(g, a, patch); setEditing(null);
                    }}>저장</button>
                    <button type="button" className="seg-btn" onClick={() => setEditing(null)}>취소</button>
                  </div>
                ) : (
                  <div className="hw-title">
                    <span><b>{titleOf(a)}</b>{a.pages ? ` — ${a.pages}` : ''}{a.dueDate ? ` (기한 ${String(a.dueDate).slice(5).replace('-', '/')})` : ''}</span>
                    <button type="button" className="hw-link" onClick={() => { setEditing(ek); setDraft({ textbook: nameOf(a), pages: a.pages || '', dueDate: a.dueDate || '' }); }}>✏️ 수정</button>
                  </div>
                )}
                <div className="hw-status">
                  {STATUS.map((s) => (
                    <button key={s.v} type="button" disabled={busy}
                      className={`seg-btn ${cur === s.v ? `on tone-${s.tone}` : ''}`}
                      onClick={async () => {
                        const next = cur === s.v ? false : s.v;
                        // 🎫 과제 하나를 '면제'로 — 몰입관 웹앱의 숙제 면제권을 확인하고 사용 기록을 남긴다 (그 날 과제 전체에 1장)
                        if (s.v === 'exempt' && next === 'exempt') {
                          const res = await requestExemption({ store, student, type: 'homework', date: g.date || date, scope: 'partial', lessonDate: date, partial: true, assignmentIds: [a.id] });
                          if (!res.ok) return;
                        }
                        if (s.v === 'exempt' && next === false) {
                          const others = g.assignments.some((x) => x.id !== a.id && norm(x.completed) === 'exempt');
                          if (!others && !r?.homework?.exempt && !(await releaseExemption({ store, student, type: 'homework', date: g.date || date }))) return;
                        }
                        save(g, a, { completed: next });
                      }}>{s.label}</button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
