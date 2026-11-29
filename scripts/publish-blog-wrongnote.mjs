// 📝 블로그 글 발행: 오답노트 밀림 기준 안내 (2026-10-19)
//   본문: docs/blog-wrongnote-backlog.md → academies/default/blog/wrongnote-backlog-rules
//   실행: node scripts/publish-blog-wrongnote.mjs [--apply]
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const slug = 'wrongnote-backlog-rules';
const content = (await readFile(new URL('../docs/blog-wrongnote-backlog.md', import.meta.url), 'utf8')).replace(/\r\n?/g, '\n');
const ref = doc(db, 'academies', 'default', 'blog', slug);
const prev = await getDoc(ref);
const now = new Date().toISOString();
const data = {
  slug,
  title: '📓 오답노트는 밀리지 않습니다 — 10월 19일부터 달라지는 오답노트 기준 안내',
  summary: '오답노트 미작성은 보충 5분, 다시 풀어야 할 오답 중 안 푼 개수가 누적 20개가 되면 보충 30분이 붙습니다. 10월 19일부터 모든 학생이 0에서 출발하며, 학부모 페이지에서 날짜별 오답노트 현황과 밀림 누적을 바로 확인하실 수 있습니다.',
  tags: ['오답노트', '수업체크', '보충수업', '학부모안내', '몰입관', '파란수학학원', '오답관리', '학습습관'],
  author: '파란수학학원 몰입관',
  coverImage: '/blog/cover-wrongnote.svg',
  status: 'published',
  likeCount: prev.exists() ? (prev.data().likeCount || 0) : 0,
  createdAt: prev.exists() ? (prev.data().createdAt || now) : now,
  publishedAt: prev.exists() ? (prev.data().publishedAt || now) : now,
  updatedAt: now,
  content,
};
console.log(prev.exists() ? '기존 글 갱신' : '새 글', slug, '| 본문', content.length, '자');
if (APPLY) { await setDoc(ref, data); console.log('✅ 저장했습니다 → /blog/' + slug); } else console.log('(미리보기 — --apply)');
process.exit(0);
