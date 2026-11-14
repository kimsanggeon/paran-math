import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' });
const db = getFirestore(app);
for (const k of ['paran__notices', 'paran__notices__director']) {
  const d = await getDoc(doc(db, 'storage', k)); if (!d.exists()) { console.log(k, '없음'); continue; }
  const list = JSON.parse(d.data().value);
  console.log(k, list.length, '건'); list.forEach(n => console.log(`   id=${n.id} ${String(n.createdAt).slice(0, 10)} [${n.type}] ${n.title} (${n.author})`));
}
process.exit(0);
