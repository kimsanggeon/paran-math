import { useEffect, useRef } from 'react';
import { applyReportSession } from '../lib/content.js';

// 📥 몰입관 웹앱 보고서 → 이 학생의 오늘 기록 (학습 내용·과제·시험). 화면은 없다.
//    보고서 문서를 실시간으로 보다가, 같은 날짜 회차에 이 기록에 없는 항목이 있으면 항목별 병합 규칙으로 넣는다.
//    (예전엔 웹앱이 보고서를 '저장'할 때만 넘겨 줘서, 보고서를 먼저 쓰고 나중에 체크한 날은 비어 있었다)
export default function ReportSync({ store, student, date, recDate, r, update }) {
  const latest = useRef({ r, update, recDate });
  latest.current = { r, update, recDate };
  const sessionRef = useRef(null);
  const tryApply = () => {
    const sess = sessionRef.current; const { r: rec, update: up, recDate: rd } = latest.current;
    if (!sess || !rec?.attendance?.status || !up) return; // 기록이 생긴 뒤에만 (유령 기록을 만들지 않는다)
    // ⚠️ 날짜를 바꾼 직후에는 화면의 기록(r)이 아직 이전 날짜 것일 수 있다 → 기록 날짜와 회차 날짜가 같을 때만 넣는다
    //    (2026-10-18: 10/14·10/16 회차의 과제가 10/12 기록에 섞여 들어가 보고서에 과제가 복제된 원인)
    if (String(rd) !== String(date) || String(sess.date) !== String(date)) return;
    const patch = applyReportSession(rec, sess);
    if (!patch) return;
    up((d) => { d.lessons = patch.lessons; d.homeworks = patch.homeworks; d.contentDeleted = patch.contentDeleted; d.scores = patch.scores; if (patch.plan) d.nextPlan = patch.plan; });
  };
  useEffect(() => {
    if (!store?.subscribeReport || !student?.name) return undefined;
    return store.subscribeReport(student.name, (rep) => {
      sessionRef.current = (rep?.sessions || []).find((s) => s && String(s.date) === String(date)) || null;
      tryApply();
    });
  }, [store, student?.name, date]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasRec = !!r?.attendance?.status;
  useEffect(() => { if (hasRec) tryApply(); }, [hasRec, recDate]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
