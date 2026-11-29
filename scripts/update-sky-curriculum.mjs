// SKY 블로그 2편 — 2022 개정 교육과정 반영 + 검증 안내문 제거
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const ACADEMY_ID = 'default';

// 텍스트 치환 규칙 — 2022 개정 교육과정 적용
const replaceCurriculum = (content) => {
  let c = content;
  // 글 1: "고1 수학 상권 시작" → "공통수학1 시작"
  c = c.replace(/\*\*고1 수학 상권\*\* 시작/g, '**공통수학1** 시작 (2022 개정 교육과정)');
  // 글 1: "고1 수학 상·하 완성" → "공통수학1·공통수학2 완성"
  c = c.replace(/\*\*고1 수학 상·하 완성\*\*/g, '**공통수학1·공통수학2 완성**');
  c = c.replace(/\*\*고1 수학 상·하\*\*까지/g, '**공통수학1·공통수학2**까지');
  // 글 1: "수학 1 (확률·통계) 맛보기" → "대수 맛보기"
  c = c.replace(/가능하면 수학 1 \(확률·통계\) 맛보기/g, '가능하면 **대수** 맛보기 (2022 개정 교육과정)');
  // 글 2: "고1 수학까지 완성" → "공통수학1·공통수학2까지 완성"
  c = c.replace(/\*\*고1 수학까지 완성\*\*/g, '**공통수학1·공통수학2까지 완성** (2022 개정)');
  // 일반: "고1 수학" 단독 언급 (이주안 인용 안에 있는 것 제외)
  // 본문 안내 부분 — 이주안 인용 외부의 "고1 수학" → 첫 등장이 인용이므로 신중하게
  return c;
};

// 끝부분 검증 안내문 제거
const removeDisclaimer = (content) => {
  let c = content;
  // 글 1의 disclaimer 블록
  c = c.replace(/\n+⚠️ 본 글의 모든 주장은 deep-research[\s\S]*?제외되었습니다\.\s*$/m, '');
  // 글 2의 disclaimer 블록
  c = c.replace(/\n+⚠️ 본 글의 모든 통계와 사례는 deep-research[\s\S]*?처리했습니다\.\s*$/m, '');
  return c;
};

const updatePost = async (slug) => {
  const ref = doc(db, 'academies', ACADEMY_ID, 'blog', slug);
  const snap = await getDoc(ref);
  if (!snap.exists()) { console.log('❌', slug, '없음'); return; }
  const post = snap.data();
  let content = post.content || '';

  const before = content;
  content = replaceCurriculum(content);
  content = removeDisclaimer(content);

  if (content === before) {
    console.log(' ⏭️ ', slug, '— 변경 없음 (이미 적용됨)');
    return;
  }
  await setDoc(ref, { ...post, content, updatedAt: new Date().toISOString() });
  console.log('  ✅', slug, '— 업데이트 완료');
};

const main = async () => {
  console.log('📝 SKY 블로그 2편 — 2022 개정 교육과정 + disclaimer 제거…');
  await updatePost('seoul-uimedi-suhak-4-wonchik');
  await updatePost('naesin-107-suneung-12nyeon-mindset');
  console.log('✨ 완료');
  process.exit(0);
};

main().catch(err => { console.error('❌', err); process.exit(1); });
