// 📦 오답 노트 용량 관리 — 학생 문서(Firestore 1문서 최대 1MB)가 넘치지 않게
//   2026-11-14: 수업 기록 → 오답 노트 연동이 고쳐지면서, 저장 한 번에 그동안 쌓인 틀린 문제(많게는 1,500개)가
//   한꺼번에 들어오게 됐다. 학생 문서가 1MB 를 넘으면 그 학생의 포인트·물방울·탑 저장까지 전부 실패하므로,
//   ① 빈 칸은 저장하지 않고(slimNote) ② 문서가 예산을 넘지 않을 만큼만 최근 것부터 넣는다(fitNotesToBudget).

// 비어 있으면 빼도 되는 칸 — 화면은 모두 '값이 있을 때만' 쓴다.
// textbook·page·problemNumber·sessionDate 는 중복 판정에 쓰이므로 비어 있어도 그대로 둔다.
const DROP_IF_EMPTY = ['wrongAnswer', 'correctAnswer', 'explanation', 'unit', 'selfReflection', 'customTextbook'];

export function slimNote(note) {
  if (!note || typeof note !== 'object') return note;
  const out = { ...note };
  DROP_IF_EMPTY.forEach((k) => { if (out[k] === '' || out[k] === null || out[k] === undefined) delete out[k]; });
  return out;
}

// 학생 문서 예산 — 1MB 한도 대비 여유를 두고 700KB (포인트·탑 기록이 계속 자라도 넘지 않게)
export const STUDENT_DOC_BUDGET = 700 * 1024;

const sizeOf = (v) => { try { return new Blob([JSON.stringify(v)]).size; } catch (e) { return JSON.stringify(v || '').length * 3; } };

// student 에 newNotes 를 더할 때 예산 안에 드는 것만 고른다 (수업일이 최근인 것부터)
//   → { notes: 넣을 오답(원래 순서 유지), skipped: 못 넣은 개수 }
export function fitNotesToBudget(student, newNotes, budget = STUDENT_DOC_BUDGET) {
  const list = Array.isArray(newNotes) ? newNotes : [];
  if (!list.length) return { notes: [], skipped: 0 };
  let room = budget - sizeOf(student);
  const total = list.reduce((s, n) => s + sizeOf(n) + 1, 0);
  if (total <= room) return { notes: list, skipped: 0 };
  const order = list.map((n, i) => i).sort((a, b) =>
    String(list[b].sessionDate || list[b].createdAt || '').localeCompare(String(list[a].sessionDate || list[a].createdAt || '')));
  const keep = new Set();
  for (const i of order) {
    const sz = sizeOf(list[i]) + 1;
    if (sz > room) break;
    room -= sz;
    keep.add(i);
  }
  return { notes: list.filter((_, i) => keep.has(i)), skipped: list.length - keep.size };
}

// 못 넣은 오답이 있으면 선생님께 알린다 — 같은 학생은 화면을 연 동안 한 번만
export function warnNoteBudget(name, skipped) {
  if (!skipped) return;
  console.warn(`📦 ${name}: 학생 기록 용량 한도 때문에 오래된 오답 ${skipped}개를 오답 노트에 옮기지 않았습니다.`);
  try {
    window.__noteBudgetWarned = window.__noteBudgetWarned || new Set();
    if (window.__noteBudgetWarned.has(name)) return;
    window.__noteBudgetWarned.add(name);
    alert(`${name} 학생은 오답이 아주 많아, 학생 기록 저장 공간이 넘치지 않도록 오래된 오답 ${skipped}개는 오답 노트에 옮기지 않았습니다.\n(수업 기록에는 그대로 남아 있고, 포인트·탑 층수 저장에는 영향이 없습니다.)`);
  } catch (e) { /* 알림 실패는 무시 */ }
}
