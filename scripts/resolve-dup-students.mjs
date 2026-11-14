// 중복 학생 해결 — 각 id의 실제 활동 데이터를 비교하여 어느 것을 유지할지 판단
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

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
  // 학생 문서가 얼마나 "실제 활동"을 담고 있는지 점수화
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
  console.log('========= 🔍 중복 학생 해결 판단 =========\n');

  // storage/paran__students 로드
  const dsnap = await getDoc(doc(db, 'storage', 'paran__students'));
  const list = JSON.parse(dsnap.data().value);

  // academies/default/students id 목록 (진짜 컬렉션)
  const acadSnap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const acadIds = new Set();
  const acadByName = {};
  acadSnap.forEach(d => { const data = d.data(); acadIds.add(String(data.id)); (acadByName[data.name]=acadByName[data.name]||[]).push(String(data.id)); });

  // 이름 중복 그룹
  const byName = {};
  list.forEach(s => { const n=(s.name||'').trim(); if(!n)return; (byName[n]=byName[n]||[]).push(s); });
  const dups = Object.entries(byName).filter(([,a])=>a.length>1);

  console.log(`중복 이름 ${dups.length}건 분석:\n`);
  const recommendations = [];

  dups.forEach(([name, arr]) => {
    console.log(`━━━ ${name} ━━━`);
    const scored = arr.map(s => ({
      id: s.id,
      score: dataScore(s),
      inAcademy: acadIds.has(String(s.id)),
      floor: s.tower?.currentFloor ?? '?',
      pointHist: s.tower?.pointHistory?.length || 0,
      tsPrefix: String(s.id).slice(0, 13),
    }));
    scored.sort((a,b) => (b.inAcademy?1:0)-(a.inAcademy?1:0) || b.score - a.score);
    scored.forEach((sc, i) => {
      console.log(`   ${i===0?'✅ 유지':'🗑️ 삭제'} id=${sc.id} · 점수=${sc.score} · Firebase정식컬렉션=${sc.inAcademy?'O':'X'} · 층수=${sc.floor} · 포인트이력=${sc.pointHist}건`);
    });
    const keep = scored[0];
    const remove = scored.slice(1);
    recommendations.push({ name, keepId: keep.id, removeIds: remove.map(r=>r.id) });
    console.log();
  });

  console.log('\n========= 📋 권장 조치 =========');
  recommendations.forEach(r => {
    console.log(`   ${r.name}: 유지=${r.keepId} / 삭제=${r.removeIds.join(', ')}`);
  });
  console.log(`\n총 ${recommendations.reduce((s,r)=>s+r.removeIds.length,0)}개 중복 문서 삭제 대상`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
