// 📊 manualPoints 필드 분리 마이그레이션
// - Before: manualPoints = baseline(음수) + 실제 지급(양수) 혼재
// - After:
//   - baselineAdjustment = 원본 manualPoints - historySum (시스템 baseline만)
//   - manualPoints       = historySum                    (실제 선생님 지급 누적만)
// 층수는 동일: bd.sum + baselineAdjustment + manualPoints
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

const round1 = (n) => Math.round(n * 10) / 10;

const main = async () => {
  console.log('========= 📊 manualPoints 필드 분리 마이그레이션 =========\n');

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  let migrated = 0, skipped = 0;
  const results = [];

  for (const st of allStudents) {
    const tower = st.tower || {};
    // 이미 baselineAdjustment 필드가 있는 경우 스킵 (재실행 안전)
    if (tower.baselineAdjustment !== undefined && tower.baselineAdjustment !== null) {
      skipped++;
      continue;
    }
    const mp = Number(tower.manualPoints) || 0;
    const history = tower.pointHistory || [];
    const historySum = round1(history.reduce((s, h) => s + (Number(h.amount) || 0), 0));
    // manualPoints도 0이고 history도 없으면 마이그레이션 필요 없음
    if (mp === 0 && historySum === 0) continue;

    // 분리:
    // - baseline (시스템 조정) = 원본 manualPoints - historySum
    // - 새 manualPoints = historySum (실제 선생님 지급 누적)
    const baselineAdjustment = round1(mp - historySum);
    const newManualPoints = historySum;

    const newTower = {
      ...tower,
      manualPoints: newManualPoints,
      baselineAdjustment,
      // pointBalance는 그대로 (보상 상점 잔액)
    };
    await setDoc(doc(db, 'academies', 'default', 'students', st.docId), {
      ...st, tower: newTower, updatedAt: new Date().toISOString(),
    });

    migrated++;
    results.push({
      name: st.name,
      before: mp,
      after: { manualPoints: newManualPoints, baselineAdjustment },
      historyCount: history.length,
    });
  }

  console.log(`--- 마이그레이션 결과 ---`);
  results.sort((a, b) => (b.after.manualPoints || 0) - (a.after.manualPoints || 0));
  results.forEach(r => {
    console.log(`\n[${r.name}]`);
    console.log(`   변경 전: manualPoints = ${r.before}`);
    console.log(`   변경 후:`);
    console.log(`     manualPoints        = ${r.after.manualPoints} (선생님 지급 누적, ${r.historyCount}건)`);
    console.log(`     baselineAdjustment  = ${r.after.baselineAdjustment} (시스템 baseline)`);
    console.log(`   → 층수 계산 결과 동일 (${r.after.manualPoints} + ${r.after.baselineAdjustment} = ${round1(r.after.manualPoints + r.after.baselineAdjustment)})`);
  });

  console.log(`\n\n========= 📊 요약 =========`);
  console.log(`   마이그레이션: ${migrated}명`);
  console.log(`   이미 완료 스킵: ${skipped}명`);
  console.log(`   변경 없음: ${allStudents.length - migrated - skipped}명`);
  console.log(`\n   ▶ 이후 선생님 지급은 manualPoints에만 누적 (baseline과 독립)`);
  console.log(`   ▶ 학생 페이지에 "선생님 포인트 +Np"가 정확히 표시됩니다`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
