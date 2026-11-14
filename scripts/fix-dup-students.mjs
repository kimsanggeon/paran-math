// 🔧 중복 학생 정리 — 활동 데이터 많은 버전을 정본으로, 빈 껍데기 제거
//  1. storage/paran__students: 중복 쌍에서 활동점수 높은 것만 유지
//  2. academies/default/students: 빈 원본 삭제 + 정본(활동데이터) 저장
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { writeFileSync } from 'fs';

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

const dataScore = (s) => {
  let score = 0;
  if (s.tower) score += Object.keys(s.tower).length;
  if (s.tower?.currentFloor) score += 10;
  if (s.tower?.pointHistory?.length) score += s.tower.pointHistory.length * 2;
  if (s.tower?.mysteryBox?.totalOpens) score += 5;
  if (s.homework?.length) score += s.homework.length;
  if (s.badges?.length) score += s.badges.length;
  if (s.exp) score += 5;
  if (s.phone) score += 3;
  if (s.parentPhone) score += 3;
  if (s.schoolScores?.length) score += s.schoolScores.length;
  return score;
};

const main = async () => {
  console.log('========= 🔧 중복 학생 정리 =========\n');

  // 1) storage/paran__students 로드
  const dsnap = await getDoc(doc(db, 'storage', 'paran__students'));
  const list = JSON.parse(dsnap.data().value);

  // 백업 저장
  writeFileSync('backup-paran-students.json', JSON.stringify(list, null, 2));
  console.log(`✅ 백업 저장: backup-paran-students.json (${list.length}명)\n`);

  // 2) 이름 중복 그룹 판별 → 정본/제거 결정
  const byName = {};
  list.forEach(s => { const n=(s.name||'').trim(); if(!n)return; (byName[n]=byName[n]||[]).push(s); });
  const dups = Object.entries(byName).filter(([,a])=>a.length>1);

  const removeIds = new Set(); // 제거할 id
  const keepStudents = [];     // academies에 저장할 정본
  console.log('--- 정본 결정 (활동 데이터 우선) ---');
  dups.forEach(([name, arr]) => {
    const scored = arr.map(s => ({ student: s, score: dataScore(s) })).sort((a,b) => b.score - a.score);
    const keep = scored[0].student;
    keepStudents.push(keep);
    scored.slice(1).forEach(sc => removeIds.add(String(sc.student.id)));
    console.log(`   ${name}: 유지 id=${keep.id}(점수${scored[0].score}) / 삭제 ${scored.slice(1).map(s=>`${s.student.id}(점수${s.score})`).join(',')}`);
  });

  // 3) storage/paran__students 재저장 (중복 제거)
  const cleanedList = list.filter(s => !removeIds.has(String(s.id)));
  await setDoc(doc(db, 'storage', 'paran__students'), {
    value: JSON.stringify(cleanedList),
    updatedAt: new Date().toISOString(),
  });
  console.log(`\n✅ storage/paran__students 정리: ${list.length}명 → ${cleanedList.length}명`);

  // 4) academies/default/students 동기화
  //    - 빈 원본(제거 대상 id) 문서 삭제
  //    - 정본(활동 데이터) 저장 (id를 docId로)
  const acadSnap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const acadDocs = {};
  acadSnap.forEach(d => { acadDocs[d.id] = d.data(); });

  let acadDeleted = 0, acadUpserted = 0;
  // 정본 저장 (덮어쓰기)
  for (const keep of keepStudents) {
    const docId = String(keep.id);
    await setDoc(doc(db, 'academies', 'default', 'students', docId), {
      ...keep, updatedAt: new Date().toISOString(),
    });
    acadUpserted++;
  }
  // 빈 원본 docId 삭제 (academies에서 제거 대상 id로 저장된 문서)
  for (const rid of removeIds) {
    // academies 문서 중 id가 제거대상인 것 찾기
    for (const [docId, data] of Object.entries(acadDocs)) {
      if (String(data.id) === rid || docId === rid) {
        await deleteDoc(doc(db, 'academies', 'default', 'students', docId));
        acadDeleted++;
      }
    }
  }
  console.log(`✅ academies/default/students: 정본 ${acadUpserted}건 저장, 빈 원본 ${acadDeleted}건 삭제`);

  console.log(`\n✨ 완료`);
  console.log(`   제거된 중복 문서: ${removeIds.size}개`);
  console.log(`   → 선생님 학생관리 화면에서 중복이 사라지고, 활동 데이터가 보존됩니다`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
