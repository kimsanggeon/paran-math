// 통합 블롭에 남은 퇴원생 항목에 status를 부여 (학생 앱의 로그인 차단·랭킹 제외가 작동하도록)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const statusByName = new Map();
snap.forEach(d => { const s = d.data(); if (s.status === 'withdrawn' || s.status === 'transferred') statusByName.set(s.name, s.status); });

const ref = doc(db, 'storage', 'paran__students');
const b = await getDoc(ref);
const list = JSON.parse(b.data().value);
let n = 0;
const updated = list.map(s => {
  const st = statusByName.get(s?.name);
  if (st && !s.status) { n++; console.log(`  ${s.name} → status=${st} 부여`); return { ...s, status: st }; }
  return s;
});
if (n === 0) { console.log('부여할 항목 없음'); process.exit(0); }
await setDoc(ref, { value: JSON.stringify(updated) });
console.log(`✅ 블롭 ${n}명에 status 부여 완료 (학생 ${list.length}명 중)`);
process.exit(0);
