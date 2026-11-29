// 📥 수업 기록(보고서) → 오답 노트 가져오기 — '전체 학생 오답 가져오기'용
//   LearningReportTab.saveStudentData 의 '오답노트 자동 연동'과 같은 규칙이다 (2026-11-18 분리):
//   · 문제풀이(problemSets)·과제(assignments)의 틀린 문제 목록 + 옛 글자 기록(wrongProblems)
//   · 시험 오답은 가져오지 않는다 ('오답 정복' 메뉴 담당)
//   · 정리 기준(wrongNoteCutoff)보다 앞 학기는 빼고, 같은 교재+쪽+번호+수업일이 이미 있으면 빼고,
//     빈 칸을 덜어 내고(slimNote), 학생 문서 예산(700KB) 안에서만 최근 것부터 넣는다.
import { isBeforeCutoff } from './problemBank';
import { slimNote, fitNotesToBudget } from './wrongNoteSize';

const semesterNow = (d = new Date()) => { const mo = d.getMonth() + 1; return mo >= 3 && mo <= 8 ? '1학기' : '2학기'; };

// 옛 글자 기록: "p.25 3번, p.26 5,7번"
function parseWrongText(text, textbook, customTextbook, sessionDate, grade, semester) {
  if (!text || typeof text !== 'string') return [];
  const out = [];
  const re = /p\.?(\d+)[-~]?(\d+)?\s*[:-]?\s*([\d,\s번]+)?/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const nums = m[3] ? m[3].replace(/번/g, '').split(/[,\s]+/).filter((n) => n.trim()) : [];
    nums.forEach((num) => out.push({
      id: `auto_${sessionDate}_${m[1]}_${num.trim()}`, textbook, customTextbook: customTextbook || '', page: m[1], problemNumber: num.trim(),
      grade: grade || '', semester: semester || '', type: '', conquered: false, createdAt: new Date().toISOString(), sessionDate, autoImported: true,
    }));
  }
  return out;
}

export function extractReportWrongNotes(sessions, student, now = new Date()) {
  const gradeFb = student?.grade || '';
  const semFb = semesterNow(now);
  const notes = [];
  const fromItem = (it, sess, kind) => {
    if (it.wrongProblems) notes.push(...parseWrongText(it.wrongProblems, it.textbook, it.customTextbook, sess.date, it.grade || gradeFb, it.semester || (it.grade ? '' : semFb)));
    (it.wrongProblemsList || []).forEach((wp) => {
      if (!wp || (!wp.page && !wp.number)) return;
      const tb = it.textbook === '기타' ? (it.customTextbook || '기타') : (it.textbook || '교재');
      notes.push({
        id: `${kind}_${sess.date}_${it.id || ''}_${wp.id || wp.number || `${wp.page}`}`,
        textbook: it.textbook || '교재', customTextbook: it.customTextbook || '', page: wp.page || '', problemNumber: wp.number || '',
        grade: it.grade || gradeFb, semester: it.semester || (it.grade ? '' : semFb), unit: wp.unit || '', type: wp.errorType || '',
        selfReflection: wp.selfReflection || '', conquered: false, createdAt: new Date().toISOString(), sessionDate: sess.date,
        autoImported: true, source: 'textbook', textbookName: tb,
      });
    });
  };
  (sessions || []).forEach((sess) => {
    if (!sess) return;
    (sess.problemSets || []).forEach((ps) => fromItem(ps, sess, 'ps'));
    (sess.assignments || []).forEach((a) => fromItem(a, sess, 'asgn'));
  });
  return notes;
}

export const noteKey = (n) => `${n.textbook}|${n.page}|${n.problemNumber}|${n.sessionDate}`;

// 학생 한 명: 새로 넣을 오답 계획 → { notes(넣을 것), skipped(용량 때문에 보류), beforeCutoff(지난 학기라 뺀 수) }
export function planImport(student, sessions, now = new Date()) {
  const existing = new Set((student?.wrongNotes || []).map(noteKey));
  const seen = new Set();
  let beforeCutoff = 0;
  const fresh = extractReportWrongNotes(sessions, student, now).filter((n) => {
    if (isBeforeCutoff(n, student?.wrongNoteCutoff)) { beforeCutoff++; return false; }
    const k = noteKey(n);
    if (existing.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const fit = fitNotesToBudget(student, fresh.map(slimNote));
  return { notes: fit.notes, skipped: fit.skipped, beforeCutoff };
}
