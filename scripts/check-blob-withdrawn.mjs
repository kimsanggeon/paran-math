// 통합 블롭(paran__students)에 퇴원생·status 필드가 어떻게 저장돼 있는지 확인
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, collection, getDocs } from 'firebase/firestore';
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);

// A. students 컬렉션의 퇴원생 명단
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const withdrawn = [];
snap.forEach(d => { const s = d.data(); if (s.status === 'withdrawn' || s.status === 'transferred') withdrawn.push(s.name); });
console.log(`students 컬렉션 퇴원·전원: ${withdrawn.length}명 → ${withdrawn.join(', ') || '(없음)'}`);

// B. 블롭 확인
const b = await getDoc(doc(db, 'storage', 'paran__students'));
const list = JSON.parse(b.data().value);
console.log(`\n블롭 학생 수: ${list.length}명`);
const withStatus = list.filter(s => s.status);
console.log(`status 필드가 있는 항목: ${withStatus.length}개 ${withStatus.map(s => `${s.name}=${s.status}`).join(', ')}`);
const wdInBlob = list.filter(s => withdrawn.includes(s.name));
console.log(`퇴원생이 블롭에 존재: ${wdInBlob.length}명 → ${wdInBlob.map(s => `${s.name}(status=${s.status || '없음!'})`).join(', ') || '(없음)'}`);
process.exit(0);
