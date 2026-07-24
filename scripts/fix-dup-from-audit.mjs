// 🔧 audit 수정 중 생긴 동명이인 정리 (박서연·황서진·박지호)
//   fix-tower-floors.mjs가 docId=id 인 self-id 문서에 저장해 원본과 중복 발생.
//   해결: self-id 중복본의 최신 tower(층수)를 원본(짧은 docId)에 병합하고, self-id 중복본 삭제.
//   ※ 앱 저장 로직은 이름→기존 docId 재사용이므로, 원본 docId를 살리는 게 안전.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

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
const DRY = process.argv.includes('--dry');
const TARGETS = ['박서연', '황서진', '박지호'];

const main = async () => {
  console.log(`========= 🔧 audit 중복 정리 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const byName = {};
  snap.forEach(d => { const s = d.data(); (byName[s.name] = byName[s.name] || []).push({ docId: d.id, id: String(s.id), data: s }); });

  for (const name of TARGETS) {
    const arr = byName[name] || [];
    if (arr.length < 2) { console.log(`${name}: 중복 아님(${arr.length}개) — 건너뜀`); continue; }
    // 원본 = docId !== id (짧은 숫자 docId). 중복 = docId === id (self-id)
    const original = arr.find(x => x.docId !== x.id);
    const dup = arr.find(x => x.docId === x.id);
    if (!original || !dup) { console.log(`${name}: 원본/중복 판별 실패 — 수동 확인 필요`); continue; }

    // 중복본이 더 최신 tower(층수 동기화된 값)이므로 그 tower를 원본에 병합
    const dupUpd = dup.data.updatedAt || '';
    const origUpd = original.data.updatedAt || '';
    const newerTower = dupUpd >= origUpd ? dup.data.tower : original.data.tower;
    const mergedTower = { ...(original.data.tower || {}), ...(newerTower || {}) };
    Object.keys(mergedTower).forEach(k => { if (mergedTower[k] === undefined) delete mergedTower[k]; });

    console.log(`${name}:`);
    console.log(`   원본 유지: docId=${original.docId} (floor ${original.data.tower?.currentFloor} → ${mergedTower.currentFloor})`);
    console.log(`   중복 삭제: docId=${dup.docId}`);

    if (!DRY) {
      const { docId, ...origData } = original.data; // 원본 필드 유지
      await setDoc(doc(db, 'academies', 'default', 'students', original.docId), { ...original.data, tower: mergedTower, updatedAt: new Date().toISOString() });
      await deleteDoc(doc(db, 'academies', 'default', 'students', dup.docId));
    }
  }
  console.log(`\n${DRY ? '(DRY RUN — 변경 없음)' : '✨ 정리 완료'}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
