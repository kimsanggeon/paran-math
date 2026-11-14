// 🗑️ 공지 1건 삭제: node scripts/delete-notice.mjs <storageKey(paran__notices)> <id>
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' });
const db = getFirestore(app);
const [key, id] = process.argv.slice(2);
const ref = doc(db, 'storage', key); const d = await getDoc(ref);
const data = d.data(); const list = JSON.parse(data.value);
const target = list.find(n => String(n.id) === String(id));
if (!target) { console.log('해당 id 없음'); process.exit(1); }
console.log('삭제:', target.title, '(', String(target.createdAt).slice(0, 10), ')');
await setDoc(ref, { ...data, value: JSON.stringify(list.filter(n => String(n.id) !== String(id))), updatedAt: new Date().toISOString() });
const after = JSON.parse((await getDoc(ref)).data().value); console.log('남은 공지:', after.length, '건');
process.exit(0);
