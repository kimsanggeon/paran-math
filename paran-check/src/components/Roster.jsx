import { notify } from '../lib/dialog.js';
import React, { useEffect, useMemo, useState } from 'react';
import { GRADES, WEEKDAYS } from '../config/checkItems.js';
import { formatSchedule, classLabel } from '../lib/logic.js';
import { Toggle } from './ui.jsx';

// 반 정보 입력 — 이름만 직접 쓰고 학년·요일·시간은 눌러서 고릅니다.
function ClassForm({ initial, submitLabel, onSubmit, onCancel, busy, teachers = [], user }) {
  const [name, setName] = useState(initial?.name || '');
  // 담당 선생님 — 기본은 지금 로그인한 선생님. 원장은 다른 선생님 반도 만들 수 있다.
  const [teacherUid, setTeacherUid] = useState(initial?.teacherUid || user?.uid || '');
  // 대상 학년은 여러 개 고를 수 있습니다 (예: 중1·중2 합반)
  const [grades, setGrades] = useState(initial?.grades || (initial?.grade ? [initial.grade] : []));
  const [days, setDays] = useState(initial?.days || []);
  const [start, setStart] = useState(initial?.startTime || '');
  const [end, setEnd] = useState(initial?.endTime || '');

  const toggleGrade = (g) => setGrades((cur) => (
    cur.includes(g) ? cur.filter((x) => x !== g) : GRADES.filter((x) => cur.includes(x) || x === g)
  ));
  const gradeText = grades.join('·');
  const toggleDay = (k) => setDays((d) => (d.includes(k) ? d.filter((x) => x !== k) : [...WEEKDAYS.map((w) => w.k)].filter((x) => d.includes(x) || x === k)));
  const schedule = formatSchedule({ days, startTime: start, endTime: end });

  const submit = () => {
    if (!name.trim()) return;
    const t = teachers.find((x) => String(x.id) === String(teacherUid));
    onSubmit({
      name: name.trim(),
      teacherUid: teacherUid || null,
      teacherName: t ? t.name : (String(teacherUid) === String(user?.uid) ? (user?.name || '') : (initial?.teacherName || '')),
      grades, // 대상 학년 목록
      grade: gradeText, // 표시·기존 앱 호환용 ('중1·중2')
      days,
      startTime: start,
      endTime: end,
      schedule,
    });
  };

  return (
    <div className="cls-form">
      <input className="inp" placeholder="반 이름 (예: 몰입 D반)" value={name} aria-label="반 이름"
        onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />

      <div className="cls-field">
        <span className="cls-label">담당 선생님</span>
        <div className="quick">
          {(teachers.length ? teachers : (user ? [{ id: user.uid, name: user.name }] : [])).map((t) => (
            <Toggle key={t.id} on={String(teacherUid) === String(t.id)} onClick={() => setTeacherUid(t.id)}>{t.name}{String(t.id) === String(user?.uid) ? ' (나)' : ''}</Toggle>
          ))}
        </div>
      </div>

      <div className="cls-field">
        <span className="cls-label">대상 학년 <small className="mute">여러 개 선택 가능</small></span>
        <div className="quick">
          {GRADES.map((g) => (
            <Toggle key={g} on={grades.includes(g)} onClick={() => toggleGrade(g)}>{g}</Toggle>
          ))}
        </div>
      </div>

      <div className="cls-field">
        <span className="cls-label">요일</span>
        <div className="days">
          {WEEKDAYS.map((w) => (
            <button key={w.k} type="button" aria-pressed={days.includes(w.k)}
              className={`day ${days.includes(w.k) ? 'on' : ''} ${w.k === 'sun' ? 'sun' : ''} ${w.k === 'sat' ? 'sat' : ''}`}
              onClick={() => toggleDay(w.k)}>{w.label}</button>
          ))}
        </div>
      </div>

      <div className="cls-field">
        <span className="cls-label">시간</span>
        <div className="times">
          <input className="inp" type="time" step="300" value={start} aria-label="시작 시간" onChange={(e) => setStart(e.target.value)} />
          <span className="mute">~</span>
          <input className="inp" type="time" step="300" value={end} aria-label="종료 시간" onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>

      <p className="cls-preview">{[gradeText, schedule].filter(Boolean).join(' · ') || '학년·요일·시간을 고르세요'}</p>
      <div className="cls-form-acts">
        {onCancel && <button type="button" className="btn-ghost sm" onClick={onCancel}>취소</button>}
        <button type="button" className="btn-primary" disabled={busy || !name.trim()} onClick={submit}>{submitLabel}</button>
      </div>
    </div>
  );
}

