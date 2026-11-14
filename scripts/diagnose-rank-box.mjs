// 랭킹 불일치 + 미스터리 박스 이상 진단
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
  console.log('========= 🔍 랭킹·미스터리 박스 진단 =========\n');
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));
  const active = all.filter(s => s.status !== 'graduated');

  // 1) currentFloor vs highestFloor 불일치 (랭킹 표시 vs 실제 순위 어긋남 원인)
  console.log('--- 랭킹 관련: currentFloor ≠ highestFloor 학생 ---');
  const mismatch = active.filter(s => {
    const cf = Number(s.tower?.currentFloor) || 0;
    const hf = Number(s.tower?.highestFloor) || 0;
    return Math.abs(cf - hf) > 0.05;
  }).sort((a, b) => (b.tower?.highestFloor || 0) - (a.tower?.highestFloor || 0));
  if (mismatch.length === 0) console.log('   (없음)');
  else mismatch.forEach(s => {
    console.log(`   ${s.name}: current=${s.tower?.currentFloor} vs highest=${s.tower?.highestFloor} (차이 ${((s.tower?.currentFloor||0)-(s.tower?.highestFloor||0)).toFixed(1)})`);
  });

  // 2) highestFloor 기준 상위 랭킹 (실제 표시될 순위)
  console.log('\n--- 몰입의 탑 랭킹 TOP 10 (highestFloor 기준) ---');
  const ranked = active.slice().sort((a, b) => (b.tower?.highestFloor || 0) - (a.tower?.highestFloor || 0)).slice(0, 10);
  ranked.forEach((s, i) => {
    console.log(`   ${i+1}위 ${s.name}: highest=${s.tower?.highestFloor}, current=${s.tower?.currentFloor}`);
  });

  // 3) 미스터리 박스 이상 감지
  console.log('\n--- 미스터리 박스 상태 (오픈 이력 있는 학생) ---');
  const boxUsers = active.filter(s => (s.tower?.mysteryBox?.totalOpens || 0) > 0)
    .sort((a, b) => (b.tower?.mysteryBox?.totalOpens || 0) - (a.tower?.mysteryBox?.totalOpens || 0));
  if (boxUsers.length === 0) console.log('   (아직 아무도 안 열었음)');
  else boxUsers.forEach(s => {
    const box = s.tower.mysteryBox;
    const cards = box.collection?.cards || [];
    const unique = new Set(cards.map(c => c.id)).size;
    console.log(`   ${s.name}: 누적 ${box.totalOpens}회 · 마지막 오픈일 ${box.lastOpenedDate || '없음'} · 카드 ${cards.length}장(고유 ${unique}) · mysteryBonus=${s.tower?.mysteryBonus || 0}`);
  });

  // 4) 미스터리 박스 이상 징후 — totalOpens는 많은데 카드/보너스 대비 과다
  console.log('\n--- ⚠️ 미스터리 박스 이상 징후 (하루 여러 번 열린 흔적) ---');
  const suspicious = boxUsers.filter(s => {
    const box = s.tower.mysteryBox;
    const cards = box.collection?.cards || [];
    // totalOpens가 카드+보너스 비율로 봤을 때 과다한지 추정 어려움 → totalOpens만 참고
    return (box.totalOpens || 0) > 30; // 30회 이상이면 과다 의심 (하루 1회면 한달)
  });
  if (suspicious.length === 0) console.log('   (뚜렷한 이상 없음 — totalOpens 30회 이하)');
  else suspicious.forEach(s => {
    console.log(`   ⚠️ ${s.name}: totalOpens=${s.tower.mysteryBox.totalOpens}회 (하루 1회 가정 시 ${s.tower.mysteryBox.totalOpens}일 필요)`);
  });

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
