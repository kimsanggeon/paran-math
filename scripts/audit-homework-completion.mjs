// 📚 전 학생 숙제 완료 표시 전수 검사
//   학생 화면(App.jsx activeTab==='homework')과 '동일한 로직'을 그대로 포팅해,
//   선생님이 완료로 입력했는데 학생 화면에서 미완료로 표시되는 건이 있는지 검사한다.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);

// ── App.jsx 학생 화면과 동일한 판정 로직 ──
const isCompletedStatus = (v) => v === true || v === 'completed';
const normalizeTitle = (t) => (t || '').toString().toLowerCase().replace(/[\s\-~\.\:_,]+/g, '');

// 선생님이 '완료로 의도한' 값인지 (완료 계열 전체)
const TEACHER_DONE_VALUES = new Set([true, 'completed']);
// 명시적 미완료 계열 (의도적으로 미완료)
const TEACHER_NOTDONE_VALUES = new Set([false, 'incomplete', 'partial', 'no-textbook', 'absent', '', null, undefined]);

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

const main = async () => {
  console.log('========= 📚 전 학생 숙제 완료 표시 전수 검사 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));
  console.log(`대상 학생: ${students.length}명\n`);

  const problems = [];   // 완료로 입력했는데 미완료로 표시되는 건
  const unknownVals = new Map(); // 처음 보는 completed 값
  const summary = [];

  for (const st of students) {
    const report = await loadReport(st.name);

    // 학생 화면과 동일하게 목록 구성
    const directHomework = (st.homework || []).map(hw => ({
      title: hw.title, dueDate: hw.dueDate, raw: hw.completed,
      completed: isCompletedStatus(hw.completed), source: 'direct',
    }));
    const reportHomework = [];
    (report?.sessions || []).forEach(session => {
      (session.assignments || []).forEach(a => {
        const tb = a.textbook === '기타' ? a.customTextbook : a.textbook;
        if (tb) reportHomework.push({
          title: `${tb} ${a.pages || ''}`.trim(), dueDate: a.dueDate || session.date,
          raw: a.completed, completed: isCompletedStatus(a.completed),
          source: 'report/assignment', sessionDate: session.date,
        });
      });
      (session.lessonContents || []).filter(c => c.isAssignment).forEach(c => {
        const tb = c.textbook === '기타' ? c.customTextbook : c.textbook;
        if (tb) reportHomework.push({
          title: `${tb} ${c.pages || ''}`.trim(), dueDate: c.dueDate || session.date,
          raw: c.completed, completed: isCompletedStatus(c.completed),
          source: 'report/lessonContent', sessionDate: session.date,
        });
      });
    });

    // 학생 화면과 동일한 병합(어느 한쪽이라도 완료면 완료)
    const map = new Map();
    [...directHomework, ...reportHomework].forEach(hw => {
      const key = `${normalizeTitle(hw.title)}__${hw.dueDate || ''}`;
      const ex = map.get(key);
      if (!ex) map.set(key, { ...hw, raws: [hw.raw] });
      else map.set(key, { ...ex, completed: ex.completed || hw.completed, raws: [...ex.raws, hw.raw] });
    });
    const merged = [...map.values()];
    const doneCount = merged.filter(h => h.completed).length;

    // ⚠️ 문제 탐지: 원본 값 중 '완료 의도'가 있는데 최종 표시가 미완료인 항목
    merged.forEach(h => {
      const hasDoneIntent = h.raws.some(r => TEACHER_DONE_VALUES.has(r));
      if (hasDoneIntent && !h.completed) {
        problems.push({ student: st.name, title: h.title, dueDate: h.dueDate, raws: h.raws });
      }
      // 알 수 없는 값 수집 (완료/미완료 어느 쪽으로도 분류 안 되는 값)
      h.raws.forEach(r => {
        if (!TEACHER_DONE_VALUES.has(r) && !TEACHER_NOTDONE_VALUES.has(r)) {
          const k = JSON.stringify(r);
          unknownVals.set(k, (unknownVals.get(k) || 0) + 1);
        }
      });
    });

    summary.push({ name: st.name, total: merged.length, done: doneCount, sessions: report?.sessions?.length || 0 });
  }

  console.log('━━━ ⚠️ 완료 입력했는데 미완료로 표시되는 건 ━━━');
  if (problems.length === 0) console.log('  ✅ 없음 — 모든 완료 입력이 학생 화면에 완료로 표시됨');
  else problems.forEach(p => console.log(`  ${p.student} · ${p.title} · ${p.dueDate} · 원본값=${JSON.stringify(p.raws)}`));

  console.log('\n━━━ ❓ 완료/미완료로 분류되지 않는 알 수 없는 값 ━━━');
  if (unknownVals.size === 0) console.log('  ✅ 없음 — 모든 값이 정상 분류됨');
  else [...unknownVals.entries()].forEach(([v, c]) => console.log(`  ⚠️ ${v} → ${c}건 (미완료로 처리됨. 완료로 봐야 한다면 로직 보완 필요)`));

  console.log('\n━━━ 📊 학생별 숙제 현황 (상위 12명) ━━━');
  summary.filter(s => s.total > 0).sort((a, b) => b.total - a.total).slice(0, 12)
    .forEach(s => console.log(`  ${s.name.padEnd(6)} 숙제 ${String(s.total).padStart(3)}건 · 완료 ${String(s.done).padStart(3)}건 (${s.total ? Math.round(s.done / s.total * 100) : 0}%)`));
  const noHw = summary.filter(s => s.total === 0);
  console.log(`\n  숙제 0건인 학생: ${noHw.length}명${noHw.length ? ' — ' + noHw.map(s => s.name).join(', ') : ''}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
