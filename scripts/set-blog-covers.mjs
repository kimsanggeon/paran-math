import { initializeApp } from 'firebase/app';
import { getFirestore, doc, updateDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const map = { 'lesson-check-guide': '/blog/cover-lesson-check.svg', 'parent-program-guide': '/blog/cover-parent-program.svg', 'tower-territory-student-guide': '/blog/cover-tower-guide.svg', 'vietnam-genius-momipgwan-study': '/blog/cover-vietnam.svg', '2028-daeip-gaepyeon-haksumo-gaide': '/blog/cover-2028.svg', 'odab-jeongbok-gajeong-haksub-5-dangye': '/blog/5steps-process.svg' };
for (const [slug, cover] of Object.entries(map)) { await updateDoc(doc(db, 'academies', 'default', 'blog', slug), { coverImage: cover }); console.log('✅', slug, cover); }
process.exit(0);
