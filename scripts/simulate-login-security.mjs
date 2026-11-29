// 🧪 옛 버전 앱 / 새 버전 앱의 로그인 비교 로직을 실제 데이터로 재현 (비밀번호 미출력)
//   옛 앱: student.parentPassword || '0000'  (목록에서 읽음)
//   새 앱: 개인 문서(paran__pw__) 우선, 없으면 목록 값
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'sim');
const db = getFirestore(app);

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const blob = JSON.parse((await getDoc(doc(db, 'storage', 'paran__students'))).data().value);
const blobBy = new Map(blob.map(s => [s.name, s]));
let oldColHole = 0, oldBlobHole = 0, newOk = 0, newHole = 0, total = 0;
for (const d of snap.docs) {
  const s = d.data();
  if (s.status === 'withdrawn' || s.status === 'transferred') continue;
  total++;
  // ── 옛 앱: 컬렉션(1순위)·명부(2순위) 어느 쪽에서 읽어도 0000이 통하는지
  if ('0000' === (s.parentPassword || '0000')) oldColHole++;
  const b = blobBy.get(s.name);
  if (b && '0000' === (b.parentPassword || '0000')) oldBlobHole++;
  // ── 새 앱: 개인 문서로 비교
  const pd = await getDoc(doc(db, 'storage', `paran__pw__${s.name}`));
  const v = pd.exists() ? JSON.parse(pd.data().value) : null;
  const expected = (v ? v.parentPassword : s.parentPassword) || '0000';
  if (expected === '0000') newHole++;          // 0000으로 뚫리는가
  else if (v && v.parentPassword) newOk++;      // 진짜 비밀번호로 확인하는가
}
console.log(`재원생 ${total}명 기준\n`);
console.log('── 옛 버전 앱 (업데이트 안 된 기기) ──');
console.log(`  학생 문서 경로로 '0000' 로그인 가능: ${oldColHole}명 ${oldColHole ? '❌' : '✅ 막힘'}`);
console.log(`  명부 경로로 '0000' 로그인 가능:     ${oldBlobHole}명 ${oldBlobHole ? '❌' : '✅ 막힘'}`);
console.log('\n── 새 버전 앱 ──');
console.log(`  '0000'으로 뚫리는 계정:             ${newHole}명 ${newHole ? '❌' : '✅ 없음'}`);
console.log(`  진짜 비밀번호로 로그인 확인:        ${newOk}명 ${newOk === total ? '✅ 전원' : '⚠️'}`);
process.exit(0);
