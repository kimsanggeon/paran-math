// 🔒 목록(학생 문서·명부 블롭)의 비밀번호 칸을 '잠금값'으로 채운다.
//   왜: 칸이 비어 있으면 업데이트 안 된 옛 버전 앱이 `비밀번호 || '0000'` 으로 비교해
//       아무 학생 이름 + 0000 으로 로그인이 됐다 (2026-09-16 16:53 명부 45명이 0000으로 채워진 것 확인).
//   잠금값은 맨 앞이 NUL 문자라 키보드로 입력할 수 없다 → 옛 앱에서는 로그인 자체가 막힌다.
//   진짜 비밀번호는 개인 문서(storage/paran__pw__{이름})에만 있고, 이 스크립트는 그것을 건드리지 않는다.
//   기본 드라이런 · --apply 로 실제 적용
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// App.jsx 의 PW_LOCKED 와 반드시 같은 값
const PW_LOCKED = String.fromCharCode(0) + 'locked:password-moved-to-paran-pw-docs';
const APPLY = process.argv.includes('--apply');
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
}, 'lock');
const db = getFirestore(app);

console.log(`════ 🔒 목록 비밀번호 칸 잠금 (${APPLY ? '⚠️ 실제 적용' : '드라이런'}) ════\n`);

// 안전장치: 모든 학생에게 개인 문서가 있어야 한다 (없으면 그 학생은 로그인 불가가 됨)
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const missing = [];
for (const d of snap.docs) {
  const n = d.data().name;
  const pd = await getDoc(doc(db, 'storage', `paran__pw__${n}`));
  if (!pd.exists()) missing.push(n);
}
if (missing.length) {
  console.log('❌ 개인 비밀번호 문서가 없는 학생:', missing.join(', '));
  console.log('   이대로 잠그면 이 학생들은 로그인할 수 없습니다. 중단합니다.');
  process.exit(1);
}
console.log(`✅ 학생 ${snap.size}명 모두 개인 비밀번호 문서 있음\n`);

const colTodo = snap.docs.filter(d => d.data().parentPassword !== PW_LOCKED || d.data().studentPassword !== PW_LOCKED);
const blobRef = doc(db, 'storage', 'paran__students');
const blobData = (await getDoc(blobRef)).data();
const blob = JSON.parse(blobData.value);
const blobTodo = blob.filter(s => s.parentPassword !== PW_LOCKED || s.studentPassword !== PW_LOCKED);
const blobZero = blob.filter(s => String(s.parentPassword) === '0000').length;
console.log(`학생 문서 잠글 대상: ${colTodo.length}건`);
console.log(`명부 잠글 대상: ${blobTodo.length}건 (그중 '0000'으로 채워져 있던 것 ${blobZero}건)`);

if (!APPLY) { console.log('\n드라이런 — 적용은 --apply'); process.exit(0); }

for (const d of colTodo) {
  await updateDoc(d.ref, { parentPassword: PW_LOCKED, studentPassword: PW_LOCKED });
}
console.log(`  ✅ 학생 문서 ${colTodo.length}건 잠금`);
const locked = blob.map(s => ({ ...s, parentPassword: PW_LOCKED, studentPassword: PW_LOCKED }));
await setDoc(blobRef, { ...blobData, value: JSON.stringify(locked), updatedAt: new Date().toISOString() });
console.log(`  ✅ 명부 ${locked.length}건 잠금`);
console.log('\n완료 — 옛 버전 앱에서 0000 로그인이 더 이상 되지 않습니다.');
process.exit(0);
