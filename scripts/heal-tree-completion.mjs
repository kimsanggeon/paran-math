// 🍎 몰입의 나무 완성 정합화 — 100회를 넘긴 채 정원 전환이 안 된 나무를 전환
//   App.jsx applyTreeWater와 동일 규칙:
//     · 100회 단위로 정원에 저장 + gardenCount +1
//     · 초과분은 새 나무로 이월
//     · 완성 1그루당 몰입의 탑 +5층 (treeBonus 누적)
//   ※ 원래 docId에 그대로 저장 (이름→docId 재사용 규칙 준수)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, setDoc } from 'firebase/firestore';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const DRY = process.argv.includes('--dry');

const TREE_COMPLETE_WATERS = 100;
const TREE_COMPLETE_FLOOR_BONUS = 5;

const applyTreeWater = (tree = {}, amount = 0) => {
  const add = Number(amount) || 0;
  const prev = Number(tree.waterCount) || 0;
  const total = Math.round((prev + add) * 10) / 10;
  const nowIso = new Date().toISOString();
  const base = { ...tree, plantedAt: tree.plantedAt || nowIso, waterCount: total, ...(add > 0 ? { lastWateredAt: nowIso } : {}) };
  if (total < TREE_COMPLETE_WATERS) return { tree: base, completed: 0, floorBonus: 0 };
  let remain = total;
  const garden = [...(tree.garden || [])];
  let gardenCount = Number(tree.gardenCount) || 0;
  let completed = 0;
  while (remain >= TREE_COMPLETE_WATERS) {
    garden.push({ plantedAt: completed === 0 ? (tree.plantedAt || nowIso) : nowIso, completedAt: nowIso, waters: TREE_COMPLETE_WATERS });
    gardenCount += 1; completed += 1;
    remain = Math.round((remain - TREE_COMPLETE_WATERS) * 10) / 10;
  }
  return {
    tree: { ...base, plantedAt: nowIso, waterCount: remain, garden: garden.slice(-20), gardenCount, forcedWilt: false },
    completed, floorBonus: completed * TREE_COMPLETE_FLOOR_BONUS,
  };
};

const main = async () => {
  console.log(`========= 🍎 나무 완성 정합화 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));

  const targets = students.filter(s => (Number(s.tower?.tree?.waterCount) || 0) >= TREE_COMPLETE_WATERS);
  if (targets.length === 0) { console.log('✅ 100회 이상 미전환 나무 없음'); process.exit(0); }

  console.log(`대상 ${targets.length}명:\n`);
  const plans = targets.map(st => {
    const res = applyTreeWater(st.tower?.tree || {}, 0);
    const beforeBonus = Number(st.tower?.treeBonus) || 0;
    return { st, res, beforeBonus };
  });
  plans.forEach(p => {
    console.log(`  ${p.st.name.padEnd(7)} 물 ${p.st.tower.tree.waterCount}회 → 정원 ${p.res.tree.gardenCount}그루 완성 + 새 나무 ${p.res.tree.waterCount}회 이월`);
    console.log(`  ${''.padEnd(7)} 탑 보너스 treeBonus ${p.beforeBonus} → ${p.beforeBonus + p.res.floorBonus} (+${p.res.floorBonus}층)`);
  });

  if (DRY) { console.log('\n(DRY RUN — 저장 안 함)'); process.exit(0); }

  for (const p of plans) {
    const { docId, ...data } = p.st;
    const newTower = { ...(p.st.tower || {}), tree: p.res.tree, treeBonus: p.beforeBonus + p.res.floorBonus };
    Object.keys(newTower).forEach(k => { if (newTower[k] === undefined) delete newTower[k]; });
    await setDoc(doc(db, 'academies', 'default', 'students', docId), { ...data, tower: newTower, updatedAt: new Date().toISOString() });
    console.log(`  ✅ ${p.st.name} 저장`);
  }
  console.log(`\n✨ 정합화 완료 — ${plans.length}명`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
