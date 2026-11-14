// 수업 체크 안내 블로그 보충 시간 표 — 2026-10-11 개정 (교정 행동 2분 · 착수 지연 · 질문 감면)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const PAIRS = [
  ['| 휴대폰 · 딴짓/잡담 · 졸음 · 자리이탈 | **1회당 +3분** |', '| 휴대폰 · 딴짓/잡담 · 졸음 · 자리이탈 · 착수 지연 | **1회당 +2분** |\n| 🙋 질문 · 설명/발표 | **1회당 −1분** (그날 수업 태도 보충만, 하루 최대 −3분) |'],
];
const ref = doc(db, 'academies', 'default', 'blog', 'lesson-check-guide');
let content = (await getDoc(ref)).data().content || '';
for (const [a, b] of PAIRS) { const n = content.split(a).length - 1; console.log(`${n === 1 ? '✔' : '✖'} ${a.slice(0, 50)} (${n}곳)`); if (n === 1) content = content.replace(a, b); }
if (APPLY) { await updateDoc(ref, { content, updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); } else console.log('(미리보기 — --apply)');
process.exit(0);
