// 🔒 보안 규칙 배포 후 확인 — 로그인하지 않은 브라우저가 무엇을 읽고 쓸 수 있는지 (읽기 시도만, 값은 출력 안 함)
//   node scripts/verify-lockdown.mjs
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, getDocs, collection, query, where, limit } from 'firebase/firestore';

const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math' }, 'lockdown-check');
const db = getFirestore(app);
const checks = [
  ['선생님 계정 문서', () => getDoc(doc(db, 'academies/default/data/teachers')), false],
  ['설정(관리자 비밀번호)', () => getDoc(doc(db, 'academies/default/data/settings')), false],
  ['통합 학생 명부', () => getDoc(doc(db, 'storage/paran__students')), false],
  ['학생 원본 문서 전체', () => getDocs(query(collection(db, 'academies/default/students'), limit(1))), false],
  ['storage 전체 목록', () => getDocs(query(collection(db, 'storage'), limit(1))), false],
  ['수업체크 기록', () => getDocs(query(collection(db, 'academies/default/lessonChecks'), limit(1))), false],
  ['학생 비밀번호 문서(아무 이름)', () => getDocs(query(collection(db, 'storage'), where('key', '>=', 'paran:pw:'), limit(1))), false],
  ['블로그 (공개여야 함)', () => getDocs(query(collection(db, 'academies/default/blog'), limit(1))), true],
];
let bad = 0;
for (const [label, fn, shouldRead] of checks) {
  let readable;
  try { await fn(); readable = true; } catch (e) { readable = false; }
  const good = readable === shouldRead;
  if (!good) bad++;
  console.log(`${good ? '✅' : '❌'} ${label}: ${readable ? '읽힘' : '막힘'}${good ? '' : ' ← 예상과 다름'}`);
}
console.log(bad ? `\n⚠️ 예상과 다른 항목 ${bad}개` : '\n모두 예상대로입니다.');
process.exit(bad ? 1 : 0);
