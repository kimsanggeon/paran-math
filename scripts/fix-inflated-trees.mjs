// 🌱 미스터리 박스 버그로 물방울이 비정상 급증한 나무 일괄 점검·정리
//  판정: waterCount가 "정당 최대치"를 크게 초과하면 정리
//  정당 최대치 = 나무 심은 날부터 오늘까지 일수 × 하루 상한(자동3 + 박스3 = 6) + 선물 여유
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc } from 'firebase/firestore';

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

const DRY_RUN = process.argv.includes('--dry');
const TODAY = new Date('2026-07-09T23:59:59Z');

const main = async () => {
  console.log(`========= 🌱 물방울 급증 나무 점검 ${DRY_RUN ? '(DRY RUN)' : '(실제 적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = [];
  snap.forEach(d => all.push({ docId: d.id, ...d.data() }));

  let fixed = 0;
  const details = [];

  for (const st of all) {
    const t = st.tower || {};
    const tree = t.tree || {};
    const wc = Number(tree.waterCount) || 0;
    if (wc <= 0) continue;

    // 정당 최대치 계산
    const planted = tree.plantedAt ? new Date(tree.plantedAt) : null;
    const daysSince = planted ? Math.max(1, Math.ceil((TODAY - planted) / 86400000)) : 1;
    const giftSum = (tree.giftHistory || []).reduce((s, g) => s + (Number(g.amount) || 0), 0);
    // 하루 상한: 자동 물주기 3 + 박스 씨앗 3 = 6방울 (관대하게)
    const legitMax = daysSince * 6 + giftSum;

    if (wc <= legitMax + 0.5) continue; // 정상 범위

    // 비정상 → 정리: 정당 최대치의 절반 수준 or 하루치(6)로 보수적 리셋
    //   실제 자동물주기 흔적(lastAttitudeAvg)이 없으면 박스만 사용 → 더 낮게
    const hadAutoWater = tree.lastAttitudeAvg !== undefined && tree.lastAttitudeAvg !== null;
    const boxOpens = Number(t.mysteryBox?.totalOpens) || 0;
    // 보수적 정상값 = 박스 정상 사용분(오픈수 × 평균 1.8방울) + 자동물주기 흔적분 + 선물
    const estimateNormal = Math.round((boxOpens * 1.8 + (hadAutoWater ? daysSince * 1 : 0) + giftSum) * 10) / 10;
    const newWaterCount = Math.min(wc, Math.max(estimateNormal, giftSum, 3)); // 최소 3 보장, 원래값 넘지 않음

    details.push({
      name: st.name, docId: st.docId,
      before: wc, after: newWaterCount,
      daysSince, boxOpens, giftSum, hadAutoWater, legitMax,
    });

    if (!DRY_RUN) {
      const newTree = { ...tree, waterCount: newWaterCount, lastWateredAt: tree.lastWateredAt || new Date().toISOString() };
      await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
        ...st, tower: { ...t, tree: newTree }, updatedAt: new Date().toISOString(),
      });
      fixed++;
    }
  }

  console.log('--- 비정상 급증 나무 ---');
  if (details.length === 0) console.log('   ✅ 없음 (모든 나무 정상 범위)');
  else details.sort((a,b)=>b.before-a.before).forEach(d => {
    console.log(`   ${d.name}: ${d.before}방울 → ${d.after}방울`);
    console.log(`      (심은지 ${d.daysSince}일, 박스오픈 ${d.boxOpens}회, 선물 ${d.giftSum}, 자동물주기흔적 ${d.hadAutoWater?'O':'X'}, 정당최대 ${d.legitMax})`);
  });

  console.log(`\n✨ ${DRY_RUN ? '점검' : '정리'} 완료 — 비정상 ${details.length}건${DRY_RUN ? '' : `, ${fixed}건 수정됨`}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
