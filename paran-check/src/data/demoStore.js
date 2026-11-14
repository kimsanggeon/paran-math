// 데모 저장소 — Firebase 설정이 없을 때 이 기기(브라우저)에만 저장합니다.
// 아래 반·학생은 예시 데이터이며, 반 편성 화면에서 직접 만들고 지울 수 있습니다.
import { lessonCheckId } from '../config/integration.js';
import { todayStr, withDefaults, penaltyMin, computeBacklog, carryPlan } from '../lib/logic.js';

const KEY = 'paran-check:demo:v16';

// 예시용 — n일 전 날짜
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return todayStr(d); };

const CLASSES = [
  { id: 'imm-a', teacherUid: 'demo', teacherName: '김상건T', name: '몰입 A반', grades: ['중1', '중2'], grade: '중1·중2', days: ['mon', 'wed', 'fri'], startTime: '17:00', endTime: '19:00', schedule: '월·수·금 17:00~19:00', order: 0 },
  { id: 'imm-b', teacherUid: 'demo2', teacherName: '박강사T', name: '몰입 B반', grades: ['중3'], grade: '중3', days: ['mon', 'wed', 'fri'], startTime: '19:00', endTime: '21:00', schedule: '월·수·금 19:00~21:00', order: 1 },
  { id: 'imm-c', teacherUid: 'demo', teacherName: '김상건T', name: '몰입 C반', grades: ['고1', '고2'], grade: '고1·고2', days: ['tue', 'thu', 'sat'], startTime: '18:00', endTime: '20:30', schedule: '화·목·토 18:00~20:30', order: 2 },
];

const NAMES = {
  'imm-a': ['김도윤', '이서아', '박하준', '최지유', '정시우', '강예린', '윤건우', '한소율'],
  'imm-b': ['조은호', '임채원', '오지환', '서다인', '신우진', '권나연', '황민재'],
  'imm-c': ['송하람', '문태양', '배수아', '류지호', '안서진', '홍예준'],
};

function seedStudents() {
  const out = [];
  Object.entries(NAMES).forEach(([classId, names]) => {
    const c = CLASSES.find((x) => x.id === classId);
    const g = c.grades?.length === 1 ? c.grades[0] : (c.grades?.[0] || c.grade);
    names.forEach((name, i) => out.push({ id: `${classId}-s${i + 1}`, name, grade: g, classId }));
  });
  return out;
}

