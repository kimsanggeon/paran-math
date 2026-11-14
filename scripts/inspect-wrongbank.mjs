// 학생들의 wrongbank 데이터 구조를 직접 점검
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';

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

const main = async () => {
  // wrongProblems 전역 스토리지에서 확인
  try {
    const ref = doc(db, 'storage', 'paran__wrongProblems');
    const snap = await getDoc(ref);
    if (!snap.exists()) { console.log('paran:wrongProblems 문서 없음'); return; }
    const data = snap.data();
    const v = data.value || data.data;
    const arr = typeof v === 'string' ? JSON.parse(v) : v;
    if (!Array.isArray(arr)) { console.log('파싱 실패 또는 배열 아님'); return; }
    console.log('총 wrong note 수:', arr.length);
    if (arr.length === 0) return;

    // 첫 학생 한 명의 데이터 점검
    const byStudent = {};
    arr.forEach(p => {
      const key = p.studentName || p.studentId || 'unknown';
      if (!byStudent[key]) byStudent[key] = [];
      byStudent[key].push(p);
    });
    const topStudents = Object.entries(byStudent).sort((a, b) => b[1].length - a[1].length).slice(0, 3);
    topStudents.forEach(([name, items]) => {
      console.log(`\n======= ${name} — ${items.length}건 =======`);
      // 같은 textbook+date 그룹 분석
      const groups = {};
      items.forEach(p => {
        const k = `${p.textbook || '-'} ${p.customTextbook || ''} ${p.sessionDate || p.date || '-'}`;
        if (!groups[k]) groups[k] = [];
        groups[k].push(p);
      });
      const topGroups = Object.entries(groups).sort((a, b) => b[1].length - a[1].length).slice(0, 3);
      topGroups.forEach(([gk, gitems]) => {
        console.log(`\n  그룹 [${gk}] — ${gitems.length}건`);
        // 처음 5개 샘플
        gitems.slice(0, 5).forEach(p => {
          console.log('   ', JSON.stringify({
            problemNumber: p.problemNumber,
            page: p.page,
            sessionDate: p.sessionDate,
            createdAt: p.createdAt,
            nextReviewDate: p.nextReviewDate,
          }));
        });
      });
    });
  } catch (e) { console.error(e); }
  process.exit(0);
};
main();
