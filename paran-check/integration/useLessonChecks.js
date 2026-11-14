// ─────────────────────────────────────────────────────────────
// [몰입관 웹앱에 복사해서 사용] 학생·학부모 화면용 수업체크 구독 훅
//   const { items, loading } = useLessonChecks({ db, academyId, studentId, days: 14 });
// 필요한 인덱스: lessonChecks (studentId ASC, date DESC) — firestore.indexes.json 참고
// ─────────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';

export function useLessonChecks({ db, academyId, studentId, days = 14 }) {
  const [state, setState] = useState({ items: [], loading: true, error: null });

  useEffect(() => {
    if (!db || !academyId || !studentId) return undefined;
    const q = query(
      collection(db, 'academies', academyId, 'lessonChecks'),
      where('studentId', '==', studentId), // 보안 규칙상 학생·학부모는 반드시 이 조건으로 조회
      orderBy('date', 'desc'),
      limit(days),
    );
    return onSnapshot(
      q,
      (snap) => setState({ items: snap.docs.map((d) => ({ id: d.id, ...d.data() })), loading: false, error: null }),
      (error) => setState({ items: [], loading: false, error }),
    );
  }, [db, academyId, studentId, days]);

  return state;
}

// 몰입의 탑 EXP 연동용 예시 — 점수 체계는 원하는 대로 조정하세요.
// summary 필드는 수업체크 앱이 저장 시 함께 기록합니다.
export function lessonExp(summary = {}) {
  if (!summary || summary.attendance === 'absent') return 0;
  let exp = 0;
  if (summary.attendance === 'present') exp += 10;
  if (summary.homework === 'done') exp += 20;
  else if (summary.homework === 'mostly') exp += summary.homeworkPercent ? Math.round((summary.homeworkPercent / 100) * 20) : 16;
  else if (summary.homework === 'partial') exp += summary.homeworkPercent ? Math.round((summary.homeworkPercent / 100) * 20) : 10;
  if (summary.process === 'enough') exp += 5;
  else if (summary.process === 'poor') exp -= 5;
  if (summary.wrongNote === 'good') exp += 10;
  else if (summary.wrongNote === 'partial') exp += 5;
  if (summary.fixTotal) exp += Math.round((summary.fixDone / summary.fixTotal) * 5); // 오답 수정 최대 5
  const w = summary.wrongNoteWrite; const v = summary.wrongNoteSolve;
  if (w?.total) exp += Math.round((Math.min(w.done, w.total) / w.total) * 5); // 오답노트 작성 최대 5
  if (v?.total) exp += Math.round((Math.min(v.done, v.total) / v.total) * 5); // 오답노트 풀이 최대 5
  // 테스트 오답 수정 — 테스트 1개당 최대 5, 합계 최대 15
  const tests = Object.values(summary.tests || {});
  if (tests.length) {
    const testExp = tests.reduce((sum, v) => {
      if (v.total > 0) return sum + Math.round((Math.min(v.done, v.total) / v.total) * 5);
      return sum + (v.status === 'done' ? 5 : 0);
    }, 0);
    exp += Math.min(testExp, 15);
  }
  if (summary.conceptNote === 'done') exp += 5;
  if (summary.blankNote === 'done') exp += 5;
  if (summary.focus) exp += summary.focus * 4; // 최대 20
  if (summary.studySec) exp += Math.min(Math.floor(summary.studySec / 600), 10); // 집중 10분당 1, 최대 10
  exp += Math.min(summary.positive || 0, 5) * 2; // 질문·설명 최대 10
  if (summary.blankTest === 'pass') exp += 20;
  else if (summary.blankTest === 'partial') exp += 10;
  return Math.max(0, exp);
}
