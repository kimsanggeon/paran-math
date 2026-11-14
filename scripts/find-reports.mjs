// 보고서 데이터가 어디에 있는지 찾기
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
  // 1) storage 컬렉션의 모든 문서 키 확인 (report 패턴 포함)
  console.log('========= storage 컬렉션 doc 키 (report·wrong 관련) =========');
  const snap = await getDocs(collection(db, 'storage'));
  const reportKeys = [];
  snap.forEach(d => {
    if (d.id.includes('report') || d.id.includes('wrong')) {
      reportKeys.push(d.id);
    }
  });
  reportKeys.slice(0, 30).forEach(k => console.log('  ', k));
  console.log('총', reportKeys.length, '개 (보고서·오답 관련)');

  // 2) academies/default/reports 컬렉션
  try {
    const rsnap = await getDocs(collection(db, 'academies', 'default', 'reports'));
    console.log('\n========= academies/default/reports 컬렉션 =========');
    let rCount = 0;
    let latestSession = '';
    let latestStudent = '';
    rsnap.forEach(d => {
      rCount++;
      const data = d.data();
      const sessions = data.sessions || [];
      sessions.forEach(s => {
        if (s.date && s.date > latestSession) {
          latestSession = s.date;
          latestStudent = d.id;
        }
      });
    });
    console.log('총 보고서 수:', rCount);
    console.log('가장 최근 세션:', latestSession, '(' + latestStudent + ')');
  } catch (e) { console.log('reports 컬렉션 오류:', e.message); }

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
