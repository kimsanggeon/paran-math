// 수업 체크 안내 블로그의 보충 시간 표만 새 기준으로 고친다 (2026-10-02 하향).
//   글 전체를 덮어쓰지 않고, 표의 해당 줄만 바꾼다 — 관리 화면에서 고친 다른 내용은 그대로 둔다.
//   실행: node scripts/patch-blog-makeup-minutes.mjs          (미리보기)
//         node scripts/patch-blog-makeup-minutes.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
});
const db = getFirestore(app);
const APPLY = process.argv.includes('--apply');

const PAIRS = [
  ['| 숙제 일부 완료 | +5분 |', '| 숙제 일부 완료 | +3분 |'],
  ['| 숙제 미완료 · 미지참 | +15분 |', '| 숙제 미완료 · 미지참 | +10분 |'],
  ['| 풀이과정 약간 미흡 | +5분 |', '| 풀이과정 약간 미흡 | +3분 |'],
  ['| 풀이과정 많이 미흡 | +10분 |', '| 풀이과정 많이 미흡 | +7분 |'],
  ['자리이탈 | **1회당 +5분** |', '자리이탈 | **1회당 +3분** |'],
];

const ref = doc(db, 'academies', 'default', 'blog', 'lesson-check-guide');
const snap = await getDoc(ref);
if (!snap.exists()) { console.log('글이 없습니다'); process.exit(1); }
let content = snap.data().content || '';
for (const [a, b] of PAIRS) {
  const n = content.split(a).length - 1;
  console.log(`${n === 1 ? '✔' : '✖'} ${a}  →  ${b}  (${n}곳)`);
  if (n === 1) content = content.replace(a, b);
}
// 표 밖에 남은 보충 시간 숫자가 있는지 보여 준다
content.split('\n').forEach((l, i) => { if (/보충/.test(l) && /\d+분/.test(l)) console.log(`   · ${i + 1}: ${l.slice(0, 100)}`); });
if (APPLY) { await updateDoc(ref, { content, updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); }
else console.log('(미리보기 — 저장하려면 --apply)');
process.exit(0);