// 오늘 A반은 "수업 중" 상태로 미리 채워 둡니다 (첫 화면 예시)
function seedChecks() {
  const d = todayStr();
  const rows = {
    s1: { attendance: { status: 'present', lateMin: 0 }, homework: { status: 'done', percent: null, process: 'enough', quality: { selfGrade: true, markWrong: true }, fix: { total: 6, done: 6, doneAt: '17:24', timer: { runningSince: null, elapsedMs: 11 * 60000 } } }, conceptNote: 'done', blankNote: 'done', wrongNote: 'good', wrongNoteWrite: { total: 6, done: 6 }, wrongNoteSolve: { total: 6, done: 6 }, tests: { daily: { status: 'done', total: 4, done: 4 }, weekly: { status: 'done', total: 6, done: 6 } }, scores: { daily: { date: todayStr(), parts: { main: { total: 20, correct: 18 } } }, cumulative: { date: '', parts: { A: { total: 10, correct: 9, date: todayStr() }, B: { total: 10, correct: 8, date: daysAgo(2) }, C: { total: 10, correct: 10, date: daysAgo(5) } } } }, materialsMissing: [], focus: 5, startSpeed: 'quick', counts: { question: 3, explain: 1, water: 1 }, study: { timer: { runningSince: null, elapsedMs: 52 * 60000 }, endedAt: '18:05' }, accuracy: { solved: 18, correct: 16 } },
    s2: { attendance: { status: 'present', lateMin: 0 }, homework: { status: 'mostly', percent: 90, process: 'enough', quality: { selfGrade: true }, fix: { total: 5, done: 4, doneAt: null, timer: { runningSince: Date.now() - 6 * 60000, elapsedMs: 0 } } }, conceptNote: 'done', blankNote: 'partial', wrongNote: 'partial', wrongNoteWrite: { total: 8, done: 7 }, wrongNoteSolve: { total: 8, done: 5 }, tests: { daily: { status: 'partial', total: 5, done: 3 } }, scores: { daily: { date: todayStr(), parts: { main: { total: 20, correct: 15 } } } }, materialsMissing: [], focus: 4, startSpeed: 'quick', counts: { question: 1, water: 2, toilet: 1 }, study: { timer: { runningSince: Date.now() - 34 * 60000, elapsedMs: 0 }, endedAt: null }, accuracy: { solved: 15, correct: 14 } },
    s3: { attendance: { status: 'late', lateMin: 12 }, homework: { status: 'partial', percent: 50, process: 'weak', quality: {}, fix: { total: 8, done: 3, doneAt: null, timer: { runningSince: null, elapsedMs: 9 * 60000 } } }, conceptNote: 'partial', blankNote: 'undone', wrongNote: 'weak', wrongNoteWrite: { total: 9, done: 4 }, wrongNoteSolve: { total: 9, done: 2 }, tests: { daily: { status: 'undone', total: 5, done: 0 }, cumulative: { status: 'partial', total: 10, done: 4 } }, materialsMissing: ['wrongNote'], focus: 3, startSpeed: 'slow', counts: { offTask: 2, water: 3, toilet: 2 }, study: { timer: { runningSince: null, elapsedMs: 26 * 60000 }, endedAt: null }, accuracy: { solved: 10, correct: 6 } },
    s4: { attendance: { status: 'present', lateMin: 0 }, homework: { status: 'undone', percent: null, process: null, quality: {} }, wrongNote: 'none', wrongNoteWrite: { total: 5, done: 0 }, wrongNoteSolve: { total: 0, done: 0 }, materialsMissing: [], focus: 2, startSpeed: 'slow', counts: { phone: 2, offTask: 1, toilet: 2 }, study: { timer: { runningSince: null, elapsedMs: 18 * 60000 }, endedAt: null }, accuracy: { solved: 12, correct: 6 } },
    s5: { attendance: { status: 'present', lateMin: 0 }, homework: { status: 'done', percent: null, process: 'poor', quality: { markWrong: true }, fix: { total: 4, done: 4, doneAt: '17:41', timer: { runningSince: null, elapsedMs: 17 * 60000 } } }, conceptNote: 'done', blankNote: 'done', wrongNote: 'good', wrongNoteWrite: { total: 4, done: 4 }, wrongNoteSolve: { total: 4, done: 4 }, tests: { weekly: { status: 'done', total: 8, done: 8 }, mock: { status: 'partial', total: 12, done: 7 } }, scores: { mock: { groups: { r1_4: { date: daysAgo(7), rounds: { '1회': { total: 20, correct: 17, date: daysAgo(21) }, '2회': { total: 20, correct: 18, date: daysAgo(14) }, '3회': { total: 20, correct: 16, date: daysAgo(7) }, '4회': { total: 20, correct: 19, date: todayStr() } } }, r5_8: { date: '', rounds: { '5회': { total: 0, correct: 0 }, '6회': { total: 0, correct: 0 }, '7회': { total: 0, correct: 0 }, '8회': { total: 0, correct: 0 } } }, r9_12: { date: '', rounds: { '9회': { total: 0, correct: 0 }, '10회': { total: 0, correct: 0 }, '11회': { total: 0, correct: 0 }, '12회': { total: 0, correct: 0 } } } } } }, materialsMissing: [], focus: 4, startSpeed: 'quick', counts: { explain: 2 }, study: { timer: { runningSince: null, elapsedMs: 47 * 60000 }, endedAt: '18:03' }, accuracy: { solved: 20, correct: 20 } },
    s6: { attendance: { status: 'absent', lateMin: 0 } },
    s7: { attendance: { status: 'present', lateMin: 0 }, homework: { status: 'mostly', percent: 70, process: 'enough', quality: {}, fix: { total: 3, done: 2, doneAt: null } }, conceptNote: 'done', blankNote: 'partial', wrongNote: 'partial', wrongNoteWrite: { total: 6, done: 4 }, wrongNoteSolve: { total: 6, done: 3 }, materialsMissing: [] },
    s8: { attendance: { status: 'present', lateMin: 0 } },
  };
  const checks = {};
  Object.entries(rows).forEach(([k, record]) => {
    checks[lessonCheckId(d, 'imm-a', `imm-a-${k}`)] = { date: d, classId: 'imm-a', studentId: `imm-a-${k}`, record };
  });
  return checks;
}

