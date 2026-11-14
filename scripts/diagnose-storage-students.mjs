// storage 컬렉션의 paran:students (앱이 실제 로드하는 데이터) 진단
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

const analyzeList = (label, list) => {
  console.log(`\n━━━ ${label} (${list.length}명) ━━━`);
  // 이름 중복
  const byName = {};
  list.forEach(s => { const n = (s.name||'').trim(); if(!n)return; (byName[n]=byName[n]||[]).push(s); });
  const dupN = Object.entries(byName).filter(([,a])=>a.length>1);
  // id 중복
  const byId = {};
  list.forEach(s => { const i = String(s.id||''); if(!i)return; (byId[i]=byId[i]||[]).push(s); });
  const dupI = Object.entries(byId).filter(([,a])=>a.length>1);
  // 상태
  const statusCount = {};
  list.forEach(s => { const st=s.status||'(없음)'; statusCount[st]=(statusCount[st]||0)+1; });

  console.log(`   상태: ${Object.entries(statusCount).map(([k,v])=>`${k}=${v}`).join(', ')}`);
  if (dupN.length > 0) {
    console.log(`   🔴 이름 중복 ${dupN.length}건:`);
    dupN.forEach(([n,arr])=>{
      console.log(`      [${n}] ${arr.length}개: ${arr.map(s=>`id=${s.id}/반=${s.className}/status=${s.status||'재원'}`).join(' | ')}`);
    });
  } else console.log('   ✅ 이름 중복 없음');
  if (dupI.length > 0) {
    console.log(`   🔴 id 중복 ${dupI.length}건:`);
    dupI.forEach(([i,arr])=>console.log(`      [id=${i}] ${arr.map(s=>`${s.name}/${s.className}`).join(' | ')}`));
  } else console.log('   ✅ id 중복 없음');
  return { dupN, dupI };
};

const main = async () => {
  console.log('========= 🔍 storage 컬렉션 학생 데이터 진단 =========');

  // storage 컬렉션 전체 조회하여 paran:students 관련 키 찾기
  const storageSnap = await getDocs(collection(db, 'storage'));
  const keys = [];
  storageSnap.forEach(d => keys.push(d.id));
  const studentKeys = keys.filter(k => k.includes('student') || k.includes('paran_students') || k === 'paran:students');
  console.log(`\nstorage 컬렉션 문서 총 ${keys.length}개`);
  console.log(`학생 관련 키: ${studentKeys.join(', ') || '(없음)'}`);

  // 각 학생 키의 데이터 분석
  for (const key of studentKeys) {
    try {
      const dsnap = await getDoc(doc(db, 'storage', key));
      if (!dsnap.exists()) continue;
      const v = dsnap.data().value;
      const list = typeof v === 'string' ? JSON.parse(v) : v;
      if (Array.isArray(list)) analyzeList(`storage/${key}`, list);
      else console.log(`\n[${key}] 배열 아님`);
    } catch(e) { console.log(`\n[${key}] 파싱 오류: ${e.message}`); }
  }

  // 혹시 다른 인코딩 키도 확인 (paran__students__ 등)
  console.log('\n\n--- 전체 storage 키 목록 (학생/보고서 제외) ---');
  const otherKeys = keys.filter(k => !k.startsWith('paran__report__'));
  otherKeys.slice(0, 50).forEach(k => console.log(`   ${k}`));

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
