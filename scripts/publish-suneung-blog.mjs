// 📝 블로그 발행 — 수능 서술·논술형 개편과 몰입관 프로그램
//   academies/default/blog 컬렉션에 docId=slug 로 등록 (기존 글과 동일 스키마)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const DRY = process.argv.includes('--dry');

const SLUG = 'suneung-seosul-nonsulhyeong-gaepyeon';
const MD_PATH = process.argv.find(a => a.startsWith('--md='))?.slice(5);

const main = async () => {
  if (!MD_PATH) { console.error('❌ --md=<경로> 로 본문 마크다운 파일을 지정하세요'); process.exit(1); }
  const content = await readFile(MD_PATH, 'utf8');
  const now = new Date().toISOString();

  const ref = doc(db, 'academies', 'default', 'blog', SLUG);
  const existing = await getDoc(ref);

  const post = {
    slug: SLUG,
    title: '수능 전 과목 절대평가·서술형 도입 검토 — 우리 아이 수학, 무엇이 달라져야 할까',
    summary: '국가교육위원회가 수능 전 과목 절대평가와 서술·논술형 문항 도입을 검토하고 있습니다. 조선일보 단독 보도와 한겨레 보도를 정리하고, 답을 고르는 공부에서 과정을 설명하는 공부로 넘어가는 이 변화에 파란수학학원 몰입관이 어떻게 대비해 왔는지 학년별 실천법과 함께 말씀드립니다.',
    content,
    tags: ['수능개편', '서술형논술형', '절대평가', '국가교육위원회', '수학학습법', '학부모교육', '몰입관프로그램'],
    coverImage: '/blog/suneung-seosul-nonsulhyeong.svg',
    author: '파란수학학원 몰입관',
    status: 'published',
    publishedAt: existing.exists() ? (existing.data().publishedAt || now) : now,
    createdAt: existing.exists() ? (existing.data().createdAt || now) : now,
    updatedAt: now,
    likeCount: existing.exists() ? (existing.data().likeCount || 0) : 0,
  };

  console.log(`========= 📝 블로그 ${existing.exists() ? '수정' : '신규 발행'} ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  console.log(`  slug   : ${post.slug}`);
  console.log(`  title  : ${post.title}`);
  console.log(`  status : ${post.status}`);
  console.log(`  tags   : ${post.tags.join(', ')}`);
  console.log(`  본문   : ${content.length.toLocaleString()}자 · ${content.split('\n').length}줄`);
  console.log(`  요약   : ${post.summary.slice(0, 60)}...`);

  if (DRY) { console.log('\n(DRY RUN — 저장 안 함)'); process.exit(0); }
  await setDoc(ref, post);
  console.log(`\n✨ 발행 완료 → https://paran-math.vercel.app/blog/${SLUG}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
