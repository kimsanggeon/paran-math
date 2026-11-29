// ─────────────────────────────────────────────────────────────────────────
// 오답 정복 블로그 글 — 인포그래픽 모바일 반응형 적용
// 기존 글의 마크다운에서 ![alt](url)을 ![alt](desktop||mobile)로 변환
// ─────────────────────────────────────────────────────────────────────────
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
const SLUG = 'odab-jeongbok-gajeong-haksub-5-dangye';

// 데스크탑 → 모바일 매핑
const MOBILE_MAP = {
  '/blog/5steps-process.svg': '/blog/mobile/5steps-process-m.svg',
  '/blog/forgetting-curve.svg': '/blog/mobile/forgetting-curve-m.svg',
  '/blog/4-causes.svg': '/blog/mobile/4-causes-m.svg',
};

const main = async () => {
  console.log('📝 오답 정복 블로그 글 인포그래픽 모바일 적용…');

  const ref = doc(db, 'academies', ACADEMY_ID, 'blog', SLUG);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    console.error('❌ 글을 찾을 수 없습니다:', SLUG);
    process.exit(1);
  }
  const post = snap.data();
  let content = post.content || '';

  // ![alt](url) → ![alt](url||mobile-url)
  let replacedCount = 0;
  for (const [desktop, mobile] of Object.entries(MOBILE_MAP)) {
    // 이미 ||이 있는 경우는 스킵
    const reAlready = new RegExp(`!\\[[^\\]]*\\]\\(${desktop.replace(/[.\/]/g, '\\$&')}\\|\\|`, 'g');
    if (reAlready.test(content)) {
      console.log(`  ⚠️  이미 반응형: ${desktop}`);
      continue;
    }
    const re = new RegExp(`(!\\[[^\\]]*\\]\\()(${desktop.replace(/[.\/]/g, '\\$&')})(\\))`, 'g');
    const before = content;
    content = content.replace(re, (m, p1, p2, p3) => `${p1}${p2}||${mobile}${p3}`);
    if (content !== before) {
      replacedCount++;
      console.log(`  ✅ ${desktop} → 모바일 추가`);
    } else {
      console.log(`  ⏭️  본문에 없음: ${desktop}`);
    }
  }

  if (replacedCount === 0) {
    console.log('✨ 변경 사항 없음 (이미 적용됐거나 본문에 이미지가 없음)');
    process.exit(0);
  }

  // updatedAt 갱신
  const updated = {
    ...post,
    content,
    updatedAt: new Date().toISOString(),
  };

  await setDoc(ref, updated);
  console.log(`✨ 완료 — ${replacedCount}개 인포그래픽 반응형 적용`);
  process.exit(0);
};

main().catch(err => {
  console.error('❌ 오류:', err);
  process.exit(1);
});
