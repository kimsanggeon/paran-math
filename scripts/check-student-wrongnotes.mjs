// 특정 학생의 student.wrongNotes 분포 확인 — 6월 입력이 있는지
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
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => { all.push(d.data()); });

  console.log('전체 학생 수:', all.length);

  // 각 학생의 wrongNotes 배열 분석
  console.log('\n========= 학생별 wrongNotes 분포 =========');
  const summary = all
    .filter(s => Array.isArray(s.wrongNotes) && s.wrongNotes.length > 0)
    .map(s => {
      const notes = s.wrongNotes;
      const dates = new Set(notes.map(n => String(n.createdAt || '').slice(0, 10)).filter(Boolean));
      const latest = notes.reduce((max, n) => {
        const ca = String(n.createdAt || '');
        return ca > max ? ca : max;
      }, '');
      return {
        name: s.name,
        id: s.id,
        count: notes.length,
        latest: latest.slice(0, 10),
        uniqueDates: dates.size,
      };
    })
    .sort((a, b) => b.latest.localeCompare(a.latest));

  summary.slice(0, 15).forEach(s => {
    console.log(`   ${s.name}: ${s.count}건, 최근 입력 ${s.latest}, ${s.uniqueDates}개 날짜`);
  });

  // 6월 입력이 있는 학생
  console.log('\n========= 6월 (2026-06) 입력 wrongNote 있는 학생 =========');
  const june = summary.filter(s => s.latest.startsWith('2026-06'));
  if (june.length === 0) {
    console.log('   ❌ 6월 입력 wrongNote가 있는 학생 없음');
  } else {
    june.forEach(s => console.log('  ', s));
  }

  // 5월 이후 입력이 있는 학생
  console.log('\n========= 5월 이후 (2026-05+) 입력 wrongNote 있는 학생 =========');
  const may = summary.filter(s => s.latest >= '2026-05');
  if (may.length === 0) console.log('   ❌ 없음');
  else may.forEach(s => console.log('  ', s));

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
