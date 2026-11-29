// 📝 블로그 글 발행: 2학기 기말고사 대비 — 백지테스트·자체 제작 실전 모의고사·일요 모의고사 (2026-11-05)
//   본문: docs/blog-final-exam-prep.md  → academies/default/blog/final-exam-prep-2026-2
//   실행: node scripts/publish-blog-final-exam-prep.mjs          (미리보기)
//         node scripts/publish-blog-final-exam-prep.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const slug = 'final-exam-prep-2026-2';
const content = (await readFile(new URL('../docs/blog-final-exam-prep.md', import.meta.url), 'utf8')).replace(/\r\n?/g, '\n');
const ref = doc(db, 'academies', 'default', 'blog', slug);
const prev = await getDoc(ref);
const now = new Date().toISOString();
const data = {
  slug,
  title: '📝 시험장에 가기 전에, 시험을 먼저 치릅니다 — 몰입관의 2학기 기말고사 대비',
  summary: '시험 범위를 다 풀었다는 것과 시험 볼 준비가 되었다는 것은 다릅니다. 파란수학학원 몰입관은 백지테스트로 개념을 다시 굳히고, 학년별로 직접 만든 실전 모의고사로 기본부터 최상 문제까지 풀고, 매주 일요일 12시~3시 일요 모의고사를 시험과 똑같이 치른 뒤, 틀린 이유를 8가지 유형으로 나눠 부족한 곳을 채웁니다. 실제 시험지와 함께 보여 드립니다.',
  tags: ['기말고사', '시험대비', '실전모의고사', '일요모의고사', '백지테스트', '오답관리', '몰입관', '파란수학학원', '중등수학', '학부모안내'],
  author: '파란수학학원 몰입관',
  coverImage: '/blog/cover-final-prep.svg',
  status: 'published',
  likeCount: prev.exists() ? (prev.data().likeCount || 0) : 0,
  createdAt: prev.exists() ? (prev.data().createdAt || now) : now,
  publishedAt: prev.exists() ? (prev.data().publishedAt || now) : now,
  updatedAt: now,
  content,
};
console.log(prev.exists() ? '기존 글 갱신' : '새 글', slug, '| 본문', content.length, '자 | 이미지', (content.match(/!\[/g) || []).length, '장');
const imgs = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
imgs.forEach((p) => console.log(existsSync(new URL('../public' + p, import.meta.url)) ? '  ✔' : '  ✖ 없음', p));
if (APPLY) { await setDoc(ref, data); console.log('✅ 저장했습니다 → /blog/' + slug); } else console.log('(미리보기 — --apply)');
process.exit(0);
