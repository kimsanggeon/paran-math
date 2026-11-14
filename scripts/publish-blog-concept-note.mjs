// 📝 블로그 글 발행: 개념노트·백지테스트 업그레이드 (2026-10-19)
//   본문: docs/blog-concept-note-upgrade.md  → academies/default/blog/concept-note-blank-test
//   실행: node scripts/publish-blog-concept-note.mjs          (미리보기)
//         node scripts/publish-blog-concept-note.mjs --apply  (저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';
import { readFile } from 'node:fs/promises';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const slug = 'concept-note-blank-test';
const content = (await readFile(new URL('../docs/blog-concept-note-upgrade.md', import.meta.url), 'utf8')).replace(/\r\n?/g, '\n');
const ref = doc(db, 'academies', 'default', 'blog', slug);
const prev = await getDoc(ref);
const now = new Date().toISOString();
const data = {
  slug,
  title: '🧠 몰입관은 또 한 번 앞서 갑니다 — 푸는 수학에서 설명하는 수학으로, 개념노트·백지테스트 업그레이드',
  summary: '풀 줄 아는 것과 설명할 줄 아는 것은 다릅니다. 파란수학학원 몰입관이 오래 해 온 개념노트와 백지테스트를 단원 성격별 양식, 쌍둥이 문제, 전략 문항, 수업 체크 연동으로 학생 한 명 한 명에게 맞춰 업그레이드했고, 맞힐 때까지 반복되는 무한 반복 오답테스트를 새로 도입했습니다. 고등·중등 실제 노트와 테스트로 보여 드립니다.',
  tags: ['개념노트', '백지테스트', '몰입관', '파란수학학원', '학습습관', '오답관리', '수업체크', '중등수학', '고등수학', '학부모안내'],
  author: '파란수학학원 몰입관',
  coverImage: '/blog/cover-concept-note.svg',
  status: 'published',
  likeCount: prev.exists() ? (prev.data().likeCount || 0) : 0,
  createdAt: prev.exists() ? (prev.data().createdAt || now) : now,
  publishedAt: prev.exists() ? (prev.data().publishedAt || now) : now,
  updatedAt: now,
  content,
};
console.log(prev.exists() ? '기존 글 갱신' : '새 글', slug, '| 본문', content.length, '자 | 이미지', (content.match(/!\[/g) || []).length, '장');
const imgs = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]);
const { existsSync } = await import('node:fs');
imgs.forEach((p) => console.log(existsSync(new URL('../public' + p, import.meta.url)) ? '  ✔' : '  ✖ 없음', p));
if (APPLY) { await setDoc(ref, data); console.log('✅ 저장했습니다 → /blog/' + slug); } else console.log('(미리보기 — --apply)');
process.exit(0);
