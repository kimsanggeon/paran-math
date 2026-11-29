// storage/paran__students 명부 블롭에서 같은 id 가 두 번 들어간 항목을 정리한다 (첫 항목 유지)
//   실행: node scripts/dedupe-students-blob.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const ref = doc(db, 'storage', 'paran__students');
const d = (await getDoc(ref)).data();
const list = JSON.parse(d.value);
const seen = new Set(); const out = [];
list.forEach((s) => { const k = String(s.id); if (seen.has(k)) return; seen.add(k); out.push(s); });
console.log(`명부 ${list.length}명 → ${out.length}명 (중복 ${list.length - out.length}건)`);
if (process.argv.includes('--apply')) { await setDoc(ref, { ...d, value: JSON.stringify(out), updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); }
process.exit(0);
