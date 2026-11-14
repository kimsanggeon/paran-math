// 수업 체크 안내 블로그(lesson-check-guide)의 보충 시간 표에 📓 오답노트 기준 두 줄을 넣는다 (2026-10-19)
//   실행: node scripts/patch-blog-wrongnote-rules.mjs          (미리보기 — 표의 줄을 모두 보여 준다)
//         node scripts/patch-blog-wrongnote-rules.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const ref = doc(db, 'academies', 'default', 'blog', 'lesson-check-guide');
const snap = await getDoc(ref);
let content = snap.data().content || '';
const lines = content.split('\n');
lines.forEach((l, i) => { if (/^\|.*분/.test(l)) console.log(`${i + 1}: ${l}`); });
const NEW = [
  '| 📓 오답노트 미작성 | **+5분** |',
  '| 📓 오답노트 안 푼 개수 누적 20개 (10/19부터) | **+30분** (20개마다 · 부과 후 누적 0부터) |',
];
if (content.includes(NEW[0])) { console.log('이미 들어 있습니다'); process.exit(0); }
// 자리이탈(교정 행동) 줄 바로 뒤에 넣는다
const idx = lines.findIndex((l) => /^\|.*자리이탈.*분/.test(l));
if (idx < 0) { console.log('✖ 자리이탈 줄을 찾지 못했습니다'); process.exit(1); }
lines.splice(idx + 1, 0, ...NEW);
console.log(`→ ${idx + 2}번째 줄 뒤에 추가:`); NEW.forEach((l) => console.log('   ' + l));
if (APPLY) { await updateDoc(ref, { content: lines.join('\n'), updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); } else console.log('(미리보기 — --apply)');
process.exit(0);
