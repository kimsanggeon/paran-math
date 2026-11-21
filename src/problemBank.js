// 📚 문제 DB(Supabase 'math-problem-db') 연결 도우미 — 브라우저 쪽
//   · 문제 DB 열쇠는 여기 없다. 모든 호출은 서버 함수 /api/problembank 를 거친다.
//   · 서버로 보내는 것은 교재 이름·학기(term)·쪽·번호뿐 (학생 이름·id 는 보내지 않는다).
//   · 결과는 오답 노트 항목의 `bank` 필드에 따로 저장한다 (기존 `type`=오답 원인과 별개).
import { auth } from './auth';

const LEVEL = { 초: 'E', 중: 'M', 고: 'H' };
const LEVEL_KO = { E: '초', M: '중', H: '고' };

// 학기 선택 목록: 초1-1 … 고3-2  (value 'M1-2', label '중1-2학기')
export const TERM_OPTIONS = ['E', 'M', 'H'].flatMap((lv) =>
  Array.from({ length: lv === 'E' ? 6 : 3 }, (_, i) => i + 1).flatMap((g) =>
    [1, 2].map((s) => ({ value: `${lv}${g}-${s}`, label: `${LEVEL_KO[lv]}${g}-${s}학기` }))));

export const termLabel = (term) => {
  const m = String(term || '').match(/^([EMH])([1-6])-([12])$/);
  return m ? `${LEVEL_KO[m[1]]}${m[2]}-${m[3]}학기` : '';
};

// 앱이 쓰는 기본 학기 규칙과 같다: 3~8월 = 1학기, 그 밖 = 2학기
export const currentSemesterNo = (d = new Date()) => { const mo = d.getMonth() + 1; return mo >= 3 && mo <= 8 ? 1 : 2; };

// '중1' / '중학교 1학년' / '고2' → 'M1' 등.  학기: '1학기' / '1' / 1
export function termOf(grade, semester) {
  const g = String(grade || '').match(/(초|중|고)\D*([1-6])/);
  if (!g) return '';
  const s = String(semester ?? '').match(/[12]/);
  if (!s) return '';
  if (g[1] !== '초' && Number(g[2]) > 3) return '';
  return `${LEVEL[g[1]]}${g[2]}-${s[0]}`;
}

// 새 오답 입력의 기본값: 학생 학년 + 현재 학기
export const defaultTermFor = (student, d = new Date()) => termOf(student?.grade || student?.schoolGrade, currentSemesterNo(d));

// 이미 저장된 오답의 학기: ① 입력된 term ② 오답의 학년·학기 ③ 학생 학년 + 기록 월(추정)
export function noteTerm(note, student) {
  if (/^[EMH][1-6]-[12]$/.test(String(note?.term || ''))) return { term: note.term, guessed: false };
  const fromNote = termOf(note?.grade, note?.semester);
  if (fromNote) return { term: fromNote, guessed: false };
  const when = new Date(note?.sessionDate || note?.createdAt || Date.now());
  const t = defaultTermFor(student, Number.isNaN(when.getTime()) ? new Date() : when);
  return { term: t, guessed: true };
}

// 📅 학기 순서 비교 — 'E6-2' < 'M1-1' < 'M1-2' < 'M2-1' …
export const termRank = (t) => {
  const m = String(t || '').match(/^([EMH])([1-6])-([12])$/);
  return m ? 'EMH'.indexOf(m[1]) * 20 + Number(m[2]) * 2 + Number(m[3]) : null;
};

// 📅 오답 정리 기준(student.wrongNoteCutoff, 예 'M1-2')보다 앞 학기의 오답인가
//   학년·학기를 모르는 오답은 정리하지 않는다 (false).
export function isBeforeCutoff(note, cutoff) {
  const c = termRank(cutoff);
  if (c === null) return false;
  const t = /^[EMH][1-6]-[12]$/.test(String(note?.term || '')) ? note.term : termOf(note?.grade, note?.semester);
  const r = termRank(t);
  return r !== null && r < c;
}

