// 🔍 전체 학생 숙제 데이터 정밀 진단 — 어떤 학생·어떤 숙제가 완료인데 기한 초과로 보이는지 찾기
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

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

const normalizeTitle = (t) => (t || '').toString().toLowerCase().replace(/[\s\-~\.\:_,]+/g, '');
const isCompletedStatus = (v) => v === true || v === 'completed';

const main = async () => {
  const today = new Date().toISOString().split('T')[0];
  console.log(`========= 🔍 숙제 데이터 진단 (오늘: ${today}) =========\n`);

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  const problemCases = [];
  const suspiciousCases = [];

  for (const st of allStudents) {
    if (!st.name || st.status === 'graduated') continue;

    // 1. student.homework
    const directHW = (st.homework || []);

    // 2. reportData.sessions.assignments + lessonContents
    const report = await loadReport(st.name);
    const reportHW = [];
    if (report?.sessions) {
      report.sessions.forEach(session => {
        (session.assignments || []).forEach(a => {
          const tb = a.textbook === '기타' ? a.customTextbook : a.textbook;
          if (tb) reportHW.push({
            title: `${tb} ${a.pages || ''}`.trim(),
            dueDate: a.dueDate || session.date,
            completed: a.completed,  // 원본값
            completedResolved: isCompletedStatus(a.completed),
            source: 'session.assignments',
            sessionDate: session.date,
          });
        });
        (session.lessonContents || []).filter(c => c.isAssignment).forEach(c => {
          const tb = c.textbook === '기타' ? c.customTextbook : c.textbook;
          if (tb) reportHW.push({
            title: `${tb} ${c.pages || ''}`.trim(),
            dueDate: c.dueDate || session.date,
            completed: c.completed,
            completedResolved: isCompletedStatus(c.completed),
            source: 'session.lessonContents',
            sessionDate: session.date,
          });
        });
      });
    }

    // 3. 각 숙제별로 최근 마감 확인 (오늘 기준 지난 것 위주)
    const allHW = [
      ...directHW.map(h => ({ ...h, completedResolved: isCompletedStatus(h.completed), source: 'student.homework' })),
      ...reportHW,
    ];

    // 4. 정규화 dedup 후 pending & overdue 판단
    const map = new Map();
    allHW.forEach(hw => {
      const key = `${normalizeTitle(hw.title)}__${hw.dueDate || ''}`;
      const existing = map.get(key);
      if (!existing) map.set(key, { ...hw, sources: [hw.source] });
      else {
        const merged = { ...existing, sources: [...existing.sources, hw.source] };
        if (hw.completedResolved) merged.completedResolved = true;
        map.set(key, merged);
      }
    });
    const merged = Array.from(map.values());
    const overdue = merged.filter(h => !h.completedResolved && h.dueDate && h.dueDate < today);

    // 5. 원본 상태별 분석 — 문자열이 애매한 경우
    directHW.forEach(hw => {
      if (isCompletedStatus(hw.completed)) return;
      if (!hw.dueDate || hw.dueDate >= today) return;
      // 이 항목이 기한 초과인데, 보고서에는 완료로 저장된 게 있는지 확인
      const normKey = normalizeTitle(hw.title);
      const reportMatch = reportHW.find(r => normalizeTitle(r.title) === normKey && r.dueDate === hw.dueDate);
      if (reportMatch) {
        if (reportMatch.completedResolved) {
          problemCases.push({
            student: st.name,
            title: hw.title,
            reportTitle: reportMatch.title,
            dueDate: hw.dueDate,
            directCompleted: hw.completed,
            reportCompleted: reportMatch.completed,
            reason: '보고서엔 완료지만 student.homework 미완료 (병합돼야 함)',
          });
        } else {
          // 두 곳 모두 미완료 → 실제 기한초과
        }
      } else {
        // student.homework만 있고 보고서엔 없음 → 실제 기한초과
      }
    });

    // 6. 보고서 assignments 중 status가 특이한 것
    reportHW.forEach(r => {
      if (!r.dueDate || r.dueDate >= today) return;
      if (r.completedResolved) return;
      // 애매한 상태값 있는지
      if (r.completed && r.completed !== false && r.completed !== 'incomplete') {
        suspiciousCases.push({
          student: st.name,
          title: r.title,
          dueDate: r.dueDate,
          rawCompleted: r.completed,
          source: r.source,
        });
      }
    });

    // 7. 그리고 병합 후 overdue인 항목 나열 (참고용)
    if (overdue.length > 0 && overdue.length <= 3) {
      console.log(`📌 ${st.name}: 기한 초과 ${overdue.length}건`);
      overdue.forEach(h => {
        console.log(`   • ${h.title} (마감 ${h.dueDate}) — 출처: [${h.sources.join(', ')}]`);
        console.log(`     원본 completed값: ${JSON.stringify(h.completed)} / 해석: ${h.completedResolved}`);
      });
    }
  }

  console.log('\n\n========= 🚨 매칭 안 되어 잘못 표시되는 케이스 =========');
  if (problemCases.length === 0) {
    console.log('   ✅ 없음 — 데이터가 서로 정합함');
  } else {
    problemCases.forEach(c => {
      console.log(`\n   [${c.student}] ${c.title}`);
      console.log(`   마감: ${c.dueDate}`);
      console.log(`   student.homework 원본: ${JSON.stringify(c.directCompleted)}`);
      console.log(`   session.assignments 원본: ${JSON.stringify(c.reportCompleted)}`);
      console.log(`   문제: ${c.reason}`);
      console.log(`   (제목 정규화 매칭됨 — 새 로직에서는 병합되어 완료 표시될 것)`);
    });
  }

  console.log('\n\n========= ⚠️ 애매한 status 값 =========');
  if (suspiciousCases.length === 0) {
    console.log('   ✅ 없음 — 모두 표준 값 (completed/incomplete/false)');
  } else {
    suspiciousCases.slice(0, 20).forEach(c => {
      console.log(`   [${c.student}] ${c.title} (마감 ${c.dueDate}) → completed = ${JSON.stringify(c.rawCompleted)}`);
    });
    if (suspiciousCases.length > 20) console.log(`   +${suspiciousCases.length - 20}건 더`);
  }

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
