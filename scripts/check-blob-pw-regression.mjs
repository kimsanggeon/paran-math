// 명부에 되살아난 비밀번호가 '진짜 값'인지 '기본값 0000'인지, 언제 누가 썼는지 (값 미출력)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import crypto from 'node:crypto';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'reg');
const db = getFirestore(app);
const h = (v) => crypto.createHash('sha256').update(String(v ?? '')).digest('hex').slice(0, 10);
const bd = (await getDoc(doc(db, 'storage', 'paran__students'))).data();
const blob = JSON.parse(bd.value);
console.log('명부 마지막 저장:', bd.updatedAt, '(KST', new Date(bd.updatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ')');
console.log('명부 항목 수:', blob.length, '· 크기', (bd.value.length / 1024).toFixed(0), 'KB\n');
let real = 0, fake0000 = 0, differ = 0, noDoc = 0;
for (const s of blob) {
  if (s.parentPassword === undefined && s.studentPassword === undefined) continue;
  const pd = await getDoc(doc(db, 'storage', `paran__pw__${s.name}`));
  if (!pd.exists()) { noDoc++; continue; }
  const v = JSON.parse(pd.data().value);
  const same = h(s.parentPassword) === h(v.parentPassword) && h(s.studentPassword || '') === h(v.studentPassword || '');
  if (same) real++;
  else if (String(s.parentPassword) === '0000') fake0000++;
  else differ++;
}
console.log(`진짜 비밀번호와 같음: ${real}명`);
console.log(`기본값 '0000'으로 채워짐: ${fake0000}명`);
console.log(`다른 값: ${differ}명 · 개인문서 없음: ${noDoc}명`);
// 옛 버전 앱의 흔적: 옛 코드는 퇴원생까지 명부에 넣었고 status 필드를 추가하기 전 형태
const withStatus = blob.filter(s => s.status).length;
console.log(`\n퇴원/전원 표시(status) 있는 항목: ${withStatus}명 — 옛 코드도 넣던 필드`);
process.exit(0);