// 지난 수업 누적 예시 (studentId → { penaltyMin, solveDone, writeDone, lessons })
function seedPast() {
  return {
    'imm-a-s1': { penaltyMin: 0, solveDone: 41, writeDone: 44, lessons: 11 },
    'imm-a-s2': { penaltyMin: 6, solveDone: 33, writeDone: 38, lessons: 11 },
    'imm-a-s3': { penaltyMin: 48, solveDone: 17, writeDone: 26, lessons: 10 },
    'imm-a-s4': { penaltyMin: 55, solveDone: 9, writeDone: 14, lessons: 9 },
    'imm-a-s5': { penaltyMin: 10, solveDone: 38, writeDone: 40, lessons: 11 },
    'imm-a-s7': { penaltyMin: 12, solveDone: 22, writeDone: 29, lessons: 10 },
  };
}

function fresh() {
  return {
    seedDate: todayStr(),
    classes: CLASSES,
    students: seedStudents(),
    checks: seedChecks(),
    past: seedPast(),
    makeups: {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s.seedDate === todayStr()) return s;
      // 날짜가 바뀌면 오늘자 예시만 다시 채움 (반 편성과 지난 기록은 유지)
      const seeded = s.classes.some((c) => c.id === 'imm-a') ? seedChecks() : {};
      return { ...s, seedDate: todayStr(), checks: { ...s.checks, ...seeded }, past: s.past || seedPast(), makeups: s.makeups || {} };
    }
  } catch { /* 저장소가 막혀 있으면 메모리로만 동작 */ }
  return fresh();
}

