import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const s = await getDocs(collection(db, 'academies', 'default', 'blog'));
s.forEach(d => { const p = d.data(); if (p.status !== 'published') return; const m = (p.content || '').match(/!\[[^\]]*\]\(([^)]+)\)/); console.log((p.publishedAt || '').slice(0, 10), d.id, '| cover:', p.coverImage || '-', '| firstImg:', m ? m[1] : '-'); });
process.exit(0);
