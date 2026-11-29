// 학습 보고서에서 최근 세션 + 오답 확인
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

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
  // storage 컬렉션에서 보고서 키 검색 (paran__report:{name} 패턴)
  const snap = await getDocs(collection(db, 'storage'));
  let reportCount = 0;
  let totalRecentSessions = 0;
  const recentByStudent = {};

  snap.forEach(d => {
    if (d.id.startsWith('paran__report:')) {
      reportCount++;
      const data = d.data();
      const v = data.value;
      if (!v) return;
      try {
        const report = typeof v === 'string' ? JSON.parse(v) : v;
        const studentName = d.id.replace('paran__report:', '');
        const sessions = report.sessions || [];
        // 2026-05 이후 세션만
        const recentSessions = sessions.filter(s => s.date && s.date >= '2026-05-01');
        if (recentSessions.length > 0) {
          recentByStudent[studentName] = recentSessions.map(s => ({
            date: s.date,
            wrongInProblemSets: (s.problemSets || []).reduce((sum, ps) => sum + (ps.wrongProblemsList || []).length, 0),
            tests: (s.tests || []).length,
          }));
          totalRecentSessions += recentSessions.length;
        }
      } catch (e) {}
    }
  });

  console.log('총 보고서 수:', reportCount);
  console.log('5월 이후 세션 가진 학생:', Object.keys(recentByStudent).length);
  console.log('5월 이후 세션 총 개수:', totalRecentSessions);

  // 가장 최근 세션
  const allRecent = [];
  Object.entries(recentByStudent).forEach(([name, sessions]) => {
    sessions.forEach(s => allRecent.push({ name, ...s }));
  });
  allRecent.sort((a, b) => b.date.localeCompare(a.date));
  console.log('\n========= 가장 최근 세션 상위 10건 =========');
  allRecent.slice(0, 10).forEach(s => {
    console.log('   ', s.date, s.name, '— 오답', s.wrongInProblemSets, '건, 시험', s.tests, '건');
  });

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
