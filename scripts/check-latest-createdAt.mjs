// 가장 최근에 입력된 wrong note들 확인 (createdAt 기준)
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
  const ref = doc(db, 'storage', 'paran__wrongProblems');
  const snap = await getDoc(ref);
  if (!snap.exists()) { console.log('문서 없음'); return; }
  const data = snap.data();
  const v = data.value || data.data;
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  if (!Array.isArray(arr)) { console.log('파싱 실패'); return; }
  console.log('전체 wrong note 수:', arr.length);

  // createdAt 분포 — 날짜별 카운트
  const byDate = {};
  arr.forEach(p => {
    const date = String(p.createdAt || '').slice(0, 10);
    if (!byDate[date]) byDate[date] = 0;
    byDate[date]++;
  });
  console.log('\n========= createdAt 날짜별 분포 =========');
  Object.entries(byDate).sort((a, b) => b[0].localeCompare(a[0])).forEach(([d, c]) => {
    console.log('  ', d, ':', c, '건');
  });

  // 가장 최근 createdAt 5건
  console.log('\n========= 가장 최근 createdAt 상위 5건 =========');
  const sorted = arr.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  sorted.slice(0, 5).forEach(p => {
    console.log('  ', {
      createdAt: p.createdAt,
      studentName: p.studentName,
      textbook: p.textbook,
      sessionDate: p.sessionDate,
      problemNumber: p.problemNumber,
      page: p.page,
    });
  });

  // 학생별 최신 createdAt
  console.log('\n========= 학생별 가장 최근 createdAt =========');
  const studentLatest = {};
  arr.forEach(p => {
    const sid = p.studentId || p.studentName || 'unknown';
    const ca = String(p.createdAt || '');
    if (!studentLatest[sid] || ca > studentLatest[sid].createdAt) {
      studentLatest[sid] = { createdAt: ca, name: p.studentName, count: 0 };
    }
  });
  // 카운트 추가
  arr.forEach(p => {
    const sid = p.studentId || p.studentName || 'unknown';
    if (studentLatest[sid]) studentLatest[sid].count++;
  });
  Object.entries(studentLatest)
    .sort((a, b) => b[1].createdAt.localeCompare(a[1].createdAt))
    .slice(0, 10)
    .forEach(([sid, info]) => {
      console.log('  ', info.name || sid, '→', info.createdAt.slice(0, 10), '(총', info.count, '건)');
    });

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