export const noteTextbookName = (note) =>
  (note?.textbook === '기타' || note?.textbook === '교재') ? (note?.customTextbook || note?.textbookName || '') : (note?.textbook || '');

// 문제 DB 가 아는 교재 계열(바이블·쎈 계열)만 보낸다 — 나머지는 어차피 '교재없음'
export const isBankSeries = (name) => /바이블|쎈/.test(String(name || ''));

async function callBank(action, payload) {
  const user = auth.currentUser;
  if (!user) throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  let res;
  try {
    res = await fetch('/api/problembank', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch (e) { throw new Error('서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.'); }
  let body = {};
  try { body = await res.json(); } catch (e) {}
  if (res.ok) return body;
  if (body.error === 'unauthenticated') throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  if (body.error === 'forbidden') throw new Error('선생님·원장 계정만 문제 DB 를 쓸 수 있습니다.');
  if (body.error === 'not_configured') throw new Error('문제 DB 연결 설정(Vercel 환경 변수)이 아직 없습니다. 원장님께 문의해 주세요.');
  if (body.error === 'bad_request') throw new Error('보낼 오답이 없거나 너무 많습니다 (한 번에 400개까지).');
  if (body.error === 'bank_failed') throw new Error('문제 DB 가 응답하지 않았습니다. 잠시 뒤 다시 시도해 주세요.');
  if (body.error === 'twins_not_installed') throw new Error('문제 DB 에 쌍둥이 문제 기능(08_twin_problems.sql)이 아직 설치되지 않았습니다. Supabase SQL Editor 에서 실행해 주세요.');
  throw new Error(`문제 DB 서버 오류 (${res.status})`);
}

// notes: [{ textbook, term, page, number }] → 같은 순서의 결과 배열
export async function matchWrongNotes(notes) {
  const body = await callBank('match', { notes });
  const out = new Array(notes.length).fill(null);
  (body.results || []).forEach((r) => { const i = Number(r.seq) - 1; if (i >= 0 && i < out.length) out[i] = r; });
  return out;
}

// 쌍둥이 문제: targets [{ key, type_id, misconception_ids }] → 창작 문항 배열 (각 항목의 key 로 원래 오답을 찾는다)
export async function fetchTwins(targets, { exclude = [], perTarget = 1 } = {}) {
  const out = [];
  for (let i = 0; i < targets.length; i += 200) {
    const body = await callBank('twins', { targets: targets.slice(i, i + 200), exclude: [...exclude, ...out.map((r) => r.itemId).filter(Boolean)], perTarget });
    out.push(...(body.results || []));
  }
  return out;
}

// 서버 결과 → 오답 노트 항목에 저장할 `bank` 필드 (정답·본문은 저장하지 않는다)
export function bankFieldFrom(r, term, guessed) {
  // 📦 연결 안 된 오답은 결과를 짧게 (학생 문서 용량 절약) — 상태·학기·시각만
  if ((r?.status || '') !== '연결됨') {
    return { status: r?.status || '결과없음', term, ...(guessed ? { termGuessed: true } : {}), matchedAt: new Date().toISOString() };
  }
  return {
    status: r?.status || '결과없음',
    term,
    termGuessed: !!guessed,
    textbookId: r?.textbookId || null,
    itemId: r?.itemId ?? null,
    typeId: r?.typeId || null,
    typeName: r?.typeName || null,
    difficulty: r?.difficulty ?? null,
    // 실제 연결된 쪽·인쇄 번호 (2026-11-19 '근처 쪽' 패치: 학생이 p.168 로 적어도 실제 p.169 에서 찾을 수 있다)
    page: r?.page ?? null,
    printedNo: r?.printedNo || null,
    ...(r?.matchNote ? { matchNote: r.matchNote } : {}),
    misconceptions: (r?.misconceptions || []).map((m) => ({ id: m.id, name: m.name, wrong: m.wrong ?? null })),
    matchedAt: new Date().toISOString(),
  };
}
