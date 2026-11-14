// ─────────────────────────────────────────────────────────────
// 🎌 공휴일·휴원일 — 몰입관 웹앱과 수업체크 앱이 같은 목록을 쓴다
//   ⚠️ paran-check/src/config/holidays.js 와 내용을 똑같이 유지할 것 (두 앱은 따로 배포됨)
//   · 법정 공휴일·대체공휴일(2026-10 ~ 2027) — 출처: superkts.com 공휴일표(2026-09-29 확인)
//   · 학원 자체 휴원일은 원장이 몰입관 웹앱에서 추가 → storage 문서 'paran:academy-closures' 에 저장
//   · 일요일은 자동 휴원 (SUNDAY_CLOSED_FROM 부터 — 그 전의 일요일은 예전 계산을 바꾸지 않으려고 그대로 둔다)
//   · 예외는 같은 목록에 { open:true } 로 넣는다 → 공휴일·일요일이어도 수업하는 날(보강)
//   이 날에는 수업이 없는 것으로 본다: 숙제 마감 벌점 없음, 나무 시듦 계산 제외, 수업체크는 '휴일' 안내
// ─────────────────────────────────────────────────────────────
export const PUBLIC_HOLIDAYS = {
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일(개천절)', '2026-10-09': '한글날', '2026-12-25': '크리스마스',
  '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴', '2027-02-09': '대체공휴일(설날)',
  '2027-03-01': '3·1절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)', '2027-05-05': '어린이날',
  '2027-05-13': '부처님 오신날', '2027-06-06': '현충일', '2027-08-15': '광복절', '2027-08-16': '대체공휴일(광복절)',
  '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절', '2027-10-04': '대체공휴일(개천절)', '2027-10-09': '한글날', '2027-10-11': '대체공휴일(한글날)',
  '2027-12-25': '크리스마스', '2027-12-27': '대체공휴일(크리스마스)',
};

export const SUNDAY_CLOSED_FROM = '2026-10-04';
const isSunday = (d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;

export const CLOSURES_KEY = 'paran:academy-closures'; // [{ date:'YYYY-MM-DD', name:'학원 휴원', open?:true }]
//   open:true → 공휴일이지만 수업을 하는 날(보강 등)로 지정 — 휴일 판정에서 뺀다

let closures = [];
export const setClosures = (list) => { closures = Array.isArray(list) ? list.filter(x => x && x.date) : []; };
export const getClosures = () => closures;

// 이 날짜가 수업 없는 날이면 { name, kind:'holiday'|'sunday'|'closure' }, 아니면 null
export function noClassInfo(date) {
  if (!date) return null;
  const d = String(date).slice(0, 10);
  const c = closures.find(x => x.date === d);
  if (c?.open) return null;
  if (c) return { name: c.name || '학원 휴원', kind: 'closure' };
  if (PUBLIC_HOLIDAYS[d]) return { name: PUBLIC_HOLIDAYS[d], kind: 'holiday' };
  if (d >= SUNDAY_CLOSED_FROM && /^\d{4}-\d{2}-\d{2}$/.test(d) && isSunday(d)) return { name: '일요일', kind: 'sunday' };
  return null;
}
export const isNoClassDay = (date) => !!noClassInfo(date);
// 원장·선생님이 직접 정한 예외(휴원 지정 / 수업하는 날 지정)가 있으면 그 항목
export const manualDay = (date) => closures.find(x => x.date === String(date).slice(0, 10)) || null;
