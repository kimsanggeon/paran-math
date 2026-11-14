// 각 학생의 manualPoints 누적값 vs pointHistory 합계 정합성 진단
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
  console.log('========= 🔍 선생님 포인트 지급 이력 정합성 진단 =========\n');

  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const allStudents = [];
  snap.forEach(d => allStudents.push({ docId: d.id, ...d.data() }));

  const withHistory = [];
  const anomalies = [];
  const noHistoryButHasPoints = [];

  for (const st of allStudents) {
    const mp = Number(st.tower?.manualPoints) || 0;
    const pb = Number(st.tower?.pointBalance);
    const history = st.tower?.pointHistory || [];
    const historySum = history.reduce((s, h) => s + (Number(h.amount) || 0), 0);

    if (history.length === 0 && mp === 0) continue; // 관심 대상 아님

    if (history.length > 0) {
      withHistory.push({
        name: st.name,
        manualPoints: mp,
        pointBalance: isNaN(pb) ? null : pb,
        historyCount: history.length,
        historySum,
        historyDetails: history.slice(-3).map(h => `${h.amount > 0 ? '+' : ''}${h.amount} (${h.reason || h.type || '?'})`),
        diff: Math.round((mp - historySum) * 10) / 10,
      });
    } else if (mp !== 0) {
      noHistoryButHasPoints.push({
        name: st.name,
        manualPoints: mp,
        pointBalance: isNaN(pb) ? null : pb,
      });
    }
  }

  console.log(`총 학생: ${allStudents.length}명`);
  console.log(`포인트 지급 이력 있는 학생: ${withHistory.length}명`);
  console.log(`manualPoints는 있는데 이력 없는 학생: ${noHistoryButHasPoints.length}명\n`);

  console.log('--- 포인트 이력 있는 학생 정합성 ---');
  withHistory.forEach(w => {
    const status = Math.abs(w.diff) < 0.05 ? '✅ 일치' : '❌ 불일치';
    console.log(`\n[${w.name}] ${status}`);
    console.log(`   manualPoints:  ${w.manualPoints}`);
    console.log(`   pointBalance:  ${w.pointBalance}`);
    console.log(`   history 합계:  ${w.historySum} (${w.historyCount}건)`);
    console.log(`   차이:          ${w.diff}`);
    if (Math.abs(w.diff) >= 0.05) {
      console.log(`   최근 이력:     ${w.historyDetails.join(' / ')}`);
      anomalies.push(w);
    }
  });

  console.log('\n\n--- ⚠️ manualPoints는 있는데 지급 이력이 없는 학생 ---');
  if (noHistoryButHasPoints.length === 0) console.log('   (없음)');
  else noHistoryButHasPoints.forEach(w => {
    console.log(`   [${w.name}] manualPoints=${w.manualPoints} · pointBalance=${w.pointBalance}`);
  });

  console.log('\n\n========= 📊 요약 =========');
  console.log(`   정합성 일치:   ${withHistory.length - anomalies.length}명`);
  console.log(`   불일치:        ${anomalies.length}명`);
  console.log(`   이력 없음:     ${noHistoryButHasPoints.length}명 (이전 시스템 잔재 or 스크립트로 조정된 값)`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
