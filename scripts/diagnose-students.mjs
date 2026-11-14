// 학생 관리 데이터 정밀 진단 — 퇴원·관이동·중복
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';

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

const main = async () => {
  console.log('========= 🔍 학생 관리 데이터 진단 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));
  console.log(`총 문서: ${all.length}개\n`);

  // 1) 상태 분포
  const statusCount = {};
  all.forEach(s => { const st = s.status || '(없음)'; statusCount[st] = (statusCount[st] || 0) + 1; });
  console.log('--- 상태(status) 분포 ---');
  Object.entries(statusCount).forEach(([k, v]) => console.log(`   ${k}: ${v}명`));

  // 2) 이름 중복 (같은 이름 여러 문서)
  console.log('\n--- 🔴 이름 중복 (같은 이름 여러 문서) ---');
  const byName = {};
  all.forEach(s => {
    const n = (s.name || '').trim();
    if (!n) return;
    if (!byName[n]) byName[n] = [];
    byName[n].push(s);
  });
  const dupNames = Object.entries(byName).filter(([, arr]) => arr.length > 1);
  if (dupNames.length === 0) console.log('   (중복 없음)');
  else dupNames.forEach(([n, arr]) => {
    console.log(`\n   [${n}] ${arr.length}개 문서:`);
    arr.forEach(s => {
      console.log(`     - docId=${s.docId} · id=${s.id} · 반=${s.className || '?'} · status=${s.status || '(없음)'} · 세션수=${s.reportSessionCount ?? '?'} · 전화=${s.phone || '없음'} · updatedAt=${s.updatedAt || '?'}`);
    });
  });

  // 3) id 중복 (같은 id 여러 문서)
  console.log('\n\n--- 🔴 id 중복 (같은 학생 id 여러 문서) ---');
  const byId = {};
  all.forEach(s => {
    const id = String(s.id || '');
    if (!id) return;
    if (!byId[id]) byId[id] = [];
    byId[id].push(s);
  });
  const dupIds = Object.entries(byId).filter(([, arr]) => arr.length > 1);
  if (dupIds.length === 0) console.log('   (중복 없음)');
  else dupIds.forEach(([id, arr]) => {
    console.log(`\n   [id=${id}] ${arr.length}개 문서:`);
    arr.forEach(s => console.log(`     - docId=${s.docId} · 이름=${s.name} · 반=${s.className} · status=${s.status || '(없음)'}`));
  });

  // 4) 퇴원 학생 목록
  console.log('\n\n--- 🚪 퇴원(graduated/withdrawn) 학생 ---');
  const withdrawn = all.filter(s => s.status === 'graduated' || s.status === 'withdrawn' || s.withdrawn === true || s.퇴원 === true);
  if (withdrawn.length === 0) console.log('   (없음)');
  else withdrawn.forEach(s => console.log(`   ${s.name} (반=${s.className}, status=${s.status}, docId=${s.docId})`));

  // 5) className 분포 (관 이동 파악용)
  console.log('\n\n--- 🏫 반(className) 분포 ---');
  const byClass = {};
  all.filter(s => s.status !== 'graduated').forEach(s => {
    const c = s.className || '(미지정)';
    byClass[c] = (byClass[c] || 0) + 1;
  });
  Object.entries(byClass).sort((a,b)=>b[1]-a[1]).forEach(([k, v]) => console.log(`   ${k}: ${v}명`));

  // 6) 이름은 같은데 반이 다른 경우 (관 이동 흔적 = 중복 위험)
  console.log('\n\n--- ⚠️ 이름 같고 반 다른 경우 (관 이동 중복 위험) ---');
  const moveRisk = dupNames.filter(([, arr]) => {
    const classes = new Set(arr.map(s => s.className));
    return classes.size > 1;
  });
  if (moveRisk.length === 0) console.log('   (없음)');
  else moveRisk.forEach(([n, arr]) => {
    console.log(`   ${n}: 반 = [${arr.map(s => `${s.className}(${s.status||'재원'})`).join(', ')}]`);
  });

  console.log('\n\n========= 📊 요약 =========');
  console.log(`   총 문서: ${all.length}개`);
  console.log(`   이름 중복: ${dupNames.length}건`);
  console.log(`   id 중복: ${dupIds.length}건`);
  console.log(`   퇴원: ${withdrawn.length}명`);
  console.log(`   관 이동 중복 위험: ${moveRisk.length}건`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