const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function createDemoStore() {
  let state = load();
  const checkSubs = new Set();
  const rosterSubs = new Set();
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* noop */ } };
  persist();
  const emitChecks = () => checkSubs.forEach((fn) => fn());
  const emitRoster = () => { persist(); rosterSubs.forEach((fn) => fn()); };

  return {
    mode: 'demo',
    onAuth(cb) { cb({ uid: 'demo', name: '원장님 (데모)', role: 'director' }); return () => {}; },
    signIn: async () => {},
    signOut: async () => {},

    subscribeRoster(cb) {
      const run = () => cb({ classes: [...state.classes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), students: state.students });
      rosterSubs.add(run); run();
      return () => rosterSubs.delete(run);
    },

    subscribeChecks({ date, classId }, cb) {
      const run = () => {
        const map = {};
        Object.values(state.checks).forEach((v) => { if (v.date === date && v.classId === classId) map[v.studentId] = v.record; });
        cb(map, { fromCache: false, pending: false });
      };
      checkSubs.add(run); run();
      return () => checkSubs.delete(run);
    },

    // 학생별 누적 집계 — 기간 내 기록 합계 + 예시용 과거 누적
    subscribeTotals({ classId, since, date }, cb) {
      const run = () => {
        const map = {};
        const bucket = (sid) => map[sid] || (map[sid] = { penaltyMin: 0, solveDone: 0, solveTotal: 0, writeDone: 0, lessons: 0, wn: [], wnBacklog: 0, wnBacklogMin: 0 });
        Object.values(state.checks).forEach((v) => {
          if (v.classId !== classId) return;
          const r0 = withDefaults(v.record);
          if (r0.attendance?.status && v.date !== date) bucket(v.studentId).wn.push({ date: v.date, writeTotal: r0.wrongNoteWrite.total, writeDone: r0.wrongNoteWrite.done, solveTotal: r0.wrongNoteSolve.total, solveDone: r0.wrongNoteSolve.done, backlogMin: r0.wrongNoteBacklog?.min || 0, backlogCount: r0.wrongNoteBacklog?.count || 0, adjust: r0.wrongNoteBacklogAdjust?.n || 0, wrongNote: r0.wrongNote, penaltyMin: penaltyMin(r0) });
          if (v.date < since) return;
          const r = r0;
          const t = bucket(v.studentId);
          t.penaltyMin += penaltyMin(r);
          t.solveDone += Math.min(r.wrongNoteSolve.done, r.wrongNoteSolve.total || r.wrongNoteSolve.done);
          t.solveTotal += r.wrongNoteSolve.total;
          t.writeDone += Math.min(r.wrongNoteWrite.done, r.wrongNoteWrite.total || r.wrongNoteWrite.done);
          t.lessons += 1;
        });
        // 📌 지난 수업의 '다음 수업 예고' (데모)
        const prevRows = {};
        Object.values(state.checks).forEach((v) => {
          if (v.classId !== classId || !date || v.date >= date || !v.record?.attendance?.status) return;
          (prevRows[v.studentId] = prevRows[v.studentId] || []).push({ date: v.date, record: v.record });
        });
        Object.entries(prevRows).forEach(([sid, rows]) => { const plan = carryPlan(rows, date); if (plan) bucket(sid).carry = { from: plan.from, plan }; });
        Object.entries(state.past || {}).forEach(([sid, past]) => {
          if (!state.students.find((s) => s.id === sid && s.classId === classId)) return;
          const t = bucket(sid);
          t.penaltyMin += past.penaltyMin || 0;
          t.solveDone += past.solveDone || 0;
          t.writeDone += past.writeDone || 0;
          t.lessons += past.lessons || 0;
        });
        Object.values(map).forEach((t) => { t.wn.sort((a, b) => a.date.localeCompare(b.date)); t.wnBacklog = computeBacklog(t.wn, date).prior; t.wnBacklogMin = t.wn.reduce((s, x) => s + x.backlogMin, 0); });
        cb(map);
      };
      checkSubs.add(run); run();
      return () => checkSubs.delete(run);
    },

    // 이미 보충을 마친 시간(분)
    subscribeMakeups(cb) {
      const run = () => cb({ ...(state.makeups || {}) }, { ...(state.makeupsWn || {}) });
      rosterSubs.add(run); run();
      return () => rosterSubs.delete(run);
    },

    async clearMakeup(studentId, minutes, type = 'done', reason = '', tag = '') {
      const prev = state.makeups?.[studentId] || 0;
      const prevWn = state.makeupsWn?.[studentId] || 0;
      state = { ...state, makeups: { ...state.makeups, [studentId]: prev + minutes }, makeupsWn: { ...(state.makeupsWn || {}), [studentId]: prevWn + (tag === 'wrongnote' ? minutes : 0) } };
      emitRoster();
    },

    async reorderClasses(orderedIds) {
      state = { ...state, classes: state.classes.map((c) => ({ ...c, order: orderedIds.indexOf(c.id) })) };
      persist(); emitRoster();
    },

    async moveChecks({ classId, from, to, studentIds = null }) {
      const moved = [], skipped = []; const checks = { ...state.checks };
      Object.entries(state.checks).forEach(([id, v]) => {
        if (v.date !== from || v.classId !== classId || (studentIds && !studentIds.includes(v.studentId))) return;
        const nid = lessonCheckId(to, classId, v.studentId);
        if (checks[nid]) { skipped.push(v.studentName || v.studentId); return; }
        checks[nid] = { ...v, date: to, movedFrom: from }; delete checks[id]; moved.push(v.studentName || v.studentId);
      });
      state = { ...state, checks }; persist(); emitChecks();
      return { moved, skipped };
    },

    async saveCheck({ date, classId, student, record, flags, summary }) {
      const id = lessonCheckId(date, classId, student.id);
      state = { ...state, checks: { ...state.checks, [id]: { date, classId, studentId: student.id, studentName: student.name, record, flags, summary, updatedAt: Date.now() } } };
      persist();
      emitChecks();
    },

    // ── 반 편성 ───────────────────────────────
    async createClass(data) {
      const id = uid('cls');
      state = {
        ...state,
        classes: [...state.classes, { id, order: state.classes.length, teacherUid: 'demo', teacherName: '원장님 (데모)', ...data }],
      };
      emitRoster();
      return id;
    },
    async updateClass(id, patch) {
      state = { ...state, classes: state.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
      emitRoster();
    },
    async deleteClass(id) {
      // 학생은 지우지 않고 '미배정'으로 돌립니다.
      state = {
        ...state,
        classes: state.classes.filter((c) => c.id !== id),
        students: state.students.map((s) => (s.classId === id ? { ...s, classId: null } : s)),
      };
      emitRoster();
    },
    async createStudents(classId, list) {
      const added = list.map((st) => ({ id: uid('stu'), classId, active: true, teacherUid: 'demo', teacherName: '원장님 (데모)', ...st }));
      state = { ...state, students: [...state.students, ...added] };
      emitRoster();
      return added.map((s) => s.id);
    },
    async updateStudent(id, patch) {
      state = { ...state, students: state.students.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
      emitRoster();
    },
    async deleteStudent(id) {
      state = { ...state, students: state.students.filter((s) => s.id !== id) };
      emitRoster();
    },

    reset() { state = fresh(); persist(); emitRoster(); emitChecks(); },
  };
}
