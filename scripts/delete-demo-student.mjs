// 🗑️ 데모 계정 '파란데모' 완전 삭제
//   - academies/default/students 의 데모 학생 문서
//   - storage 컬렉션의 파란데모 관련 문서(보고서·티켓 등)
//   - 글로벌 신청함(paran:ticket-requests)의 파란데모 항목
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
const NAME = '파란데모';

const main = async () => {
  console.log(`========= 🗑️ 데모 계정 '${NAME}' 완전 삭제 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const toDelete = { studentDocs: [], storageDocs: [], queueEntries: 0 };

  // 1) 학생 문서
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  snap.forEach(d => {
    const dt = d.data();
    if (dt.name === NAME || String(dt.id) === '9990001' || dt.className === '데모반' || d.id === 'demo2026') {
      toDelete.studentDocs.push({ docId: d.id, name: dt.name, id: dt.id, className: dt.className });
    }
  });

  // 2) storage 컬렉션에서 파란데모 관련 문서
  const stSnap = await getDocs(collection(db, 'storage'));
  stSnap.forEach(d => {
    const key = d.data()?.key || '';
    if (d.id.includes(NAME) || key.includes(NAME)) toDelete.storageDocs.push({ docId: d.id, key });
  });

  // 3) 글로벌 신청함 내 파란데모 항목
  const gRef = doc(db, 'storage', 'paran__ticket-requests');
  const g = await getDoc(gRef);
  let queue = g.exists() ? JSON.parse(g.data().value || '[]') : [];
  const cleanedQueue = queue.filter(r => r.studentName !== NAME);
  toDelete.queueEntries = queue.length - cleanedQueue.length;

  console.log('삭제 대상:');
  console.log(`  ① 학생 문서 ${toDelete.studentDocs.length}개:`);
  toDelete.studentDocs.forEach(s => console.log(`     - docId=${s.docId} name=${s.name} id=${s.id} class=${s.className}`));
  console.log(`  ② storage 문서 ${toDelete.storageDocs.length}개:`);
  toDelete.storageDocs.forEach(s => console.log(`     - ${s.docId} (key=${s.key})`));
  console.log(`  ③ 글로벌 신청함 파란데모 항목: ${toDelete.queueEntries}건`);

  if (DRY) { console.log('\n(DRY RUN — 삭제 안 함)'); process.exit(0); }

  // 안전: 다른 학생을 실수로 지우지 않도록 데모 계정만 대상인지 재확인
  const nonDemo = toDelete.studentDocs.filter(s => s.name !== NAME && String(s.id) !== '9990001' && s.className !== '데모반' && s.docId !== 'demo2026');
  if (nonDemo.length > 0) { console.log('⚠️ 데모가 아닌 학생이 대상에 포함됨 — 중단'); process.exit(1); }

  for (const s of toDelete.studentDocs) await deleteDoc(doc(db, 'academies', 'default', 'students', s.docId));
  for (const s of toDelete.storageDocs) await deleteDoc(doc(db, 'storage', s.docId));
  if (toDelete.queueEntries > 0) await setDoc(gRef, { key: 'paran:ticket-requests', value: JSON.stringify(cleanedQueue), updatedAt: new Date().toISOString() });

  console.log('\n✨ 삭제 완료');
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
