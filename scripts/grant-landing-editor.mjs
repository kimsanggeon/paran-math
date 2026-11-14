// 랜딩 페이지 편집 권한 부여 — node scripts/grant-landing-editor.mjs 윤지영 [다른이름...]
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const names = process.argv.slice(2);
const all = (await getDoc(doc(db, 'academies', 'default', 'data', 'teachers'))).data().teachers || [];
const cur = (await getDoc(doc(db, 'academies', 'default', 'data', 'landingEditors'))).data() || {};
const ids = new Set(cur.teacherIds || []);
names.forEach(n => { const t = all.find(x => x.name === n); if (!t) { console.log('❌ 선생님 없음:', n); return; } ids.add(String(t.id)); });
const list = all.filter(t => ids.has(String(t.id)));
await setDoc(doc(db, 'academies', 'default', 'data', 'landingEditors'), { teacherIds: list.map(t => String(t.id)), uids: list.map(t => `t_${t.id}`), names: list.map(t => t.name), updatedAt: new Date().toISOString() });
console.log('✅ 편집 권한:', list.map(t => `${t.name}(${t.id})`).join(', '));
process.exit(0);