// 반 편성 — 반 만들기/수정/삭제, 학생 추가(여러 명 한 번에)·이동·삭제
export default function Roster({ store, classes, students, activeClassId, onSelectClass, onClose, user }) {
  const [tabOrder, setTabOrder] = useState(false); // 🔀 탭 순서 모드 — 선생님 묶음 없이 상단 탭 순서 그대로 보여 주고 자유롭게 옮긴다
  const [mineOnly, setMineOnly] = useState(false); // 내가 맡은 반만 보기
  const [selId, setSelId] = useState(activeClassId || classes[0]?.id || null);
  const [formKey, setFormKey] = useState(0); // 반을 만들면 입력 폼 초기화
  const [editing, setEditing] = useState(null); // 수정 중인 반 id
  const [confirmId, setConfirmId] = useState(null); // 삭제 한 번 더 확인
  const [bulk, setBulk] = useState('');
  const [bulkGrade, setBulkGrade] = useState('');
  const [busy, setBusy] = useState(false);
  const [teachers, setTeachers] = useState([]); // 담당 선생님 선택용 (몰입관 웹앱 선생님 목록)
  useEffect(() => { store.listTeachers?.().then((t) => setTeachers((t || []).map((x) => ({ id: x.id, name: x.name })))).catch(() => {}); }, [store]);

  // 선생님별 묶음 — 반 목록을 담당 선생님 단위로 나누고, 순서 이동도 같은 선생님 안에서만 한다.
  //    (전체 order는 '묶음 순서 → 묶음 안 순서'로 다시 매겨져 상단 탭도 같은 순서가 된다)
  const groups = useMemo(() => {
    const m = new Map();
    classes.forEach((c) => {
      const k = c.teacherUid || '_none';
      if (!m.has(k)) m.set(k, { key: k, name: c.teacherName || (c.teacherUid ? '담당 미확인' : '담당 미지정'), uid: c.teacherUid || null, items: [] });
      m.get(k).items.push(c);
    });
    return [...m.values()];
  }, [classes]);

  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const byClass = useMemo(() => {
    const m = { unassigned: [] };
    classes.forEach((c) => { m[c.id] = []; });
    students.forEach((s) => { (m[s.classId] || m.unassigned).push(s); });
    return m;
  }, [classes, students]);

  const isDirector = user?.role === 'director';
  const canEdit = (c) => isDirector || !c.teacherUid || c.teacherUid === user?.uid;
  const shown = mineOnly ? classes.filter((c) => c.teacherUid === user?.uid) : classes;

  const sel = classes.find((c) => c.id === selId) || null;
  const list = sel ? byClass[sel.id] || [] : [];
  const unassigned = byClass.unassigned;

  // ⚠️ 예전엔 오류를 그냥 삼켜서, 저장이 안 돼도 화면에 아무 표시가 없었다.
  //    (이름·학년처럼 여기서 바꿀 수 없는 항목을 눌렀을 때 "저장이 안 된다"고 느끼게 된 원인)
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); }
    catch (e) { await notify(e?.message || '저장하지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
    finally { setBusy(false); }
  };

  // 🔼🔽 반 순서 바꾸기 — 전체 목록(classes, order순) 기준으로 이웃과 자리를 바꾼 뒤 order를 다시 매긴다
  const moveClass = (id, dir) => {
    if (tabOrder) { // 상단 탭 순서 그대로 — 선생님에 상관없이 이웃과 자리를 바꾼다
      const ids = classes.map((c) => c.id);
      const i = ids.indexOf(id); const j = i + dir;
      if (i < 0 || j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      run(() => store.reorderClasses(ids));
      return;
    }
    const g = groups.find((x) => x.items.some((c) => c.id === id));
    if (!g) return;
    const gi = g.items.map((c) => c.id);
    const i = gi.indexOf(id); const j = i + dir;
    if (i < 0 || j < 0 || j >= gi.length) return;
    [gi[i], gi[j]] = [gi[j], gi[i]];
    const ids = groups.flatMap((x) => (x.key === g.key ? gi : x.items.map((c) => c.id)));
    run(() => store.reorderClasses(ids));
  };

  // 🔼🔽 반 안에서 학생 순서 바꾸기 — 현재 표시 순서(list)에서 이웃과 자리를 바꿔 반 문서에 저장
  const moveStudent = (id, dir) => {
    if (!sel) return;
    const ids = list.map((s) => String(s.id));
    const i = ids.indexOf(String(id)); const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => store.reorderStudents(sel.id, ids));
  };

  const addStudents = () => {
    const names = bulk.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
    if (!names.length || !sel) return;
    run(async () => {
      const one = sel.grades?.length === 1 ? sel.grades[0] : (sel.grades?.length ? '' : sel.grade || '');
      await store.createStudents(sel.id, names.map((name) => ({ name, grade: (bulkGrade || one || '').trim() })));
      setBulk('');
    });
  };

  return (
    <div className="scrim center" onClick={onClose}>
      <div className="roster" role="dialog" aria-modal="true" aria-label="반 편성" onClick={(e) => e.stopPropagation()}>
        <header className="roster-head">
          <div>
            <h2>반 편성</h2>
            <p className="mute small">
              {store.mode === 'demo'
                ? '데모 모드 — 이 브라우저에만 저장됩니다.'
                : '학생 이름·학년은 몰입관 웹앱에서 가져옵니다. 여기서는 반 배정만 바꿉니다.'}
              {user?.name && ` · ${user.name}${user.role === 'director' ? ' (원장)' : ''} 계정으로 등록됩니다`}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="닫기">✕</button>
        </header>

        <div className="roster-body">
          {/* 왼쪽: 반 목록 */}
          <section className="roster-classes">
            <h3>
              반 <span className="mute">{shown.length}</span>
              <button type="button" className={`mine-toggle ${mineOnly ? 'on' : ''}`} onClick={() => setMineOnly((v) => !v)}>
                {mineOnly ? '전체 보기' : '내 반만'}
              </button>
              {store.reorderClasses && (
                <button type="button" className={`mine-toggle ${tabOrder ? 'on' : ''}`} title="상단 탭에 보이는 순서 그대로 놓고 ▲▼로 옮깁니다" onClick={() => { setTabOrder((v) => !v); setMineOnly(false); }}>
                  {tabOrder ? '묶음 보기' : '🔀 탭 순서'}
                </button>
              )}
            </h3>
            {tabOrder && <p className="mute small" style={{ margin: '0 0 6px' }}>상단 탭 순서입니다. ▲▼로 옮기면 바로 저장됩니다.</p>}
            <ul className="cls-list">
              {!shown.length && <li className="mute small">{mineOnly ? '내가 맡은 반이 없습니다.' : '반이 없습니다. 아래에서 추가하세요.'}</li>}
              {(tabOrder ? [{ key: '_tabs', name: '', items: classes }] : groups).map((g) => {
                const items = mineOnly ? g.items.filter((c) => c.teacherUid === user?.uid) : g.items;
                if (!items.length) return null;
                return (
                  <React.Fragment key={g.key}>
                    {!tabOrder && (
                      <li className="cls-group" aria-label={`${g.name} 선생님 반`}>
                        {g.name} 선생님 <span className="mute">{items.length}반</span>
                      </li>
                    )}
                    {items.map((c) => { const gidx = g.items.findIndex((x) => x.id === c.id); return (
                <li key={c.id} className={c.id === selId ? 'on' : ''}>
                  {editing === c.id ? (
                    <ClassForm initial={c} submitLabel="수정 완료" busy={busy} teachers={isDirector ? teachers : teachers.filter((t) => String(t.id) === String(user?.uid) || String(t.id) === String(c.teacherUid))} user={user}
                      onCancel={() => setEditing(null)}
                      onSubmit={(data) => run(async () => { await store.updateClass(c.id, data); setEditing(null); })} />
                  ) : (
                    <>
                      <button type="button" className="cls-pick" onClick={() => setSelId(c.id)}>
                        <b>{classLabel(c)}</b>
                        <span className="mute small">{[c.grade, c.schedule].filter(Boolean).join(' · ') || '정보 없음'}</span>
                        <span className="cls-count num">{(byClass[c.id] || []).length}명</span>
                      </button>
                      <div className="cls-acts">
                        {store.reorderClasses && (
                          <span className="cls-order">
                            <button type="button" className="btn-ghost sm" disabled={busy || gidx <= 0} onClick={() => moveClass(c.id, -1)} aria-label={`${c.name} 위로`} title={tabOrder ? '위로' : '위로 (같은 선생님 안에서)'}>▲</button>
                            <button type="button" className="btn-ghost sm" disabled={busy || gidx >= g.items.length - 1} onClick={() => moveClass(c.id, 1)} aria-label={`${c.name} 아래로`} title={tabOrder ? '아래로' : '아래로 (같은 선생님 안에서)'}>▼</button>
                          </span>
                        )}
                        {canEdit(c) ? (
                          <button type="button" className="btn-ghost sm" onClick={() => setEditing(c.id)}>수정</button>
                        ) : <span className="mute small">다른 선생님 반</span>}
                        {canEdit(c) && (
                          confirmId === c.id ? (
                            <button type="button" className="btn-danger sm" onClick={() => run(async () => {
                              await store.deleteClass(c.id, byClass[c.id] || []);
                              setConfirmId(null);
                              if (selId === c.id) setSelId(classes.find((x) => x.id !== c.id)?.id || null);
                            })}>정말 삭제</button>
                          ) : (
                            <button type="button" className="btn-ghost sm" onClick={() => setConfirmId(c.id)}>삭제</button>
                          )
                        )}
                      </div>
                    </>
                  )}
                </li>
                    ); })}
                  </React.Fragment>
                );
              })}
            </ul>

            <div className="cls-new">
              <h4>반 추가</h4>
              <ClassForm key={formKey} submitLabel="반 만들기" busy={busy} teachers={isDirector ? teachers : teachers.filter((t) => String(t.id) === String(user?.uid))} user={user}
                onSubmit={(data) => run(async () => {
                  const id = await store.createClass({ ...data, order: classes.length });
                  setFormKey((n) => n + 1);
                  setSelId(id);
                })} />
            </div>
          </section>

          {/* 오른쪽: 선택한 반의 학생 */}
          <section className="roster-students">
            {!sel ? (
              <p className="mute">왼쪽에서 반을 고르거나 새로 만드세요.</p>
            ) : (
              <>
                <h3>{classLabel(sel)} <span className="mute">{list.length}명</span></h3>
                {!list.length && <p className="mute small">아직 학생이 없습니다. 아래에서 이름을 붙여 넣어 한 번에 추가하세요.</p>}
                <ul className="stu-list">
                  {list.map((s, si) => (
                    <li key={s.id}>
                      {store.reorderStudents && (
                        <span className="cls-order">
                          <button type="button" className="btn-ghost sm" disabled={busy || si === 0} onClick={() => moveStudent(s.id, -1)} aria-label={`${s.name} 위로`} title="위로">▲</button>
                          <button type="button" className="btn-ghost sm" disabled={busy || si === list.length - 1} onClick={() => moveStudent(s.id, 1)} aria-label={`${s.name} 아래로`} title="아래로">▼</button>
                        </span>
                      )}
                      {/* 이름·학년은 몰입관 웹앱이 주인이라 여기서는 보여주기만 한다.
                          (여기서 고쳐 봐야 몰입관 웹앱이 저장할 때 원래대로 돌아간다) */}
                      <input className="inp stu-name" value={s.name} readOnly title="이름은 몰입관 웹앱 › 학생 관리에서 수정합니다" aria-label={`${s.name} 이름`} />
                      <input className="inp stu-grade" value={s.grade || ''} readOnly placeholder="학년" title="학년은 몰입관 웹앱 › 학생 관리에서 수정합니다" aria-label={`${s.name} 학년`} />
                      <select className="inp stu-move" value={s.classId || ''} aria-label={`${s.name} 반 이동`}
                        onChange={(e) => run(() => store.updateStudent(s.id, { classId: e.target.value || null }))}>
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        <option value="">미배정</option>
                      </select>
                      {confirmId === s.id ? (
                        <button type="button" className="btn-danger sm" onClick={() => run(async () => { await store.deleteStudent(s.id); setConfirmId(null); })}>반에서 빼기</button>
                      ) : (
                        <button type="button" className="btn-ghost sm" title="학생 데이터는 지워지지 않고 '미배정'으로 돌아갑니다" onClick={() => setConfirmId(s.id)}>빼기</button>
                      )}
                    </li>
                  ))}
                </ul>

                <div className="stu-new">
                  <h4>학생 추가 <span className="mute small">몰입관 웹앱에 등록된 이름 · 한 줄에 한 명 (쉼표도 가능)</span></h4>
                  <textarea className="ta" rows={3} value={bulk} placeholder={'김도윤\n이서아\n박하준'} onChange={(e) => setBulk(e.target.value)} />
                  <div className="stu-new-foot">
                    <input className="inp" style={{ maxWidth: 120 }} placeholder={sel.grades?.length > 1 ? '학년 (학생별 입력)' : `학년 (${sel.grade || '미입력'})`} value={bulkGrade} onChange={(e) => setBulkGrade(e.target.value)} />
                    <button type="button" className="btn-primary" disabled={busy || !bulk.trim()} onClick={addStudents}>
                      {bulk.split(/[\n,]/).filter((x) => x.trim()).length || ''}명 추가
                    </button>
                  </div>
                </div>

                {unassigned.length > 0 && (
                  <div className="unassigned">
                    <h4>미배정 학생 <span className="mute">{unassigned.length}명</span></h4>
                    <ul>
                      {unassigned.map((s) => (
                        <li key={s.id}>
                          <span>{s.name} <small className="mute">{s.grade}</small></span>
                          <button type="button" className="btn-ghost sm" onClick={() => run(() => store.updateStudent(s.id, { classId: sel.id }))}>
                            {sel.name}에 배정
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <footer className="roster-foot">
          <span className="mute small">학생을 지워도 이미 저장된 수업 기록은 남습니다.</span>
          <button type="button" className="btn-primary" onClick={() => { if (sel) onSelectClass(sel.id); onClose(); }}>
            {sel ? `${sel.name} 수업 시작` : '닫기'}
          </button>
        </footer>
      </div>
    </div>
  );
}
