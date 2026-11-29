// 수업 체크 안내 블로그 보충 시간 표 — 숙제 '약간 미완료·일부 완료' 두 줄을 '해 온 비율' 기준 한 줄로 (2026-10-21)
//   node scripts/patch-blog-homework-percent.mjs [--apply]
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const ref = doc(db, 'academies', 'default', 'blog', 'lesson-check-guide');
const snap = await getDoc(ref); let content = snap.data().content || '';
const A = '| 숙제 약간 미완료 | +2분 |\n| 숙제 일부 완료 | +3분 |';
const B = '| 숙제 일부 완료 (90% ~ 30%) | **안 한 10%당 +1분** (90% 완료 1분 · 80% 2분 · 70% 3분 · 60% 4분 · 50% 5분 · 30% 7분) |';
const n = content.split(A).length - 1;
console.log(n === 1 ? '✔ 표 두 줄을 찾았습니다' : `✖ 찾지 못함 (${n}곳)`);
if (n === 1) content = content.replace(A, B);
// 입실 체크 항목 표의 '숙제' 줄
const A2 = '| 숙제 | 완료 · 약간 미완료 · 일부 완료 · 미완료 · 미지참 |';
const B2 = '| 숙제 | 완료 · 해 온 비율(90% ~ 30%) · 미완료 · 미지참 |';
const n2 = content.split(A2).length - 1; console.log(n2 === 1 ? '✔ 입실 체크 숙제 줄' : `· 입실 체크 숙제 줄 ${n2}곳 (건너뜀)`);
if (n2 === 1) content = content.replace(A2, B2);
if (APPLY && (n === 1 || n2 === 1)) { await updateDoc(ref, { content, updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); } else console.log('(미리보기 — --apply)');
process.exit(0);
