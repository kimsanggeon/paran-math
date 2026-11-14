// 📝 블로그 글 발행: 학부모 게시판 개설 안내 (2026-11-11)
//   본문: docs/blog-parent-board.md  → academies/default/blog/parent-board-open
//   보안 규칙 배포(2026-11-11) 뒤라 Admin SDK 로 쓴다.
//   실행: node scripts/publish-blog-parent-board.mjs --key=C:\keys\paran-math-sa.json          (미리보기)
//         node scripts/publish-blog-parent-board.mjs --key=C:\keys\paran-math-sa.json --apply  (저장)
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { db, APPLY } from './lib/admin-env.mjs';

const slug = 'parent-board-open';
const content = (await readFile(new URL('../docs/blog-parent-board.md', import.meta.url), 'utf8')).replace(/\r\n?/g, '\n');
const ref = db.doc(`academies/default/blog/${slug}`);
const prev = await ref.get();
const now = new Date().toISOString();
const data = {
  slug,
  title: '👪 학부모님의 말씀을 먼저 듣겠습니다 — 몰입관 학부모 게시판을 열었습니다',
  summary: '파란수학학원 몰입관이 재원생 학부모 전용 게시판을 열었습니다. 학부모님의 요구를 듣고 학원 운영에 참고하기 위해서입니다. 남기신 글은 원장이 직접 읽고 답글을 드리며, 다른 학부모님께 보이고 싶지 않은 내용은 비밀글로 쓰실 수 있습니다. 게시판을 만든 이유와 들어가는 방법을 안내합니다.',
  tags: ['학부모게시판', '학부모소통', '건의', '비밀글', '학원운영', '몰입관', '파란수학학원', '학부모안내'],
  author: '파란수학학원 몰입관',
  coverImage: '/blog/cover-parent-board.svg',
  status: 'published',
  likeCount: prev.exists ? (prev.data().likeCount || 0) : 0,
  createdAt: prev.exists ? (prev.data().createdAt || now) : now,
  publishedAt: prev.exists ? (prev.data().publishedAt || now) : now,
  updatedAt: now,
  content,
};
console.log(prev.exists ? '기존 글 갱신' : '새 글', slug, '| 본문', content.length, '자 | 이미지', (content.match(/!\[/g) || []).length, '장');
const imgs = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
imgs.forEach((p) => console.log(existsSync(new URL('../public' + p, import.meta.url)) ? '  ✔' : '  ✖ 없음', p));
if (APPLY) { await ref.set(data); console.log('✅ 저장했습니다 → /blog/' + slug); } else console.log('(미리보기 — --apply)');
process.exit(0);
