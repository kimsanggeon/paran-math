// 지금 '실제로 로그인에 쓰이는 값'(개인 문서)에서 기본값을 세어 본다 (값은 출력 안 함)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'cur');
const db = getFirestore(app);
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const rows = [];
for (const d of snap.docs) {
  const s = d.data();
  if (s.status === 'withdrawn' || s.status === 'transferred') continue;
  const pd = await getDoc(doc(db, 'storage', `paran__pw__${s.name}`));
  const v = pd.exists() ? JSON.parse(pd.data().value) : null;
  rows.push({ name: s.name, parent: String(v?.parentPassword ?? ''), student: String(v?.studentPassword ?? '') });
}
const def = rows.filter(r => r.parent === '0000');
console.log(`재원생 ${rows.length}명`);
console.log(`학부모 비밀번호가 '0000'인 학생: ${def.length}명${def.length ? ' → ' + def.map(r => r.name).join(', ') : ''}`);
console.log(`학생 비밀번호 비어 있음(학부모 것으로 로그인): ${rows.filter(r => !r.student).length}명`);
process.exit(0);
