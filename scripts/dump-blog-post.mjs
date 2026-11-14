// 블로그 글 구조 확인용: node scripts/dump-blog-post.mjs [slug]
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const slug = process.argv[2];
if (!slug) {
  const all = await getDocs(collection(db, 'academies', 'default', 'blog'));
  all.forEach((d) => { const v = d.data(); console.log(d.id, '|', v.title, '|', v.date || v.createdAt, '|', v.category || '', '|', v.cover || v.coverImage || '', '| pub:', v.published); });
} else {
  const s = await getDoc(doc(db, 'academies', 'default', 'blog', slug));
  const v = s.data(); const { content, ...rest } = v;
  console.log(JSON.stringify(rest, null, 1));
  console.log('--- content head ---'); console.log(String(content).slice(0, 2500));
  console.log('--- image refs ---'); (String(content).match(/!\[[^\]]*\]\([^)]+\)|<img[^>]+>/g) || []).slice(0, 10).forEach((m) => console.log(m));
}
process.exit(0);
